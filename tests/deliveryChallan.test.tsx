import { Linking } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import { act, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { installChallanMock } from './helpers/mockChallanApi';
import { renderApp } from './helpers/renderApp';
import { openModule } from './helpers/phoneMenu';

jest.mock('expo-location', () => ({ Accuracy: { High: 4 }, requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn() }));

function setup() {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  const eng = api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
  api.projects.push({ id: 'p1', code: 'P-001', name: 'Worli', clientName: 'Lodha', status: 'active', siteAddress: 'Worli Sea Face', clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [eng.id] });
  api.reqs.push({
    id: 'r1', number: 'MR-0001', projectId: 'p1', projectName: 'Worli', projectCode: 'P-001', raisedBy: { id: eng.id, name: 'Ravi Kumar' }, note: '', deliveryAddress: 'Worli, gate 2', neededBy: null,
    status: 'open', cancelReason: null, createdAt: new Date().toISOString(), overBoq: false, attachments: [], timeline: [],
    lines: [{ id: 'l1', workOrderItemId: 'i1', serialNo: '1', description: 'Split AC 2 TR', unit: 'Nos', boqQty: 10, previouslyRequested: 0, qtyRequested: 10, qtyApproved: 10, overBy: 0, overrideReason: null, status: 'approved', rejectReason: null, received: 0, pending: 10, receivable: 10 }],
  });
  const dc = installChallanMock(api);
  return { api, dc };
}

async function signIn(email: string, password: string) {
  const ref = await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), email);
  await fireEvent.changeText(screen.getByTestId('signin-password'), password);
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await screen.findByTestId('dashboard-screen');
  return ref;
}

async function openRequest() {
  await openModule('projects');
  await fireEvent.press(await screen.findByTestId('project-P-001'));
  await fireEvent.press(await screen.findByTestId('ws-menu-boq'));
  await fireEvent.press(await screen.findByTestId('project-requisitions'));
  await fireEvent.press(await screen.findByTestId('req-MR-0001'));
}

