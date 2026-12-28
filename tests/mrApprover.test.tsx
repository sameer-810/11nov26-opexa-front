import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openModule } from './helpers/phoneMenu';
import { BoqLines } from '../src/modules/requisition/components/BoqLines';
import { ForwardApproval } from '../src/modules/approval/components/ForwardApproval';
import { approvalApi } from '../src/modules/approval/api/approvalApi';

jest.mock('expo-location', () => ({ Accuracy: { High: 4 }, requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn() }));
afterEach(() => jest.restoreAllMocks());

test('Phase C - the engineer sends the material request to the project manager', async () => {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  const eng = api.addUser({ email: 'salman@airtech.in', password: 'Salman123', role: 'engineer', name: 'Salman' });
  api.projects.push({ id: 'p1', code: 'P-001', name: 'ABC Mall', clientName: 'ABC', status: 'active', siteAddress: 'Ground Floor', clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [eng.id] });
  api.boq.push({ id: 'i1', projectId: 'p1', boqId: 'boq-1', boqNumber: 'BOQ-001', serialNo: '1', quantity: 100, rate: 700, amount: 70000 });
  api.approverOptions.push({ id: 'md', name: 'Ehtesham', role: 'owner', label: 'MD' }, { id: 'pm', name: 'Ahmed', role: 'project_manager', label: 'Project Manager' });

  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), 'salman@airtech.in');
  await fireEvent.changeText(screen.getByTestId('signin-password'), 'Salman123');
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await openModule('projects');
  await fireEvent.press(await screen.findByTestId('project-P-001'));
  await fireEvent.press(await screen.findByTestId('ws-menu-boq'));
  await fireEvent.press(await screen.findByTestId('project-requisitions'));
  await fireEvent.press(await screen.findByTestId('new-requisition'));
  await fireEvent(screen.getByTestId('mr-boq-1'), 'focus');
  await fireEvent.press(await screen.findByText('BOQ-001'));
  await fireEvent(screen.getByTestId('mr-material-1'), 'focus');
  await fireEvent.press(await screen.findByText('1 · Item 1'));
  await fireEvent.changeText(screen.getByTestId('mr-qty-1'), '10');
  expect(screen.getByTestId('req-asked-above')).toBeTruthy();
  expect(screen.queryByText(/Ehtesham|Ahmed/)).toBeNull(); // nobody is picked or named
  await fireEvent.press(screen.getByTestId('req-review-open'));
  await fireEvent.press(screen.getByTestId('req-submit'));
  await waitFor(() => expect(api.reqs).toHaveLength(1));
  expect(api.reqs[0].approverId).toBeNull();
});

test('Phase C - each BOQ line shows delivered and pending, and the total requested with this request', async () => {
  const row = { workOrderItemId: 'i1', serialNo: '1', description: 'Copper pipe', unit: 'RMT', boqQty: 100, approvedBoqQty: 100, requested: 60, delivered: 45, pending: 15, balance: 40 };
  await render(<BoqLines rows={[row]} value={{ i1: { qty: '50', specification: '' } }} onChange={jest.fn()} />);
  expect(screen.getByTestId('req-delivered-1')).toHaveTextContent(/Delivered\s*45 RMT/);
  expect(screen.getByTestId('req-pending-1')).toHaveTextContent(/Pending delivery\s*15 RMT/);
  expect(screen.getByTestId('req-requested-1')).toHaveTextContent(/Requested before\s*60 RMT/);
  expect(screen.getByTestId('req-balance-1')).toHaveTextContent(/Available BOQ balance\s*40 RMT/);
  expect(screen.getByTestId('req-exceed-1')).toHaveTextContent('10 RMT over the BOQ balance: needs a BOQ variation');
});

test('Phase C - the approver forwards to another approver with a reason', async () => {
  jest.spyOn(approvalApi, 'forwardOptions').mockResolvedValue([{ id: 'ravi', name: 'Ravi', label: 'Director' }]);
  const fwd = jest.spyOn(approvalApi, 'forward').mockResolvedValue({} as never);
  const done = jest.fn();
  await render(<ForwardApproval approvalId="a1" onDone={done} />);
  await fireEvent.press(screen.getByTestId('forward-a1'));
  await fireEvent.press(await screen.findByTestId('forward-to-ravi'));
  await fireEvent.press(screen.getByTestId('forward-send'));
  expect(await screen.findByTestId('forward-problem')).toHaveTextContent('Say why you are forwarding it');
  await fireEvent.changeText(screen.getByTestId('forward-reason'), 'On leave tomorrow');
  await fireEvent.press(screen.getByTestId('forward-send'));
  await waitFor(() => expect(fwd).toHaveBeenCalledWith('a1', 'ravi', 'On leave tomorrow'));
  expect(done).toHaveBeenCalled();
});
