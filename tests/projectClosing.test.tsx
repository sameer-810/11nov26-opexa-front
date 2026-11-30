import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { ClosureStockTable } from '../src/modules/project/components/ClosureStockTable';
import { ClosureExceptionPanel } from '../src/modules/project/components/ClosureExceptionPanel';
import { projectApi } from '../src/modules/project/api/projectApi';
import type { ClosureCheck, ClosureSiteRow } from '../src/modules/project/types';

afterEach(() => jest.restoreAllMocks());

const row: ClosureSiteRow = {
  key: 'site:s1:m1', siteId: 's1', siteName: 'Ground Floor', location: 'P-001 ABC Mall - Ground Floor', custodian: 'Salman', materialId: 'm1', code: 'MAT-00001', name: 'Split AC 2 TR', unit: 'Nos', boqItem: '1. Split AC 2 TR',
  received: 10, purchased: 0, used: 3, returned: 2, damaged: 1, movedIn: 0, movedOut: 0, issued: 0, adjusted: 0, remaining: 5, pendingTransfers: 0,
};
const check = (extra: Partial<ClosureCheck> = {}): ClosureCheck => ({
  project: { id: 'p1', code: 'P-001', name: 'ABC Mall', status: 'active' }, sites: [row], custody: [], tools: [], movements: [],
  counts: { siteStock: 1, custody: 0, tools: 0, movements: 0 }, clean: false, exception: null, exceptionCovers: false, exceptionOutdated: false, canClose: false, mayClose: true, ...extra,
});

test('closing check: each leftover shows its history, location and custodian, with return / transfer / move actions', async () => {
  const onReturn = jest.fn();
  const onTransfer = jest.fn();
  await render(<ClosureStockTable rows={[row]} canAct onReturn={onReturn} onTransfer={onTransfer} onMove={jest.fn()} />);
  expect(screen.getByTestId('closing-row-MAT-00001-Ground Floor')).toHaveTextContent(/Split AC 2 TR.*Ground Floor.*5.*Salman.*10.*3.*2.*1.*1\. Split AC 2 TR/s);
  await fireEvent.press(screen.getByTestId('closing-return-MAT-00001'));
  expect(onReturn).toHaveBeenCalledWith(row);
  await fireEvent.press(screen.getByTestId('closing-transfer-MAT-00001'));
  expect(onTransfer).toHaveBeenCalledWith(row);
});

test('closing check: a manager requests a closure exception with reason and responsible person', async () => {
  jest.spyOn(projectApi, 'assignableUsers').mockResolvedValue([{ id: 'u1', name: 'Ahmed', role: 'project_manager' } as never]);
  const ask = jest.spyOn(projectApi, 'requestClosureException').mockResolvedValue({ id: 'e1' } as never);
  const onDone = jest.fn();
  await render(<ClosureExceptionPanel check={check()} onDone={onDone} />);
  await fireEvent.press(screen.getByTestId('closing-exception-open'));
  await fireEvent.press(screen.getByTestId('closing-ex-submit'));
  expect(await screen.findByTestId('closing-ex-error')).toHaveTextContent(/Say why/);
  await fireEvent.changeText(screen.getByTestId('closing-ex-reason'), 'Client keeps 5 units for phase 2');
  await fireEvent.press(await screen.findByTestId('closing-ex-responsible-u1'));
  await fireEvent.press(screen.getByTestId('closing-ex-submit'));
  await waitFor(() => expect(ask).toHaveBeenCalledWith('p1', { reason: 'Client keeps 5 units for phase 2', responsibleUserId: 'u1', remarks: undefined }));
  expect(onDone).toHaveBeenCalled();
});

test('closing check: no new request while one waits, or once an approved one covers what is left', async () => {
  const waiting = { id: 'e1', number: 'CEX-0001', status: 'pending_approval' as const, reason: 'r', remarks: '', responsible: null, requestedBy: null, approvedBy: null, approvedAt: null, decisionNote: '', createdAt: '2026-11-28', documents: 0, leftovers: [] };
  const { rerender } = await render(<ClosureExceptionPanel check={check({ exception: waiting })} onDone={jest.fn()} />);
  expect(screen.getByTestId('closing-exception-status')).toHaveTextContent(/CEX-0001.*Waiting for approval/s);
  expect(screen.queryByTestId('closing-exception-open')).toBeNull();
  await rerender(<ClosureExceptionPanel check={check({ exception: { ...waiting, status: 'approved' }, exceptionCovers: true, canClose: true })} onDone={jest.fn()} />);
  expect(screen.queryByTestId('closing-exception-open')).toBeNull();
  await rerender(<ClosureExceptionPanel check={check({ exception: { ...waiting, status: 'approved' }, exceptionOutdated: true })} onDone={jest.fn()} />);
  expect(screen.getByTestId('closing-exception-outdated')).toBeTruthy();
  expect(screen.getByTestId('closing-exception-open')).toBeTruthy();
});
