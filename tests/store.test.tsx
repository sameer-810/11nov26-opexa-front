import { screen, fireEvent } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openModule } from './helpers/phoneMenu';

jest.mock('expo-location', () => ({ Accuracy: { High: 4 }, requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn() }));

async function signIn(email: string, password: string, tile: string) {
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), email);
  await fireEvent.changeText(screen.getByTestId('signin-password'), password);
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await screen.findByTestId(tile);
}

describe('Phase 4 - Store (store in-charge)', () => {
  test('sees stock with low-stock flag and registers then issues a tool', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    api.addUser({ email: 'store@airtech.in', password: 'Store12345', role: 'store_incharge', name: 'Store' });
    api.inventory.stock.push({ materialId: 'm1', code: 'MAT-00001', name: 'Copper pipe', unit: 'Rmt', location: { kind: 'warehouse', id: 'w1', name: 'Central Store' }, onHand: 40, reserved: 10, available: 30, value: 20000, avgRate: 500, minStock: 100, low: true });
    await signIn('store@airtech.in', 'Store12345', 'dashboard-screen');
    await openModule('store');
    await fireEvent.press(await screen.findByTestId('store-tab-stock'));
    expect(await screen.findByTestId('stock-MAT-00001-warehouse')).toHaveTextContent(/Copper pipe.*MAT-00001, Rmt.*Central Store.*30.*10.*40.*Below 100/); // free, kept, in store
    expect(screen.getByTestId('stock-total')).toHaveTextContent(/20,000/);

    await fireEvent.press(screen.getByTestId('store-home'));
    await fireEvent.press(await screen.findByTestId('store-tab-tools'));
    await fireEvent.press(await screen.findByTestId('tools-new'));
    await fireEvent.changeText(screen.getByTestId('tool-name'), 'Hilti drill');
    await fireEvent.press(screen.getByTestId('tool-add'));
    await fireEvent.press(await screen.findByTestId('tool-TL-0001'));
    await fireEvent.press(await screen.findByTestId('tool-do-issue'));
    await fireEvent.changeText(screen.getByTestId('tool-holder'), 'Cool Fitters');
    await fireEvent.press(screen.getByTestId('tool-issue-save'));
    expect(await screen.findByText(/With Cool Fitters/)).toBeTruthy(); // the tool's own page
    expect(api.inventory.tools[0]).toMatchObject({ status: 'issued' });
  });
});

describe('Phase 4 - package material on a material request (engineer)', () => {
  test('adds copper pipe against a BOQ line as non-billable', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    const eng = api.addUser({ email: 'eng@airtech.in', password: 'Eng12345', role: 'engineer', name: 'Ravi' });
    api.approverOptions.push({ id: 'md', name: 'Owner', role: 'owner', label: 'MD' });
    api.projects.push({ id: 'p1', code: 'P-001', name: 'Worli', clientName: 'Lodha', status: 'active', siteAddress: null, clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [eng.id] });
    api.boq.push({ id: 'i1', boqId: 'h1', projectId: 'p1', serialNo: '1.1', quantity: 2, rate: 90000, amount: 180000 });
    api.inventory.materials.push({ id: 'm1', code: 'MAT-00001', name: 'Copper pipe 3/8', unit: 'Rmt', category: null, minStock: 0, isActive: true });
    await signIn('eng@airtech.in', 'Eng12345', 'dashboard-screen');
    await openModule('projects');
    await fireEvent.press(await screen.findByTestId('project-P-001'));
    await fireEvent.press(await screen.findByTestId('ws-menu-boq'));
    await fireEvent.press(await screen.findByTestId('project-requisitions'));
    await fireEvent.press(await screen.findByTestId('new-requisition'));
    await fireEvent.press(await screen.findByTestId('mr-add-package'));
    await fireEvent(screen.getByTestId('mr-parent-2'), 'focus');
    await fireEvent.press(await screen.findByTestId('mr-parent-2-opt-i1'));
    await fireEvent(screen.getByTestId('mr-material-2'), 'focus');
    await fireEvent.press(await screen.findByTestId('mr-material-2-opt-m1'));
    await fireEvent.changeText(screen.getByTestId('mr-qty-2'), '120');
    expect(await screen.findByTestId('req-asked-above')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('req-review-open'));
    await fireEvent.press(screen.getByTestId('req-submit'));
    await screen.findByTestId('requisition-detail-screen');
    expect(api.reqs[0].lines).toEqual([expect.objectContaining({ billable: false, materialId: 'm1', qtyRequested: 120 })]);
  });
  test('extra material is billed only when linked to an approved extra-work item (Q21)', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    const eng = api.addUser({ email: 'eng@airtech.in', password: 'Eng12345', role: 'engineer', name: 'Ravi' });
    api.approverOptions.push({ id: 'md', name: 'Owner', role: 'owner', label: 'MD' });
    api.projects.push({ id: 'p1', code: 'P-001', name: 'Worli', clientName: 'Lodha', status: 'active', siteAddress: null, clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [eng.id] });
    api.boq.push({ id: 'i1', boqId: 'h1', projectId: 'p1', serialNo: '1.1', quantity: 2, rate: 90000, amount: 180000 });
    api.boq.push({ id: 'a1', boqId: 'h1', projectId: 'p1', serialNo: 'A1', quantity: 30, rate: 700, amount: 21000, tendered: false, additionalStatus: 'approved' });
    api.boq.push({ id: 'a2', boqId: 'h1', projectId: 'p1', serialNo: 'A2', quantity: 5, rate: 700, amount: 3500, tendered: false, additionalStatus: 'pending_approval' });
    api.inventory.materials.push({ id: 'm1', code: 'MAT-00001', name: 'Copper pipe 3/8', unit: 'Rmt', category: null, minStock: 0, isActive: true });
    await signIn('eng@airtech.in', 'Eng12345', 'dashboard-screen');
    await openModule('projects');
    await fireEvent.press(await screen.findByTestId('project-P-001'));
    await fireEvent.press(await screen.findByTestId('ws-menu-boq'));
    await fireEvent.press(await screen.findByTestId('project-requisitions'));
    await fireEvent.press(await screen.findByTestId('new-requisition'));
    await fireEvent.press(await screen.findByTestId('mr-add-package'));
    await fireEvent(screen.getByTestId('mr-parent-2'), 'focus');
    await fireEvent.press(await screen.findByTestId('mr-parent-2-opt-i1'));
    await fireEvent(screen.getByTestId('mr-material-2'), 'focus');
    await fireEvent.press(await screen.findByTestId('mr-material-2-opt-m1'));
    await fireEvent.changeText(screen.getByTestId('mr-qty-2'), '30');
    // Only the approved extra-work item is offered.
    expect(screen.getByTestId('mr-bill-2-a1')).toBeTruthy();
    expect(screen.queryByTestId('mr-bill-2-a2')).toBeNull();
    await fireEvent.press(screen.getByTestId('mr-bill-2-a1'));
    expect(await screen.findByTestId('req-asked-above')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('req-review-open'));
    await fireEvent.press(screen.getByTestId('req-submit'));
    await screen.findByTestId('requisition-detail-screen');
    expect(api.reqs[0].lines).toEqual([expect.objectContaining({ billable: false, materialId: 'm1', qtyRequested: 30, extraWorkItemId: 'a1' })]);
  });
});
