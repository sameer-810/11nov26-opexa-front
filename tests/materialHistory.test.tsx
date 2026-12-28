import { fireEvent, render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { MaterialHistoryScreen } from '../src/modules/inventory/screens/MaterialHistoryScreen';
import { inventoryApi } from '../src/modules/inventory/api/inventoryApi';
import type { MaterialHistory } from '../src/modules/inventory/types';

jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u', role: 'purchaser', permissions: ['purchase.manage'] } }) }));
afterEach(() => jest.restoreAllMocks());

const loc = (name: string) => ({ kind: 'warehouse' as const, id: name, name });
const entry = (id: string, type: string, qty: number, where: string, refNo: string) => ({ id, txnNo: `TXN-${id}`, date: '2026-11-20', type, material: 'Copper pipe', unit: 'Rmt', qty, location: loc(where), refType: '', refNo, note: '' });
const history = (money: boolean): MaterialHistory => ({
  material: { id: 'm1', code: 'MAT-0001', name: 'Copper pipe 5/8"', unit: 'Rmt', category: 'Piping', verification: 'verified', boqItems: [{ id: 'b1', project: 'P-001 ABC Mall', serialNo: '1', description: 'Pipe' }] },
  totals: { orderedOnPo: 1000, receivedOnPo: 58, purchasedLocally: 5, receivedOnChallan: 0, totalPurchased: 63, pendingDeliveries: 940, consumed: 25, returned: 5, damaged: 2, transferredBetweenStores: 10, onHand: 35, available: 35 },
  stock: [],
  purchaseOrders: [{ purchaseOrderId: 'po1', number: 'PO-0001', date: '2026-11-01', status: 'issued', projectId: 'p1', project: 'P-001 ABC Mall', supplier: { id: 'v1', name: 'Coolair Traders', phone: '98200 00000', email: '', gstin: '27AAAAA0000A1Z5' }, ordered: 1000, received: 58, damaged: 2, onTheWay: 20, pending: 940, ...(money ? { rate: 500, value: 500000 } : {}) }],
  lots: [{ lotId: 'l1', projectId: 'p1', lotNo: 1, challanNo: 'CH-1', dispatchDate: '2026-11-02', receivedAt: '2026-11-03', purchaseOrder: 'PO-0001', project: 'P-001 ABC Mall', qty: 60, qtyReceived: 58, qtyDamaged: 2 }],
  challans: [{ id: 'dc1', number: 'DC-0001', date: '2026-11-04', project: 'P-001 ABC Mall', supplier: 'Cool Traders', supplierChallanNo: 'VC-771', qty: 10 }],
  localPurchases: [{ id: 'lp1', number: 'LP-0001', status: 'received', date: '2026-11-05', project: 'P-001 ABC Mall', siteId: null, supplier: 'Lamington Road Hardware', supplierContact: '', billNo: 'LRH-9', qty: 5, qtyReceived: 5, paymentStatus: 'paid', documents: 1, ...(money ? { rate: 520, value: 2600 } : {}) }],
  usage: [{ where: 'P-001 ABC Mall - Ground Floor', qty: 25 }],
  transfers: [{ to: 'Bhiwandi', qty: 10 }],
  ledger: [entry('e1', 'receipt', 58, 'Central Store', 'PO-0001'), entry('e2', 'transfer_in', 10, 'Bhiwandi', 'TRF-0001'), entry('e3', 'consumption', -25, 'Central Store', 'USG-0001')],
});

const show = async (h: MaterialHistory) => {
  jest.spyOn(inventoryApi, 'materialHistory').mockResolvedValue(h);
  const navigation = { navigate: jest.fn() };
  await render(<NavigationContainer><MaterialHistoryScreen navigation={navigation as never} route={{ key: 'k', name: 'MaterialHistory', params: { id: 'm1' } } as never} /></NavigationContainer>);
  await screen.findByTestId('material-history');
  return navigation;
};

test('product history: totals, supplier, pending, bills and links to the PO, lot and local purchase', async () => {
  const navigation = await show(history(true));
  expect(screen.getByTestId('mh-total-purchased')).toHaveTextContent(/^63/);
  expect(screen.getByTestId('mh-total-pending')).toHaveTextContent(/^940/);
  expect(screen.getByTestId('mh-po-PO-0001')).toHaveTextContent(/Coolair Traders.*GSTIN 27AAAAA0000A1Z5/);
  expect(screen.getByTestId('mh-po-PO-0001')).toHaveTextContent(/940 still to come/);
  expect(screen.getByTestId('mh-po-PO-0001')).toHaveTextContent(/rate ₹500/);
  expect(screen.getByTestId('mh-usage')).toHaveTextContent(/Ground Floor25 Rmt/);
  await fireEvent.press(screen.getByTestId('mh-lp-LP-0001'));
  expect(navigation.navigate).toHaveBeenCalledWith('LocalPurchaseDetail', { id: 'lp1' });
  expect(screen.getByTestId('mh-dc-DC-0001')).toHaveTextContent(/Cool Traders.*their challan VC-771/);
  await fireEvent.press(screen.getByTestId('mh-lot-l1'));
  expect(navigation.navigate).toHaveBeenCalledWith('LotDetail', { projectId: 'p1', lotId: 'l1' });
});

test('product history: no rates without money rights; the ledger filters by movement, location and reference', async () => {
  await show(history(false));
  expect(screen.getByTestId('mh-po-PO-0001')).not.toHaveTextContent(/rate/);
  expect(screen.getByTestId('mh-lp-LP-0001')).not.toHaveTextContent(/rate/);
  await fireEvent.press(screen.getByTestId('mh-find'));
  expect(screen.getByTestId('mh-ledger')).toHaveTextContent('3 of 3 movements');
  await fireEvent.press(screen.getByTestId('mh-ledger-type'));
  await fireEvent.press(screen.getByTestId('mh-ledger-type-consumption'));
  expect(screen.getByTestId('mh-ledger')).toHaveTextContent('1 of 3 movements');
  expect(screen.getByTestId('mh-entry-e3')).toHaveTextContent(/-25 Rmt/);
  await fireEvent.press(screen.getByTestId('mh-ledger-type'));
  await fireEvent.press(screen.getByTestId('mh-ledger-type-'));
  await fireEvent.press(screen.getByTestId('mh-ledger-where'));
  await fireEvent.press(screen.getByTestId('mh-ledger-where-Bhiwandi'));
  expect(screen.queryByTestId('mh-entry-e1')).toBeNull();
  await fireEvent.press(screen.getByTestId('mh-ledger-where'));
  await fireEvent.press(screen.getByTestId('mh-ledger-where-'));
  await fireEvent.changeText(screen.getByTestId('mh-ledger-search'), 'po-0001');
  expect(screen.getByTestId('mh-ledger')).toHaveTextContent('1 of 3 movements');
});
