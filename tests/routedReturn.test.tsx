import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { ReturnPage } from '../src/modules/material/components/ReturnPage';
import { materialApi } from '../src/modules/material/api/materialApi';
import type { MaterialReturn } from '../src/modules/material/types';

const me: { id: string; role: string; permissions: string[] } = { id: 'buyer', role: 'purchaser', permissions: ['purchase.manage'] };
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => false }) }));
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: me }) }));
afterEach(() => jest.restoreAllMocks());
const as = (id: string, role: string, permissions: string[]) => Object.assign(me, { id, role, permissions });

const line = { id: 'l1', workOrderItemId: 'w1', serialNo: '1', description: 'Split AC 2 TR', unit: 'Nos', qty: 3, qtyDispatched: null, qtyReceived: null, qtyBack: null, resolution: null, toWorkOrderItemId: null, toSerialNo: null };
const rtn = (over: Partial<MaterialReturn> = {}): MaterialReturn => ({
  id: 'r1', number: 'RTN-0001', type: 'store', flow: 'routed', projectId: 'p1', projectName: 'ABC Mall', vendor: null, toProject: null, reason: 'Spares', challanNo: null,
  status: 'requested', decidedBy: null, decidedAt: null, decisionNote: '', createdBy: { id: 'eng', name: 'Salman' }, createdAt: '2026-11-29', warehouseId: null, warehouseName: null,
  lines: [line], history: [{ action: 'requested', by: { id: 'eng', name: 'Salman' }, at: '2026-11-29', note: 'Spares' }], ...over,
});

test('returnable challan: the purchaser routes the request to a main store', async () => {
  as('buyer', 'purchaser', ['purchase.manage']);
  jest.spyOn(materialApi, 'warehouses').mockResolvedValue([{ id: 'w1', code: 'WH-001', name: 'Mumbai Main Store (Central Warehouse)', isCentral: false }] as never);
  const route = jest.spyOn(materialApi, 'routeReturn').mockResolvedValue(rtn({ status: 'routed', warehouseId: 'w1', warehouseName: 'Mumbai Main Store' }));
  const onChange = jest.fn();
  await render(<ReturnPage onBack={jest.fn()} r={rtn()} onChange={onChange} />);
  expect(screen.getByTestId('return-step-requested')).toHaveTextContent(/Collected At Site.*Salman/);
  await fireEvent.press(await screen.findByTestId('return-route-store'));
  await fireEvent.press(await screen.findByTestId('return-route-store-w1'));
  await fireEvent.press(screen.getByTestId('return-route-save'));
  await waitFor(() => expect(route).toHaveBeenCalledWith('r1', 'w1', undefined));
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ status: 'routed' }));
});

test('returnable challan: only the purchaser routes; the site dispatches what is sent', async () => {
  as('eng', 'engineer', ['receiving.record']);
  const { rerender } = await render(<ReturnPage onBack={jest.fn()} r={rtn()} onChange={jest.fn()} />);
  expect(screen.queryByTestId('return-route-save')).toBeNull();
  expect(screen.getByText('Waiting for the main store to be chosen.')).toBeTruthy();
  const send = jest.spyOn(materialApi, 'dispatchReturn').mockResolvedValue(rtn({ status: 'dispatched' }));
  await rerender(<ReturnPage onBack={jest.fn()} r={rtn({ status: 'routed', warehouseId: 'w1', warehouseName: 'Mumbai Main Store' })} onChange={jest.fn()} />);
  await fireEvent.changeText(screen.getByTestId('return-send-1'), '2');
  await fireEvent.changeText(screen.getByTestId('return-vehicle'), 'MH04AB1234');
  await fireEvent.press(screen.getByTestId('return-dispatch-save'));
  await waitFor(() => expect(send).toHaveBeenCalledWith('r1', { vehicleNo: 'MH04AB1234', lines: [{ lineId: 'l1', qty: 2 }] }));
});

test('returnable challan: the store confirms receipt, but not a dispatch it recorded itself; a manager settles a discrepancy', async () => {
  as('store', 'store_incharge', ['store.manage']);
  const sent = rtn({ status: 'dispatched', warehouseId: 'w1', warehouseName: 'Mumbai Main Store', lines: [{ ...line, qtyDispatched: 3 }] });
  const { rerender } = await render(<ReturnPage onBack={jest.fn()} r={{ ...sent, dispatchedBy: { id: 'store', name: 'Rizwan' } }} onChange={jest.fn()} />);
  expect(screen.queryByTestId('return-receive-save')).toBeNull();
  expect(screen.queryByTestId('return-got-1')).toBeNull();
  const got = jest.spyOn(materialApi, 'receiveReturn').mockResolvedValue(rtn({ status: 'discrepancy' }));
  await rerender(<ReturnPage onBack={jest.fn()} r={{ ...sent, dispatchedBy: { id: 'eng', name: 'Salman' } }} onChange={jest.fn()} />);
  await fireEvent.changeText(screen.getByTestId('return-got-1'), '2');
  expect(screen.getByTestId('return-match-1')).toHaveTextContent('1 Short');
  expect(screen.getByTestId('return-short')).toHaveTextContent(/1 Nos Split AC 2 TR is short.*Salman gets a message/);
  await fireEvent.press(screen.getByTestId('return-receive-save'));
  await waitFor(() => expect(got).toHaveBeenCalledWith('r1', { note: undefined, lines: [{ lineId: 'l1', qtyReceived: 2 }] }, expect.any(String)));

  as('pm', 'project_manager', ['project.manage']);
  const settle = jest.spyOn(materialApi, 'resolveReturn').mockResolvedValue(rtn({ status: 'received' }));
  await rerender(<ReturnPage onBack={jest.fn()} r={rtn({ status: 'discrepancy', warehouseName: 'Mumbai Main Store', receivedBy: { id: 'store', name: 'Rizwan' }, lines: [{ ...line, qtyDispatched: 3, qtyReceived: 2 }] })} onChange={jest.fn()} />);
  expect(screen.getByTestId('return-step-received')).toHaveTextContent(/Quantity does not match/);
  await fireEvent.press(screen.getByTestId('return-resolve-1-back_to_site'));
  await fireEvent.changeText(screen.getByTestId('return-note'), 'Was never loaded');
  await fireEvent.press(screen.getByTestId('return-resolve-save'));
  await waitFor(() => expect(settle).toHaveBeenCalledWith('r1', { remarks: 'Was never loaded', lines: [{ lineId: 'l1', action: 'back_to_site' }] }, expect.any(String)));
});
