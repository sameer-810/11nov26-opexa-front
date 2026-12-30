import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ExecutionSources } from '../src/modules/material/components/ExecutionSources';
import { IssueActions } from '../src/modules/material/components/IssueActions';
import { ReturnPage } from '../src/modules/material/components/ReturnPage';
import { materialApi } from '../src/modules/material/api/materialApi';
import { projectApi } from '../src/modules/project/api/projectApi';
import { sameItemRow, newMrGridRow } from '../src/modules/requisition/components/MrSpreadsheet';
import type { MaterialReturn, Usage } from '../src/modules/material/types';
import { routeForLink } from '../src/navigation/routeForLink';

const me: { id: string; role: string; permissions: string[] } = { id: 'eng', role: 'engineer', permissions: ['receiving.record'] };
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => false }) }));
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: me }) }));
afterEach(() => { jest.restoreAllMocks(); Object.assign(me, { id: 'eng', role: 'engineer', permissions: ['receiving.record'] }); });

const usage = (over: Partial<Usage> = {}): Usage => ({
  id: 'u1', date: '2026-12-20', area: '', note: '', createdBy: null, createdAt: '2026-12-20', issuedToName: 'Ajay', recipientUserId: null, acceptance: 'pending', counted: false, cancelledAt: null,
  lines: [{ id: 'l1', workOrderItemId: 'w1', serialNo: '1', description: 'Split AC', unit: 'Nos', qty: 4, qtyReturned: 1, netQty: 3 }], ...over,
});
const open = async (u: Usage) => {
  jest.spyOn(materialApi, 'usage').mockResolvedValue([u]);
  jest.spyOn(projectApi, 'get').mockResolvedValue({ memberIds: ['eng'], status: 'active' } as never);
  jest.spyOn(materialApi, 'warehouses').mockResolvedValue([]);
  const returned = jest.fn();
  await render(<IssueActions projectId="p1" usageId="u1" onClose={jest.fn()} onChanged={jest.fn()} onReturned={returned} />);
  await screen.findByTestId('issue-status');
  return returned;
};

test('a receiver without a login is accepted by name, and a retry keeps the same key', async () => {
  await open(usage());
  const accept = jest.spyOn(materialApi, 'accept').mockRejectedValueOnce(new Error('net')).mockResolvedValue(usage({ acceptance: 'accepted' }));
  await fireEvent.press(screen.getByTestId('issue-accept'));
  expect(accept).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('issue-receiver'), 'Ajay More');
  await fireEvent.press(screen.getByTestId('issue-accept'));
  await screen.findByTestId('issue-error');
  await fireEvent.press(screen.getByTestId('issue-accept'));
  await waitFor(() => expect(accept).toHaveBeenCalledTimes(2));
  expect(accept.mock.calls[0]).toEqual(['p1', 'u1', { receiverName: 'Ajay More' }, expect.stringMatching(/^[A-Za-z0-9_-]{8,80}$/)]);
  expect(accept.mock.calls[1][3]).toBe(accept.mock.calls[0][3]);
});

test('the login receiver accepts with nothing to type', async () => {
  Object.assign(me, { id: 'tech', role: 'staff', permissions: [] });
  await open(usage({ recipientUserId: 'tech' }));
  const accept = jest.spyOn(materialApi, 'accept').mockResolvedValue(usage({ acceptance: 'accepted' }));
  expect(screen.queryByTestId('issue-cancel')).toBeNull();
  await fireEvent.press(screen.getByTestId('issue-accept'));
  await waitFor(() => expect(accept).toHaveBeenCalledWith('p1', 'u1', {}, expect.any(String)));
});

test('a Return Challan cannot exceed what is left and sends the usage line', async () => {
  const returned = await open(usage({ acceptance: 'accepted', counted: true }));
  const send = jest.spyOn(materialApi, 'issueReturn').mockResolvedValue({ id: 'r9' } as MaterialReturn);
  await fireEvent.press(await screen.findByTestId('issue-return'));
  await fireEvent.changeText(screen.getByTestId('issue-return-qty-1'), '4');
  await fireEvent.changeText(screen.getByTestId('issue-reason'), 'Extra');
  await fireEvent.press(screen.getByTestId('issue-return-save'));
  expect(send).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('issue-return-qty-1'), '2');
  await fireEvent.press(screen.getByTestId('issue-return-save'));
  await waitFor(() => expect(returned).toHaveBeenCalledWith('r9'));
  expect(send.mock.calls[0][2]).toEqual({ reason: 'Extra', lines: [{ lineId: 'l1', qty: 2 }] });
});

