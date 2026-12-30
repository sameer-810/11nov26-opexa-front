import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { invoiceApi } from '../src/modules/invoice/invoiceApi';
import { InvoicesScreen } from '../src/modules/invoice/screens/InvoicesScreen';
import { TransfersTab } from '../src/modules/inventory/components/TransfersTab';
import { PurchaseOrdersScreen } from '../src/modules/purchaseOrder/screens/PurchaseOrdersScreen';
import { requisitionApi } from '../src/modules/requisition/api/requisitionApi';
import { SupplierPaymentsScreen } from '../src/modules/supplierPayment/screens/SupplierPaymentsScreen';
import { clearApiMemory, setTokenHandlers } from '../src/shared/api/apiClient';
import { listPages } from '../src/shared/api/pages';
import { DataTable } from '../src/shared/ui/DataTable';

jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'owner', permissions: [] } }) }));
jest.mock('../src/shared/ui/HubTabs', () => ({ HubTabs: () => null }));

type Row = { id: string; number: string } & Record<string, unknown>;
const po = (n: number): Row => ({ id: `o${n}`, number: `PO-${String(n).padStart(4, '0')}`, status: 'issued', projectId: 'p1', projectName: 'Worli', projectCode: 'P-001', vendor: { id: 'v1', name: 'Cool Traders', phone: '' }, expectedDate: null, notes: '', cancelReason: null, createdAt: '2026-12-01T00:00:00Z', lots: [], lines: [], total: 100, deliveryStatus: 'not-dispatched' });
const pay = (n: number): Row => ({ id: `s${n}`, number: `SP-${String(n).padStart(4, '0')}`, status: 'paid', vendor: { id: 'v1', name: 'Cool Traders' }, date: '2026-12-01', paidAt: '2026-12-01', amount: 10, tds: 0, total: 10, mode: 'neft', reference: '', allocations: [], advance: 0, createdAt: '2026-12-01T00:00:00Z' });
const transfer = (n: number): Row => ({ id: `t${n}`, number: `TR-${String(n).padStart(4, '0')}`, status: 'closed', fromWarehouseId: 'w1', to: { kind: 'site', id: 'p1' }, lines: [], createdAt: '2026-12-01T00:00:00Z' });
const many = (n: number, make: (i: number) => Row) => Array.from({ length: n }, (_, i) => make(n - i)); // newest first

// A server with these lists. pages: false answers the plain list, cut at 200, as a server without pages does.
let asked: string[] = [];
let broken = '';
function server(lists: Record<string, Row[]>, pages = true) {
  globalThis.fetch = jest.fn(async (url: string) => {
    const path = String(url).replace(/^.*\/api\/v1/, '');
    asked.push(path);
    if (broken && path.includes(broken)) throw new TypeError('Network request failed');
    const [name, query] = path.split('?');
    const q = new URLSearchParams(query);
    const rows = (lists[name] ?? []).filter((r) => (!q.get('q') || r.number.includes(q.get('q')!)) && (!q.get('status') || r.status === q.get('status')));
    const [page, limit] = [Number(q.get('page')), Number(q.get('limit'))];
    const data = pages && page ? { items: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit } : rows.slice(0, 200);
    return { ok: true, status: 200, json: async () => ({ success: true, data }) };
  }) as never;
}
const show = (el: React.JSX.Element) => render(<NavigationContainer>{el}</NavigationContainer>);
const props = { navigation: { navigate: jest.fn() }, route: { params: undefined } } as any;
beforeEach(async () => { asked = []; broken = ''; clearApiMemory(); await AsyncStorage.clear(); setTokenHandlers({ getAccessToken: () => 't', refreshAccessToken: async () => null }); });

test('listPages: pages are put together once each; a plain list is all there is', async () => {
  server({ '/x': many(450, po) });
  const one = await listPages<Row>('/x');
  expect([one.items.length, one.total, one.more]).toEqual([200, 450, true]);
  const three = await listPages<Row>('/x?projectId=p1', 3);
  expect([three.items.length, new Set(three.items.map((r) => r.id)).size, three.more]).toEqual([450, 450, false]);
  expect(asked).toEqual(['/x?page=1&limit=200', '/x?projectId=p1&page=1&limit=200', '/x?projectId=p1&page=2&limit=200', '/x?projectId=p1&page=3&limit=200']);
  clearApiMemory();
  server({ '/x': many(150, po) }, false);
  expect(await listPages<Row>('/x', 2)).toMatchObject({ total: 150, more: false });
});

test('listPages: a record that moved to the next page while reading is shown once', async () => {
  const page = (items: Row[]) => ({ ok: true, status: 200, json: async () => ({ success: true, data: { items, total: 201, page: 1, limit: 200 } }) });
  const rows = many(200, po);
  globalThis.fetch = jest.fn(async (url: string) => page(String(url).includes('page=2') ? [rows[199], po(999)] : rows)) as never;
  expect((await listPages<Row>('/x', 2)).items.map((r) => r.id)).toEqual([...rows.map((r) => r.id), 'o999']);
});

test('without a network the saved first page is shown, and the older ones say what is wrong', async () => {
  server({ '/x': many(450, po) });
  await listPages<Row>('/x');
  await waitFor(async () => expect((await AsyncStorage.getAllKeys()).join()).toContain('/x?page=1&limit=200'));
  clearApiMemory();
  broken = '/x';
  const saved = await listPages<Row>('/x', 2);
  expect(saved.items).toHaveLength(200);
  expect(saved).toMatchObject({ total: 450, more: true, problem: expect.any(String) });
});

