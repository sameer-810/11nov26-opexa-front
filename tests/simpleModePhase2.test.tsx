import { screen, fireEvent, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { installMockApi } from './helpers/mockApi';
import { installChallanMock } from './helpers/mockChallanApi';
import { installExpenseMock } from './helpers/mockExpenseApi';
import { renderApp } from './helpers/renderApp';
import { forceDefaultUiMode } from '../src/shared/uiMode';
import { statusSentence } from '../src/modules/requisition/simple/RequestStatus';
import type { Requisition } from '../src/modules/requisition/types';

jest.mock('expo-location', () => ({
  Accuracy: { High: 4, Highest: 6 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getCurrentPositionAsync: jest.fn(),
}));

// Words of the full app's tables: Simple Mode screens never show them.
const TECHNICAL = /BOQ qty|Requested before|Over BOQ|Dispatched|Ordered/;

beforeEach(() => forceDefaultUiMode(null)); // the real role rule: site roles start in Simple Mode

const project = (memberIds: string[], over: object = {}) => ({ id: 'p1', code: 'P-001', name: 'Worli', clientName: 'Lodha', status: 'active', siteAddress: 'Worli Sea Face', clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds, ...over });

async function signIn(email: string, password: string) {
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), email);
  await fireEvent.changeText(screen.getByTestId('signin-password'), password);
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await screen.findByTestId('simple-home');
}

const approvedRequest = (engId: string) => ({
  id: 'r1', number: 'MR-0001', projectId: 'p1', projectName: 'Worli', projectCode: 'P-001', raisedBy: { id: engId, name: 'Ravi Kumar' }, note: '', deliveryAddress: 'Worli, gate 2', neededBy: null,
  status: 'open', cancelReason: null, createdAt: new Date().toISOString(), overBoq: false, attachments: [], timeline: [],
  lines: [{ id: 'l1', workOrderItemId: 'i1', serialNo: '1', description: 'Split AC 2 TR', unit: 'Nos', boqQty: 10, previouslyRequested: 0, qtyRequested: 10, qtyApproved: 10, overBy: 0, overrideReason: null, status: 'approved', rejectReason: null, received: 0, pending: 10, receivable: 10 }],
});

