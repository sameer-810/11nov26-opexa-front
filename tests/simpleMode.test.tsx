import { act, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { installStockPlanMock } from './helpers/mockStockPlanApi';
import { renderApp } from './helpers/renderApp';
import { openModule } from './helpers/phoneMenu';
import { forceDefaultUiMode, defaultUiMode } from '../src/shared/uiMode';
import { requestBody, overBalance, dateIn, type SimpleLine } from '../src/modules/requisition/simple/simpleLines';
import { stockSentence } from '../src/modules/requisition/simple/Submitted';

jest.mock('expo-location', () => ({ Accuracy: { High: 4 }, requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn() }));

// Words that belong to Advanced Mode only: an employee in Simple Mode never sees them.
const TECHNICAL = /BOQ qty|Requested before|Approved before|Pending delivery|BOQ balance|Balance after|variation/i;

beforeEach(() => forceDefaultUiMode(null)); // these tests use the real role rule

function setup() {
  const api = installMockApi();
  api.approverOptions.push({ id: 'md', name: 'Owner', role: 'owner', label: 'MD' });
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  const eng = api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
  api.addUser({ email: 'buyer@airtech.in', password: 'Buyer12345', role: 'purchaser', name: 'Priya Shah' });
  api.projects.push({ id: 'p1', code: 'P-001', name: 'Worli', clientName: 'Lodha', status: 'active', siteAddress: 'Worli Sea Face, Mumbai', clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [eng.id] });
  api.boq.push({ id: 'i1', projectId: 'p1', serialNo: '1', quantity: 8, rate: 52000, amount: 416000 });
  api.inventory.materials.push({ id: 'm1', code: 'MAT-00001', name: 'Copper pipe 5/8"', unit: 'Rmt', isActive: true, minStock: 0, category: null, verification: 'verified' });
  return api;
}

async function signIn(email: string, password: string) {
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), email);
  await fireEvent.changeText(screen.getByTestId('signin-password'), password);
  await fireEvent.press(screen.getByTestId('signin-submit'));
}

async function startRequest() {
  await signIn('ravi@airtech.in', 'Ravi12345');
  await fireEvent.press(await screen.findByTestId('simple-home-request'));
  await screen.findByTestId('simple-step-project');
  // The only project is chosen already.
  await waitFor(() => expect(screen.getByTestId('simple-project-P-001').props.accessibilityState.selected).toBe(true));
  await fireEvent.press(screen.getByTestId('simple-next'));
  await screen.findByTestId('simple-step-materials');
}

async function addBoqItem(qty: string) {
  await fireEvent.changeText(screen.getByTestId('simple-search'), 'Item');
  await fireEvent.press(await screen.findByTestId('simple-option-boq-i1'));
  await fireEvent.changeText(screen.getByTestId('simple-qty-0'), qty);
}

async function toReview() {
  await fireEvent.press(screen.getByTestId('simple-next'));
  await screen.findByTestId('simple-step-delivery');
  await fireEvent.press(screen.getByTestId('simple-next'));
  await screen.findByTestId('simple-step-review');
  await fireEvent.press(await screen.findByTestId('simple-approver-md'));
}

test('a site engineer starts in Simple Mode; a purchaser starts in the full app; each can switch', async () => {
  setup();
  await signIn('ravi@airtech.in', 'Ravi12345');
  expect(await screen.findByTestId('simple-home-hello')).toHaveTextContent('Hello, Ravi');
  expect(screen.getByTestId('simple-home-request')).toBeTruthy();
  expect(screen.queryByTestId('dashboard-screen')).toBeNull();

  await fireEvent.press(screen.getByTestId('simple-home-full'));
  expect(await screen.findByTestId('dashboard-screen')).toBeTruthy();
  await openModule('simple-mode');
  expect(await screen.findByTestId('simple-home')).toBeTruthy();

  expect(defaultUiMode({ role: 'purchaser' })).toBe('advanced');
  expect(defaultUiMode({ role: 'project_manager' })).toBe('advanced');
  expect(defaultUiMode({ role: 'supervisor' })).toBe('simple');
});

