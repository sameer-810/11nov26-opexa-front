import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { CloseRequest } from '../src/modules/requisition/components/CloseRequest';
import { makeRemarkOf } from '../src/modules/requisition/components/MakeRemarkFields';
import { BoqLines } from '../src/modules/requisition/components/BoqLines';
import { requisitionApi } from '../src/modules/requisition/api/requisitionApi';
import { RfqComparisonScreen } from '../src/modules/procurement/screens/RfqComparisonScreen';
import { procurementApi } from '../src/modules/procurement/api/procurementApi';
import type { Requisition } from '../src/modules/requisition/types';
import type { Comparison } from '../src/modules/procurement/types';

jest.mock('../src/modules/requisition/api/requisitionApi', () => ({ requisitionApi: { close: jest.fn() } }));
jest.mock('../src/modules/procurement/api/procurementApi', () => ({ procurementApi: { comparison: jest.fn(), rfq: jest.fn().mockResolvedValue({ requisitionNumber: 'MR-0001', projectName: 'Worli' }) } }));

const line = { id: 'l1', workOrderItemId: 'i1', serialNo: '1', description: 'Split AC 2 TR', unit: 'Nos', boqQty: 10, previouslyRequested: 0, qtyRequested: 10, qtyApproved: 10, overBy: 0, overrideReason: null, status: 'approved' as const, received: 6, pending: 4 };
const req: Requisition = { id: 'r1', number: 'MR-0001', projectId: 'p1', projectName: 'Worli', projectCode: 'P-001', raisedBy: { id: 'u1', name: 'Ravi' }, note: '', neededBy: null, status: 'open', cancelReason: null, createdAt: '2026-12-03T10:00:00Z', overBoq: false, lines: [line] };

const page = (p: { right?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode }) => <>{p.right}{p.children}{p.footer}</>;
const close = (r: Requisition, onClosed: jest.Mock) => render(<CloseRequest req={r} page={page} onKeep={jest.fn()} onClosed={onClosed} />);

test('Close MR short: lists what did not arrive, needs a reason, then sends it', async () => {
  const closed = { ...req, closedAt: '2026-12-03T12:00:00Z', closeReason: 'Client changed scope' };
  (requisitionApi.close as jest.Mock).mockResolvedValue(closed);
  const onClosed = jest.fn();
  await close(req, onClosed);
  expect(screen.getByTestId('close-line-1')).toHaveTextContent(/Split AC 2 TR.*10 Nos.*6.*4.*Closed Short/);
  await fireEvent.press(screen.getByTestId('req-close-confirm'));
  expect(screen.getByTestId('req-close-error')).toHaveTextContent(/Write why/);
  expect(requisitionApi.close).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('req-close-reason'), 'Client changed scope');
  await fireEvent.press(screen.getByTestId('req-close-confirm'));
  await waitFor(() => expect(onClosed).toHaveBeenCalledWith(closed));
  expect(requisitionApi.close).toHaveBeenCalledWith('r1', 'Client changed scope');
});

test('Close MR when everything arrived needs no reason', async () => {
  (requisitionApi.close as jest.Mock).mockClear().mockResolvedValue(req);
  await close({ ...req, lines: [{ ...line, received: 10, pending: 0 }] }, jest.fn());
  expect(screen.queryByTestId('req-close-reason')).toBeNull();
  await fireEvent.press(screen.getByTestId('req-close-confirm'));
  await waitFor(() => expect(requisitionApi.close).toHaveBeenCalledWith('r1', undefined));
});

test('make and remark: typed per BOQ line once a quantity is entered; only filled values are sent', async () => {
  const onChange = jest.fn();
  const row = { workOrderItemId: 'i1', serialNo: '1', description: 'Split AC 2 TR', unit: 'Nos', boqQty: 10, requested: 0, balance: 10 };
  await render(<BoqLines rows={[row]} value={{ i1: { qty: '4', specification: '' } }} onChange={onChange} />);
  await fireEvent.changeText(screen.getByTestId('req-1-make'), 'Daikin / Blue Star');
  expect(onChange).toHaveBeenLastCalledWith('i1', { qty: '4', specification: '', make: 'Daikin / Blue Star', remark: '' });
  expect(makeRemarkOf({ make: ' Daikin ', remark: '  ' })).toEqual({ make: 'Daikin' });
});