test('client bills begin with 400, never fewer than the 300 shown before', async () => {
  server({ '/invoices': many(450, po) });
  expect((await invoiceApi.pages(1)).items).toHaveLength(400);
  expect((await invoiceApi.pages(2)).items).toHaveLength(450);
});

test('open requests are counted by the server; a plain list is counted here', async () => {
  const rows = many(450, (n) => ({ ...po(n), status: n % 3 ? 'open' : 'closed' }));
  server({ '/requisitions': rows });
  expect(await requisitionApi.countOpen()).toBe(300);
  expect(asked).toEqual(['/requisitions?status=open&page=1&limit=1']);
  clearApiMemory();
  server({ '/requisitions': rows.slice(0, 30) }, false);
  expect(await requisitionApi.countOpen()).toBe(20);
});

test('purchase orders: See More brings the older ones; the search finds an old order number before that', async () => {
  server({ '/purchase-orders': many(450, po) });
  await show(<PurchaseOrdersScreen {...props} />);
  expect(await screen.findByTestId('pos-older')).toHaveTextContent(/Showing 200 of 450/);
  const search = screen.getByPlaceholderText(/supplier/i);
  await fireEvent.changeText(search, 'PO-0007');
  expect(await screen.findByText(/PO-0007/)).toBeTruthy();
  await fireEvent.changeText(search, '');
  await fireEvent.press(screen.getByTestId('pos-older-more'));
  await waitFor(() => expect(screen.getByTestId('pos-older')).toHaveTextContent(/Showing 400 of 450/));
  await fireEvent.press(screen.getByTestId('pos-older-more'));
  await waitFor(() => expect(screen.queryByTestId('pos-older')).toBeNull());
});

test('purchase orders: a server without pages shows its list, with no See More', async () => {
  server({ '/purchase-orders': many(12, po) }, false);
  await show(<PurchaseOrdersScreen {...props} />);
  expect(await screen.findByText(/PO-0012/)).toBeTruthy();
  expect(screen.queryByTestId('pos-older')).toBeNull();
});

test('supplier payments: a total of a part says so; another tab starts from the newest', async () => {
  server({ '/supplier-payments': many(450, pay) });
  await show(<SupplierPaymentsScreen {...props} />);
  expect(await screen.findByTestId('spay-older')).toHaveTextContent(/Showing 400 of 450/);
  expect(screen.getByText(/Total Of These/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('spay-older-more'));
  await waitFor(() => expect(screen.queryByTestId('spay-older')).toBeNull());
  expect(screen.queryByText(/Total Of These/)).toBeNull();
  asked = [];
  await fireEvent.press(screen.getByTestId('spay-filter-paid'));
  await waitFor(() => expect(asked).toEqual([1, 2].map((n) => `/supplier-payments?status=paid&page=${n}&limit=200`)));
});

test('transfers: a failed older page keeps the list, says why, and See More tries again', async () => {
  server({ '/inventory/transfers': many(250, transfer) });
  await show(<TransfersTab row={{ open: '', show: jest.fn(), hide: jest.fn() }} />);
  await screen.findByTestId('transfers-older');
  broken = 'page=2';
  await fireEvent.press(screen.getByTestId('transfers-older-more'));
  await waitFor(() => expect(screen.getByTestId('transfers-older')).toHaveTextContent(/(internet|connection|network|reach).*Showing 200 of 250/i));
  expect(screen.getByTestId('transfer-TR-0250')).toBeTruthy();
  broken = '';
  await fireEvent.press(screen.getByTestId('transfers-older-more'));
  await waitFor(() => expect(screen.queryByTestId('transfers-older')).toBeNull());
});

test('a table stays on its page when older rows are added, and starts again for another list', async () => {
  const cols = [{ key: 'n', label: 'N', render: (r: Row) => r.number }];
  const table = (rows: Row[]) => <DataTable columns={cols} rows={rows} keyOf={(r) => r.id} testID="t" />;
  const rows = many(300, po);
  const v = await render(table(rows.slice(0, 200)));
  await fireEvent.press(screen.getByTestId('t-next'));
  await act(async () => { await v.rerender(table(rows)); });
  expect(screen.getByTestId('t-page')).toHaveTextContent(/Page 2 of 6/);
  await act(async () => { await v.rerender(table(rows.slice(5))); });
  expect(screen.getByTestId('t-page')).toHaveTextContent(/Page 1 of 6/);
});

test('board counts are "at least" while older bills are not loaded, and exact after', async () => {
  const bill = (n: number) => ({ ...po(n), status: 'draft', label: `D${n}`, draftNumber: n, project: { id: 'p1', name: 'Worli', code: 'P-001' }, client: { name: 'Lodha' }, invoiceDate: '2026-12-01', outstanding: 0, earlyBilling: null });
  server({ '/invoices': many(450, bill), '/projects': [], '/invoices/billing': [] });
  await show(<InvoicesScreen {...props} />);
  await fireEvent.press(await screen.findByTestId('inv-all')); // bills open as a sheet; this shows the board
  expect(await screen.findByText('400+')).toBeTruthy();
  expect(screen.getByText('Waiting For Money')).toBeTruthy(); // no sum of a part
  expect(screen.getByTestId('inv-all')).toHaveTextContent(/All Bills \(450\)/);
  await fireEvent.press(screen.getByTestId('inv-older-more'));
  expect(await screen.findByText('450')).toBeTruthy();
});