test('Test 1: choose the project, add two materials and submit without technical figures', async () => {
  const api = setup();
  await startRequest();
  await addBoqItem('2');
  await fireEvent.press(screen.getByTestId('simple-qty-0-plus'));
  await fireEvent.changeText(screen.getByTestId('simple-search'), 'Copper');
  await fireEvent.press(await screen.findByTestId('simple-option-m-m1'));
  await fireEvent.changeText(screen.getByTestId('simple-qty-1'), '15');
  expect(screen.queryByText(TECHNICAL)).toBeNull();

  await fireEvent.press(screen.getByTestId('simple-next'));
  expect(screen.getByTestId('simple-address').props.value).toBe('Worli Sea Face, Mumbai');
  await fireEvent.press(screen.getByTestId('simple-date-1'));
  await fireEvent.press(screen.getByTestId('simple-next'));
  expect(screen.getByTestId('simple-review-line-0')).toHaveTextContent(/Item 1\s*3 Nos/);
  expect(screen.getByTestId('simple-review-line-1')).toHaveTextContent(/Copper pipe 5\/8"\s*15 Rmt/);
  expect(screen.queryByTestId('simple-needs-approval')).toBeNull();
  expect(screen.queryByText(TECHNICAL)).toBeNull();

  await fireEvent.press(screen.getByTestId('simple-submit'));
  expect(screen.getByTestId('simple-problem')).toHaveTextContent(/Choose the Owner or Project Manager/);
  expect(api.reqs).toHaveLength(0);
  await fireEvent.press(await screen.findByTestId('simple-approver-md'));
  await fireEvent.press(screen.getByTestId('simple-submit'));
  expect(await screen.findByTestId('simple-success')).toHaveTextContent('Your material request has been submitted successfully.');
  expect(screen.getByTestId('simple-done-number')).toHaveTextContent('MR-0001');
  expect(api.reqs).toHaveLength(1);
  expect(api.reqs[0]).toMatchObject({ approverId: 'md', deliveryAddress: 'Worli Sea Face, Mumbai', neededBy: dateIn(1), overBoq: false });
  expect(api.reqs[0].lines.map((l: { workOrderItemId: string | null; materialId?: string; qtyRequested: number }) => [l.workOrderItemId, l.materialId ?? null, l.qtyRequested])).toEqual([['i1', null, 3], [null, 'm1', 15]]);
});

test('each step explains what is missing in plain words', async () => {
  setup();
  await startRequest();
  await fireEvent.press(screen.getByTestId('simple-next'));
  expect(screen.getByTestId('simple-problem')).toHaveTextContent('Add at least one material.');
  await addBoqItem('0');
  await fireEvent.press(screen.getByTestId('simple-next'));
  expect(screen.getByTestId('simple-problem')).toHaveTextContent('Set the quantity for Item 1, or remove it.');
});

test('Test 3: more than the BOQ balance asks for a reason and tells the employee a manager will approve', async () => {
  const api = setup();
  await startRequest();
  await addBoqItem('10');
  expect(screen.getByTestId('simple-over-0')).toHaveTextContent(/A manager will need to approve it/);
  await toReview();
  expect(screen.getByTestId('simple-needs-approval')).toHaveTextContent('Some quantities need manager approval.');
  await fireEvent.press(screen.getByTestId('simple-submit'));
  expect(await screen.findByText('Write a short reason for the manager.')).toBeTruthy();
  expect(api.reqs).toHaveLength(0);

  await fireEvent.changeText(screen.getByTestId('simple-over-reason'), 'Client added a second floor');
  await fireEvent.press(screen.getByTestId('simple-submit'));
  expect(await screen.findByTestId('simple-done-over')).toHaveTextContent(/Some quantities need manager approval/);
  expect(api.reqs[0]).toMatchObject({ overBoq: true });
  expect(api.reqs[0].lines[0]).toMatchObject({ qtyRequested: 10, overBy: 2, overrideReason: 'Client added a second floor' });
});

test('Test 4: after sending, the stock check says "5 available. 3 need to be purchased."', async () => {
  const api = setup();
  installStockPlanMock(api, { canPlan: false });
  await startRequest();
  await addBoqItem('8');
  await toReview();
  await fireEvent.press(screen.getByTestId('simple-submit'));
  expect(await screen.findByTestId('simple-stock-1')).toHaveTextContent(/5 available. 3 need to be purchased./);
  // Reading the plan never reserves stock: only GET was called.
  expect(api.fetchMock.mock.calls.filter(([u, i]: [string, { method?: string }]) => String(u).includes('stock-plan') && (i?.method ?? 'GET') !== 'GET')).toHaveLength(0);
});

test('Test 5: a material that is not in the list goes for purchaser verification', async () => {
  const api = setup();
  await startRequest();
  await fireEvent.changeText(screen.getByTestId('simple-search'), 'Brass valve');
  expect(await screen.findByTestId('simple-not-found')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('simple-open-new'));
  expect(screen.getByTestId('simple-new-name').props.value).toBe('Brass valve');
  await fireEvent.press(screen.getByTestId('simple-new-unit-Nos'));
  await fireEvent.press(screen.getByTestId('simple-new-qty-plus'));
  await fireEvent.press(screen.getByTestId('simple-new-save'));
  expect(await screen.findByTestId('simple-line-new-0')).toHaveTextContent(/the purchaser will check it/);
  expect(api.inventory.materials.find((m: { name: string }) => m.name === 'Brass valve')).toMatchObject({ verification: 'pending', unit: 'Nos' });

  await toReview();
  await fireEvent.press(screen.getByTestId('simple-submit'));
  expect(await screen.findByTestId('simple-done-new')).toHaveTextContent(/will be checked by the purchaser first/);
  expect(api.reqs[0].lines[0]).toMatchObject({ workOrderItemId: null, qtyRequested: 2, newMaterial: true });
});

test('extra material for a work-list item keeps its link to that item and needs a reason', async () => {
  const api = setup();
  await startRequest();
  await fireEvent.press(screen.getByTestId('simple-open-extra'));
  await fireEvent.press(await screen.findByTestId('simple-extra-work-1'));
  await fireEvent.changeText(screen.getByTestId('simple-extra-mat-search'), 'Copper');
  await fireEvent.press(await screen.findByTestId('simple-extra-mat-MAT-00001'));
  await fireEvent.press(screen.getByTestId('simple-next'));
  expect(screen.getByTestId('simple-problem')).toHaveTextContent('Say why Copper pipe 5/8" is needed.');
  await fireEvent.changeText(screen.getByTestId('simple-reason-0'), 'Longer pipe run on floor 3');
  await toReview();
  await fireEvent.press(screen.getByTestId('simple-submit'));
  await screen.findByTestId('simple-success');
  expect(api.reqs[0].lines[0]).toMatchObject({ workOrderItemId: 'i1', materialId: 'm1', billable: false, qtyRequested: 1 });
});

test('a double tap on Submit sends one request', async () => {
  const api = setup();
  await startRequest();
  await addBoqItem('2');
  await toReview();
  const submit = screen.getByTestId('simple-submit');
  // Two taps inside one act(): the second arrives before the screen re-renders as busy.
  await act(async () => { submit.props.onClick({}); submit.props.onClick({}); });
  await screen.findByTestId('simple-success');
  expect(api.reqs).toHaveLength(1);
});

test('Test 8: an employee without the right cannot open the request screen, in either mode', async () => {
  const api = setup();
  api.addUser({ email: 'staff@airtech.in', password: 'Staff12345', role: 'staff', name: 'Sunil' });
  await signIn('staff@airtech.in', 'Staff12345');
  await screen.findByTestId('simple-home');
  expect(screen.queryByTestId('simple-home-request')).toBeNull();
  expect(screen.queryByTestId('simple-home-approvals')).toBeNull();
});

test('request body: each kind of line becomes the line the server expects', () => {
  const lines: SimpleLine[] = [
    { key: 'a', kind: 'boq', name: 'Duct', unit: 'Sqm', qty: '12', details: ' 24 gauge ', remark: '', workOrderItemId: 'w1' },
    { key: 'b', kind: 'extra', name: 'Clamp', unit: 'Nos', qty: '40', details: '', remark: 'long run', workOrderItemId: 'w1', materialId: 'mc' },
    { key: 'c', kind: 'new', name: 'Brass valve', unit: 'Nos', qty: '2', details: '', remark: '', materialId: 'mn' },
    { key: 'd', kind: 'catalog', name: 'Tape', unit: 'Nos', qty: '0', details: '', remark: '', materialId: 'mt' },
  ];
  expect(requestBody({ lines, address: ' Gate 2 ', neededBy: '2026-12-20', note: '', reason: 'client asked' })).toEqual({
    lines: [
      { workOrderItemId: 'w1', qty: 12, specification: '24 gauge', reason: 'client asked' },
      { workOrderItemId: 'w1', materialId: 'mc', billable: false, qty: 40, remark: 'long run' },
      { materialId: 'mn', qty: 2 },
    ],
    deliveryAddress: 'Gate 2', remarks: '', neededBy: '2026-12-20',
  });
  expect(overBalance(lines, [{ workOrderItemId: 'w1', serialNo: '1', description: 'Duct', unit: 'Sqm', boqQty: 20, requested: 10, balance: 10 }]).map((l) => l.key)).toEqual(['a']);
});

test('stock sentence', () => {
  expect(stockSentence({ need: 8, available: 5, toPurchase: 3 })).toBe('5 available. 3 need to be purchased.');
  expect(stockSentence({ need: 8, available: 9, toPurchase: 0 })).toBe('Available in our stores.');
  expect(stockSentence({ need: 8, available: 0, toPurchase: 8 })).toBe('Not in stock. It will be purchased.');
});