test('quote comparison shows what we paid before for the item (D3)', async () => {
  const cmp: Comparison = {
    rfq: { id: 'q1', number: 'RFQ-0001', status: 'sent', deadline: '2026-12-10T00:00:00Z', evaluationRemarks: '' },
    suppliers: [], missingQuotations: [], selections: [], lowestTotalVendorId: null, supplierMatrix: [],
    lines: [
      { requisitionLineId: 'l1', serialNo: '1', description: 'Copper pipe 5/8"', unit: 'Rmt', qty: 600, offers: [], lowestVendorId: null, priceHistory: [{ kind: 'po', vendorId: 'v2', vendorName: 'Supplier 2', date: '2026-11-20T10:00:00Z', docNo: 'PO-0001', docId: 'po1', docType: 'purchaseOrder', qty: 400, rate: 480, taxPercent: 18, perUnit: 480, perUnitWithGst: 566.4, match: 'exact' }], priceSummary: { latest: null, previous: null, lowest: null, difference: null, differencePct: null, basis: 'per unit, before GST', message: 'Last bought at ₹480.00/Rmt from Supplier 2 (PO-0001, 20 Nov 2026).' } },
      { requisitionLineId: 'l2', serialNo: '2', description: 'Split AC 2 TR', unit: 'Nos', qty: 10, offers: [], lowestVendorId: null, priceHistory: [], priceSummary: { latest: null, previous: null, lowest: null, difference: null, differencePct: null, basis: 'per unit, before GST', message: 'No previous purchase history available for this material.' } },
    ],
  };
  (procurementApi.comparison as jest.Mock).mockResolvedValue(cmp);
  const props = { navigation: { navigate: jest.fn() }, route: { params: { id: 'q1' } } } as unknown as Parameters<typeof RfqComparisonScreen>[0];
  await render(<NavigationContainer><RfqComparisonScreen {...props} /></NavigationContainer>);
  expect(await screen.findByTestId('price-history-1')).toHaveTextContent(/Last bought at ₹480.00\/Rmt from Supplier 2.*PO.*Supplier 2 · ₹\s?480(\.00)?\/Rmt \(\+GST 18%\) · 400 Rmt · PO-0001/);
  expect(screen.getByTestId('price-history-2')).toHaveTextContent('No previous purchase history available for this material.');
});

test('D2: material issued to me - accept, or reject with a reason', async () => {
  const { IssuesAwaitingMe } = jest.requireActual<typeof import('../src/modules/inventory/components/IssuesAwaitingMe')>('../src/modules/inventory/components/IssuesAwaitingMe');
  const { inventoryApi } = jest.requireActual<typeof import('../src/modules/inventory/api/inventoryApi')>('../src/modules/inventory/api/inventoryApi');
  const issue = { id: 'i1', number: 'MIS-0001', status: 'pending_acceptance' as const, from: { kind: 'site', id: 'p1' }, projectId: 'p1', issuedTo: { kind: 'employee', name: 'Salman', refId: 'u3' }, purpose: 'Terrace units', createdAt: '2026-12-03T10:00:00Z', lines: [{ id: 'l1', name: 'Copper pipe 5/8"', unit: 'Rmt', qty: 30, qtyReturned: 0, qtyConsumed: 0, withHolder: 30 }] };
  const list = jest.spyOn(inventoryApi, 'issues').mockResolvedValueOnce([issue, { ...issue, id: 'i2', number: 'MIS-0002' }]).mockResolvedValueOnce([{ ...issue, id: 'i2', number: 'MIS-0002' }]).mockResolvedValue([]);
  const accept = jest.spyOn(inventoryApi, 'acceptIssue').mockResolvedValue({ ...issue, status: 'issued' });
  const reject = jest.spyOn(inventoryApi, 'rejectIssue').mockResolvedValue({ ...issue, status: 'rejected' });
  await render(<IssuesAwaitingMe />);
  expect(await screen.findByTestId('issues-awaiting-me')).toHaveTextContent(/Material issued to you \(2\).*Copper pipe 5\/8": 30 Rmt/);
  expect(list).toHaveBeenCalledWith({ mine: 'true', status: 'pending_acceptance' });
  await fireEvent.press(screen.getByTestId('my-issue-reject-MIS-0002'));
  await fireEvent.changeText(screen.getByTestId('my-issue-reason-MIS-0002'), 'Wrong size, need 3/4"');
  await fireEvent.press(screen.getByTestId('my-issue-accept-MIS-0001'));
  await waitFor(() => expect(accept).toHaveBeenCalledWith('i1'));
  await waitFor(() => expect(screen.queryByTestId('my-issue-MIS-0001')).toBeNull());
  await fireEvent.press(screen.getByTestId('my-issue-reject-confirm-MIS-0002'));
  await waitFor(() => expect(reject).toHaveBeenCalledWith('i2', 'Wrong size, need 3/4"'));
  await waitFor(() => expect(screen.queryByTestId('issues-awaiting-me')).toBeNull());
});