test('request detail in plain words; "All 10 came" records the arrival for confirmation', async () => {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  const eng = api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
  api.projects.push(project([eng.id]));
  api.reqs.push(approvedRequest(eng.id));
  const dc = installChallanMock(api);
  await signIn('ravi@airtech.in', 'Ravi12345');

  await fireEvent.press(screen.getByTestId('simple-home-requests'));
  await fireEvent.press(await screen.findByTestId('req-MR-0001'));
  expect(await screen.findByTestId('simple-req-status')).toHaveTextContent('Approved. The purchaser is arranging the material.');
  expect(screen.getByTestId('simple-req-line-1')).toHaveTextContent(/Asked 10 Nos · Arrived 0 · Still to come 10/);
  expect(screen.getByTestId('requisition-detail-screen')).not.toHaveTextContent(TECHNICAL);

  await fireEvent.press(screen.getByTestId('req-material-received'));
  expect(await screen.findByTestId('mr-recv-line-1')).toHaveTextContent(/Still to come: 10 Nos/);
  expect(screen.queryByTestId('mr-recv-vehicle')).toBeNull(); // delivery details are optional, folded away
  await fireEvent.press(screen.getByTestId('mr-recv-all-1'));
  expect(screen.getByTestId('mr-recv-qty-1').props.value).toBe('10');
  await fireEvent.press(screen.getByTestId('mr-recv-qty-1-minus'));
  await fireEvent.press(screen.getByTestId('mr-recv-ok'));
  expect(await screen.findByText(/Stock is added only after they confirm/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('mr-recv-create'));
  expect(await screen.findByTestId('dc-created')).toHaveTextContent(/DC-0001/);
  // Recorded on a challan waiting for confirmation, with the user as receiver: no stock is added here.
  expect(dc.challans[0]).toMatchObject({ status: 'pending_confirmation', receivedByName: 'Ravi Kumar' });
  expect(dc.challans[0].lines[0]).toMatchObject({ qty: 9 });
});

test('status sentence covers each state', () => {
  const base = approvedRequest('u1') as unknown as Requisition;
  expect(statusSentence({ ...base, status: 'pending_approval', approver: { id: 'a', name: 'Priya' } }).text).toBe('Waiting for approval from Priya.');
  expect(statusSentence({ ...base, status: 'pending_approval', lines: [{ ...base.lines[0], variationId: 'v1' }] }).text).toMatch(/more than planned/);
  expect(statusSentence({ ...base, status: 'sent_back' })).toEqual({ tone: 'problem', text: 'Sent back to you. Change it and send it again.' });
  expect(statusSentence({ ...base, purchaseStatus: 'ordered' }).text).toBe('Approved. The material has been ordered.');
  expect(statusSentence({ ...base, lines: [{ ...base.lines[0], received: 4, pending: 6 }] }).text).toBe('Approved. Part of the material has arrived.');
  expect(statusSentence({ ...base, lines: [{ ...base.lines[0], received: 10, pending: 0 }] }).text).toBe('Everything has arrived.');
  expect(statusSentence({ ...base, closedAt: '2026-12-01' }).text).toMatch(/^Closed/);
});

test('check in and out with big buttons; the month list offers a correction request', async () => {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  const tech = api.addUser({ email: 'raju@airtech.in', password: 'Raju123456', role: 'staff', name: 'Raju' });
  api.projects.push(project([tech.id], { location: { lat: 19.0176, lng: 72.8172 } }));
  api.attendance.records.push({ id: 'old', date: '2026-11-11', checkIn: { time: '09:00' }, checkOut: { time: '17:00' }, workedMinutes: 480, project: null, flags: [] });
  (Location.getCurrentPositionAsync as jest.Mock).mockResolvedValue({ coords: { latitude: 19.0177, longitude: 72.8172, accuracy: 10 }, mocked: false });
  await signIn('raju@airtech.in', 'Raju123456');

  await fireEvent.press(screen.getByTestId('simple-home-attendance'));
  await waitFor(() => expect(screen.getByTestId('att-place-p1').props.accessibilityState.selected).toBe(true));
  expect(screen.getByTestId('att-fix-old')).toBeTruthy(); // P6: site staff ask to correct a punch from here
  await fireEvent.press(screen.getByTestId('att-check-in'));
  expect(await screen.findByTestId('att-message')).toHaveTextContent(/Checked in at 09:05/);
  await fireEvent.press(screen.getByTestId('att-check-out'));
  expect(await screen.findByTestId('att-message')).toHaveTextContent(/Checked out at 17:20/);
  expect(api.attendance.punches.map((p: { path: string }) => p.path)).toEqual(['/attendance/check-in', '/attendance/check-out']);
});

test('send material back from the home screen: back to store by default', async () => {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  const sup = api.addUser({ email: 'sunil@airtech.in', password: 'Sunil12345', role: 'supervisor', name: 'Sunil Site' });
  api.projects.push(project([sup.id]));
  api.materialRows.push({ workOrderItemId: 'i1', serialNo: '1', description: 'Split AC', unit: 'Nos', atSite: 6, rate: 52000 });
  installChallanMock(api);
  await signIn('sunil@airtech.in', 'Sunil12345');

  await fireEvent.press(await screen.findByTestId('simple-home-return'));
  await screen.findByTestId('new-return-screen');
  expect(screen.getByTestId('rt-type-store').props.accessibilityState.selected).toBe(true);
  expect(screen.queryByTestId('rt-challan')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('rt-search'), 'split');
  await fireEvent.press(screen.getByTestId('rt-search-pick-1'));
  await fireEvent.changeText(screen.getByTestId('rt-qty-1'), '2');
  await fireEvent.changeText(screen.getByTestId('rt-reason'), 'Extra on floor 6');
  await fireEvent.press(screen.getByTestId('rt-save'));
  await waitFor(() => expect(api.returns).toHaveLength(1));
  expect(api.returns[0]).toMatchObject({ type: 'store', reason: 'Extra on floor 6', lines: [{ workOrderItemId: 'i1', qty: 2 }] });
});

test('expense: "Yesterday" fills the date; one big button sends it for approval', async () => {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  const eng = api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
  api.projects.push(project([eng.id]));
  const exp = installExpenseMock(api);
  await signIn('ravi@airtech.in', 'Ravi12345');

  await fireEvent.press(screen.getByTestId('simple-home-expenses'));
  await fireEvent.press(await screen.findByTestId('exp-new'));
  await fireEvent.press(await screen.findByTestId('exp-category-c1'));
  await fireEvent.changeText(screen.getByTestId('exp-amount'), '450');
  await fireEvent.press(screen.getByTestId('exp-when-yesterday'));
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  expect(screen.getByTestId('exp-date').props.value).toBe(yesterday);
  await fireEvent.changeText(screen.getByTestId('exp-note'), 'Auto to Worli site');
  await fireEvent.press(screen.getByTestId('exp-camera'));
  expect(await screen.findByText(/to upload/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('exp-submit'));
  await waitFor(() => expect(exp.vouchers[0]).toMatchObject({ amount: 450, date: yesterday, status: 'submitted' }));
});

test('technician: call button, "Problem solved" card, big Save visit', async () => {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  const raju = api.addUser({ email: 'raju@airtech.in', password: 'Raju123456', role: 'staff', name: 'Raju' });
  api.service.tickets.push({
    id: 'aaaaaaaaaaaaaaaaaaaaaaaa', number: 'SR-0001', kind: 'complaint', title: 'Not cooling', description: '', priority: 'urgent', project: { id: 'p1', code: 'P-001', name: 'Worli Tower' },
    asset: null, contactName: 'Mr Shah', contactPhone: '9820000000', source: 'client-link', status: 'assigned', underWarranty: true, charge: 0, assignedTo: { id: raju.id, name: 'Raju' },
    visits: [], createdAt: new Date().toISOString(), resolvedAt: null, closedAt: null, clientRating: null,
  });
  await signIn('raju@airtech.in', 'Raju123456');

  await fireEvent.press(screen.getByTestId('simple-home-service'));
  await fireEvent.press(await screen.findByTestId('svc-row-SR-0001'));
  expect(await screen.findByTestId('tk-call')).toHaveTextContent('Call Mr Shah');
  await fireEvent.changeText(screen.getByTestId('tk-note'), 'Gas refilled');
  await fireEvent.press(screen.getByTestId('tk-vstatus-resolved'));
  await fireEvent.press(screen.getByTestId('tk-save-visit'));
  await waitFor(() => expect(api.service.visits[0]).toMatchObject({ note: 'Gas refilled', status: 'resolved' }));
});