describe('1C/1D - Material received and delivery challan', () => {
  test('quantity cannot pass the pending; OK shows the summary; Create challan makes DC-0001 with pending 2', async () => {
    const { dc } = setup();
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await signIn('ravi@airtech.in', 'Ravi12345');
    await openRequest();
    expect(await screen.findByTestId('req-pending-1')).toHaveTextContent('10');
    await fireEvent.press(screen.getByTestId('req-material-received'));

    expect(await screen.findByTestId('mr-recv-line-1')).toHaveTextContent(/Split AC 2 TR\s*Nos\s*10\s*0\s*10/);
    expect(screen.getByTestId('mr-recv-received-by').props.value).toBe('Ravi Kumar');
    await fireEvent.changeText(screen.getByTestId('mr-recv-qty-1'), '12');
    await fireEvent.press(screen.getByTestId('mr-recv-ok'));
    expect(screen.getByText('Only 10 Nos pending')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('mr-recv-qty-1'), '');
    await fireEvent.press(screen.getByTestId('mr-recv-ok'));
    expect(screen.getByTestId('mr-recv-error')).toHaveTextContent(/at least one item/);

    await fireEvent.changeText(screen.getByTestId('mr-recv-qty-1'), '8');
    await fireEvent.changeText(screen.getByTestId('mr-recv-supplier'), 'Cool Traders');
    await fireEvent.changeText(screen.getByTestId('mr-recv-vendor-challan'), 'VC-771');
    await fireEvent.changeText(screen.getByTestId('mr-recv-vehicle'), 'MH01AB1234');
    await fireEvent.changeText(screen.getByTestId('mr-recv-remarks'), 'Boxes sealed');
    await fireEvent.press(screen.getByTestId('mr-recv-ok'));
    expect(await screen.findByTestId('mr-confirm-1')).toHaveTextContent(/8 Nos.*2 still to come after this|2 still to come after this.*8 Nos/);
    await fireEvent.press(screen.getByTestId('mr-recv-create'));

    expect(await screen.findByTestId('dc-created')).toHaveTextContent(/DC-0001/);
    expect(screen.getByTestId('dc-line-1')).toHaveTextContent(/Split AC 2 TR\s*10 Nos\s*8 Nos\s*8 Nos\s*2 Nos/);
    expect(screen.getByTestId('dc-info')).toHaveTextContent(/Cool Traders.*VC-771.*MH01AB1234/);
    expect(dc.challans[0]).toMatchObject({ number: 'DC-0001', vendorChallanNo: 'VC-771', receivedByName: 'Ravi Kumar', remarks: 'Boxes sealed' });

    await fireEvent.press(screen.getByTestId('dc-print'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/print\/delivery-challans\/dc1\?/)));
    // D4: recorded at site, waiting for the store / PM; the engineer cannot confirm it but may withdraw it.
    expect(screen.getByTestId('dc-status')).toHaveTextContent('Waiting for confirmation');
    expect(screen.getByTestId('dc-created')).toHaveTextContent(/once the store or project manager confirms/);
    expect(screen.getByTestId('dc-awaiting')).toBeTruthy();
    expect(screen.queryByTestId('dc-confirm')).toBeNull();
    expect(screen.getByTestId('dc-cancel')).toBeTruthy();

    // Back on the request: 8 held for confirmation, nothing received yet, the challan in its delivery history.
    await fireEvent.press(screen.getByTestId('dc-open-mr'));
    expect(await screen.findByTestId('dc-DC-0001')).toBeTruthy();
    expect(screen.getByTestId('dc-status-DC-0001')).toHaveTextContent('Waiting for confirmation');
    expect(screen.getByTestId('req-awaiting-1')).toHaveTextContent('8 Nos received, waiting for confirmation');
    expect(screen.getByTestId('req-pending-1')).toHaveTextContent('10');
    expect(screen.getByTestId('req-lots-1')).toHaveTextContent('Lots: DC-0001 8 (waiting)');
    open.mockRestore();
  });

  test('a manager cancels with a reason; the challan list searches by number', async () => {
    const { api, dc } = setup();
    const ref = await signIn('owner@airtech.in', 'Owner12345');
    await openRequest();
    await fireEvent.press(await screen.findByTestId('req-material-received'));
    await fireEvent.changeText(await screen.findByTestId('mr-recv-qty-1'), '4');
    await fireEvent.press(screen.getByTestId('mr-recv-ok'));
    await fireEvent.press(await screen.findByTestId('mr-recv-create'));
    await screen.findByTestId('dc-created');
    // Someone else recorded it (Ravi in the mock), so the owner confirms: stock moves now.
    await fireEvent.press(screen.getByTestId('dc-confirm'));
    expect(await screen.findByTestId('dc-confirmed-by')).toHaveTextContent(/Confirmed By.*Owner/);
    expect(screen.getByTestId('dc-status')).toHaveTextContent('Received');
    expect(screen.getByTestId('dc-history')).toHaveTextContent(/Confirmed by Owner/);
    await fireEvent.press(screen.getByTestId('dc-open-mr'));
    await fireEvent.press(await screen.findByTestId('req-material-received'));
    await fireEvent.changeText(await screen.findByTestId('mr-recv-qty-1'), '6');
    await fireEvent.press(screen.getByTestId('mr-recv-ok'));
    await fireEvent.press(await screen.findByTestId('mr-recv-create'));
    expect(await screen.findByTestId('dc-created')).toHaveTextContent(/DC-0002/);
    await fireEvent.press(screen.getByTestId('dc-confirm'));
    await screen.findByTestId('dc-confirmed-by');
    expect(api.reqs[0].lines[0]).toMatchObject({ received: 10, pending: 0 });
    // Nothing pending any more: no entry form, Create challan is off.
    await fireEvent.press(screen.getByTestId('dc-open-mr'));
    expect(await screen.findByTestId('req-pending-1')).toHaveTextContent('0');
    expect(screen.queryByTestId('req-material-received')).toBeNull();
    await act(async () => { ref.dispatch(CommonActions.navigate({ name: 'MaterialReceived', params: { requisitionId: 'r1' } })); });
    expect(await screen.findByTestId('mr-recv-all-done')).toHaveTextContent('Everything on this request has been received.');
    expect(screen.queryByTestId('mr-recv-qty-1')).toBeNull();
    expect(screen.queryByTestId('mr-recv-ok')).toBeNull();
    expect(screen.getByTestId('mr-recv-create')).toBeDisabled();
    await act(async () => { ref.dispatch(CommonActions.navigate({ name: 'ChallanDetail', params: { id: dc.challans[0].id } })); });
    await screen.findByTestId('challan-detail-screen');

    await fireEvent.press(screen.getByTestId('dc-cancel'));
    await fireEvent.press(screen.getByTestId('dc-cancel-confirm'));
    expect(screen.getByTestId('dc-error')).toHaveTextContent(/reason/);
    await fireEvent.changeText(screen.getByTestId('dc-cancel-reason'), 'Counted twice');
    await fireEvent.press(screen.getByTestId('dc-cancel-confirm'));
    expect(await screen.findByTestId('dc-cancelled')).toHaveTextContent(/Counted twice/);
    // A cancelled challan says so prominently and no longer shows its stale running totals.
    expect(screen.getByTestId('dc-status')).toHaveTextContent('Cancelled');
    expect(screen.getByTestId('dc-cancelled-note')).toHaveTextContent(/material request to see what is pending now/);
    expect(screen.getByTestId('dc-line-1')).not.toHaveTextContent(/Pending|0$/);
    expect(screen.queryByText('Delivered to date')).toBeNull();
    expect(dc.challans[0]).toMatchObject({ number: 'DC-0002', status: 'cancelled' });
  });

  test('project challan list, search by DC number', async () => {
    const { api, dc } = setup();
    api.reqs[0].lines[0].receivable = 10;
    await signIn('ravi@airtech.in', 'Ravi12345');
    await openRequest();
    for (const q of ['3', '2']) {
      await fireEvent.press(await screen.findByTestId('req-material-received'));
      await fireEvent.changeText(await screen.findByTestId('mr-recv-qty-1'), q);
      await fireEvent.press(screen.getByTestId('mr-recv-ok'));
      await fireEvent.press(await screen.findByTestId('mr-recv-create'));
      await screen.findByTestId('dc-created');
      await fireEvent.press(screen.getByTestId('dc-open-mr'));
    }
    expect(dc.challans.map((c) => c.number)).toEqual(['DC-0002', 'DC-0001']);
    expect(await screen.findByTestId('dc-DC-0002')).toBeTruthy();
    // The search box comes with more than 8 challans.
    dc.challans.push(...Array.from({ length: 7 }, (_, i) => ({ ...dc.challans[0], id: `x${i}`, number: `DC-010${i}` })));
    // MR -> requests -> project -> its challans.
    await fireEvent.press(screen.getByTestId('back'));
    await fireEvent.press(await screen.findByTestId('back'));
    await fireEvent.press(await screen.findByTestId('back'));
    await fireEvent.press(await screen.findByTestId('ws-menu-challans'));
    expect(await screen.findByTestId('dc-DC-0001')).toBeTruthy();
    expect(screen.getByTestId('dc-DC-0002')).toBeTruthy();
    await fireEvent.changeText(await screen.findByTestId('dc-search'), 'dc-0001');
    await waitFor(() => expect(screen.queryByTestId('dc-DC-0002')).toBeNull());
    await fireEvent.press(screen.getByTestId('dc-DC-0001'));
    expect(await screen.findByTestId('challan-detail-screen')).toBeTruthy();
    expect(screen.getByTestId('dc-line-1')).toHaveTextContent(/3/);
  });
});