test('the keeper confirms a Return Challan of an issue; its creator cannot, and nothing is routed or rejected', async () => {
  const rtn = {
    id: 'r1', number: 'RTN-0001', type: 'store', flow: 'issue', status: 'dispatched', projectId: '', projectName: 'Mall', vendor: null, toProject: null, reason: 'Extra', challanNo: null, decidedBy: null, decidedAt: null, decisionNote: '',
    createdBy: { id: 'eng', name: 'Salman' }, createdAt: '2026-12-20', dispatchedAt: '2026-12-20', dispatchedBy: { id: 'eng', name: 'Salman' },
    lines: [{ id: 'x1', workOrderItemId: 'w1', serialNo: '1', description: 'Split AC', unit: 'Nos', qty: 2, toWorkOrderItemId: null, toSerialNo: null }],
  } as MaterialReturn;
  Object.assign(me, { id: 'eng', role: 'store_incharge', permissions: ['store.manage'] });
  const { rerender } = await render(<ReturnPage r={rtn} onChange={jest.fn()} onBack={jest.fn()} />);
  expect(screen.queryByTestId('return-receive-save')).toBeNull();
  me.id = 'keeper';
  await rerender(<ReturnPage r={{ ...rtn }} onChange={jest.fn()} onBack={jest.fn()} />);
  const receive = jest.spyOn(materialApi, 'receiveReturn').mockResolvedValue(rtn);
  expect(screen.queryByTestId('return-reject')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('return-got-1'), '1');
  await fireEvent.press(screen.getByTestId('return-receive-save'));
  await waitFor(() => expect(receive).toHaveBeenCalledWith('r1', { note: undefined, lines: [{ lineId: 'x1', qtyReceived: 1, qtyDamaged: undefined }] }, expect.any(String)));
});

test('the execution source history shows who got it, the net quantity and why something is not counted', async () => {
  jest.spyOn(materialApi, 'sources').mockResolvedValue({ executionQty: 3, sources: [{
    usageId: 'u1', lineId: 'l1', serialNo: '1', description: 'Split AC', unit: 'Nos', date: '2026-12-20', kind: 'issue', recipient: 'Ajay', requisitionNumber: 'MR-011', issuedBy: 'Imran', qty: 4, qtyReturned: 1, netQty: 3, returnPendingQty: 0, returnableQty: 3,
    acceptance: 'pending', acceptedBy: null, acceptedAt: null, receiverName: '', cancelled: null, counted: false, uncountedReason: 'pending_acceptance',
    returns: [{ returnId: 'r1', number: 'RTN-0001', status: 'received', date: '2026-12-21', requestedQty: 1, acceptedQty: 1, resolution: null }],
  }] });
  await render(<ExecutionSources projectId="p1" workOrderItemId="w1" title="Execution" onClose={jest.fn()} />);
  const card = await screen.findByTestId('source-l1');
  for (const t of [/To Ajay, request MR-011, by Imran/, /Given 4, returned 1, net 3 Nos/, /Waiting for acceptance/, /RTN-0001.*requested 1, received 1/]) expect(card).toHaveTextContent(t);
});

test('the acceptance notification link and a repeated BOQ item are recognised', () => {
  const project = 'a'.repeat(24); // an old BOQ changes link opens the BOQ
  expect(routeForLink(`/app/projects/${project}/variations`, null)).toEqual({ name: 'ProjectDetail', params: { id: project } });
  expect(routeForLink('/app/projects/p1/material?usage=abc123', null)).toEqual({ name: 'MaterialStatus', params: { id: 'p1', usage: 'abc123' } });
  const rows = [{ ...newMrGridRow(), workOrderItemId: 'a' }, newMrGridRow(), { ...newMrGridRow(), workOrderItemId: 'a' }];
  expect([0, 1, 2].map((i) => sameItemRow(rows, i))).toEqual([3, 0, 1]);
});
