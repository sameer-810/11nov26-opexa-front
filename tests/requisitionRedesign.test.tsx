import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openModule } from './helpers/phoneMenu';
import { selectMrApprover, selectMrItem } from './helpers/mrWorkflow';
import { RequisitionLineDecisions } from '../src/modules/approval/components/RequisitionLineDecisions';

jest.mock('expo-location', () => ({ Accuracy: { High: 4 }, requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn() }));

function setup() {
  const api = installMockApi();
  api.approverOptions.push({ id: 'md', name: 'Owner', role: 'owner', label: 'MD' });
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  const eng = api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
  api.projects.push({ id: 'p1', code: 'P-001', name: 'Worli', clientName: 'Lodha', status: 'active', siteAddress: null, clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [eng.id] });
  api.boq.push({ id: 'i1', projectId: 'p1', serialNo: '1', quantity: 8, rate: 52000, amount: 416000 });
  return api;
}

async function openNewRequest() {
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), 'ravi@airtech.in');
  await fireEvent.changeText(screen.getByTestId('signin-password'), 'Ravi12345');
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await openModule('projects');
  await fireEvent.press(await screen.findByTestId('project-P-001'));
  await fireEvent.press(await screen.findByTestId('ws-menu-boq'));
  await fireEvent.press(await screen.findByTestId('project-requisitions'));
  await fireEvent.press(await screen.findByTestId('new-requisition'));
  await screen.findByTestId('new-requisition-screen');
  await selectMrItem();
}

test('each BOQ item shows its figures and one clearly marked box; the summary and a review come before sending', async () => {
  const api = setup();
  await openNewRequest();
  expect(screen.getByTestId('mr-boq-1').props.value).toBe('BOQ-001');
  expect(screen.getByTestId('mr-material-1').props.value).toContain('Item 1');
  expect(screen.getByTestId('req-extra-add')).toHaveTextContent('+ Add Extra Material');

  await fireEvent.changeText(screen.getByTestId('mr-qty-1'), '5');
  await selectMrApprover();
  expect(screen.queryByTestId('req-submit')).toBeNull();

  await fireEvent.press(screen.getByTestId('req-review-open'));
  expect(screen.getByText(/Check your request before sending/)).toBeTruthy();
  expect(screen.getByTestId('sum-boq-count')).toHaveTextContent('1');
  expect(screen.getByTestId('sum-boq-qty')).toHaveTextContent('5 Nos');
  expect(screen.getByTestId('sum-extra-count')).toHaveTextContent('0');
  expect(screen.getByTestId('review-boq-1')).toHaveTextContent(/BOQ\s*5 Nos/);
  expect(api.reqs).toHaveLength(0);
  // Changing a quantity goes back to editing; the review must be opened again.
  await fireEvent.changeText(screen.getByTestId('mr-qty-1'), '6');
  expect(screen.queryByTestId('req-submit')).toBeNull();
  await fireEvent.press(screen.getByTestId('req-review-open'));
  await fireEvent.press(screen.getByTestId('req-submit'));
  expect(await screen.findByTestId('req-created')).toBeTruthy();
  expect(api.reqs[0]).toMatchObject({ status: 'open', lines: [expect.objectContaining({ qtyRequested: 6 })] });
});

test('save as a draft, come back to it and send it', async () => {
  const api = setup();
  await openNewRequest();
  await fireEvent.changeText(screen.getByTestId('mr-qty-1'), '2');
  await fireEvent.press(screen.getByTestId('req-save-draft'));
  expect(await screen.findByTestId('req-draft-saved')).toBeTruthy();
  expect(screen.getByTestId('req-draft-box')).toHaveTextContent(/only you can see it/);
  expect(screen.queryByTestId('req-add-more')).toBeNull();
  expect(api.reqs[0].status).toBe('draft');

  await fireEvent.press(screen.getByTestId('req-continue-draft'));
  await waitFor(() => expect(screen.getByTestId('mr-qty-1').props.value).toBe('2'));
  await selectMrApprover();
  await fireEvent.press(screen.getByTestId('req-review-open'));
  await fireEvent.press(screen.getByTestId('req-submit'));
  await screen.findByTestId('req-created');
  expect(api.reqs).toHaveLength(1);
  expect(api.reqs[0].status).toBe('pending_approval');
});

test('additional material on a sent request: needs a reason, goes as a new request linked to the first', async () => {
  const api = setup();
  await openNewRequest();
  await fireEvent.changeText(screen.getByTestId('mr-qty-1'), '4');
  await selectMrApprover();
  await fireEvent.press(screen.getByTestId('req-review-open'));
  await fireEvent.press(screen.getByTestId('req-submit'));
  await screen.findByTestId('req-created');

  await fireEvent.press(screen.getByTestId('req-add-more'));
  expect(await screen.findByTestId('req-additional-info')).toHaveTextContent(/linked to MR-0001/);
  await selectMrItem();
  await selectMrApprover();
  await fireEvent.changeText(screen.getByTestId('mr-qty-1'), '1');
  await fireEvent.press(screen.getByTestId('req-review-open'));
  expect(screen.getByTestId('req-error')).toHaveTextContent(/Write why more material is needed/);

  await fireEvent.changeText(screen.getByTestId('req-additional-reason'), 'Second server room');
  await fireEvent.press(screen.getByTestId('req-review-open'));
  await fireEvent.press(screen.getByTestId('req-submit'));
  expect(await screen.findByTestId('req-parent')).toHaveTextContent('Additional material for MR-0001. Why: Second server room');
  expect(api.reqs[1]).toMatchObject({ parentId: 'r1', additionalReason: 'Second server room' });
  expect(api.reqs[0].lines[0].qtyRequested).toBe(4);
});

test('the approver sees BOQ figures for BOQ lines and extra material marked as extra', async () => {
  await render(<RequisitionLineDecisions
    lines={[
      { id: 'a', serialNo: '1', description: 'Split AC', unit: 'Nos', qtyRequested: 2, qtyApproved: 2, overBy: 0, kind: 'boq', boqQty: 10, previouslyRequested: 6, balance: 4 },
      { id: 'b', serialNo: 'MAT-00009', description: 'Universal clamp', unit: 'Nos', qtyRequested: 15, qtyApproved: 15, overBy: 0, kind: 'non_boq', inBoq: false },
      { id: 'c', serialNo: '3', description: 'Insulation sleeve 32mm', unit: 'Rmt', qtyRequested: 20, qtyApproved: 20, overBy: 0, kind: 'package' },
    ]}
    drafts={{}}
    onChange={jest.fn()}
  />);
  expect(screen.getByTestId('approve-line-1')).toHaveTextContent(/2 Nos/);
  expect(screen.getByTestId('approve-figures-1')).toHaveTextContent(/4 left in BOQ/);
  expect(screen.getByTestId('approve-line-1')).toHaveTextContent(/6 of 10 in the BOQ asked before/);
  expect(screen.getByTestId('approve-extra-MAT-00009')).toHaveTextContent('Non-BOQ');
  expect(screen.getByTestId('approve-extra-3')).toHaveTextContent('Extra For A BOQ Item');
  expect(screen.queryByTestId('approve-extra-1')).toBeNull();
  // Non-BOQ material is the last row.
  expect(screen.getAllByTestId(/^approve-line-/).map((r) => r.props.testID)).toEqual(['approve-line-1', 'approve-line-3', 'approve-line-MAT-00009']);
  expect(screen.getByTestId('approve-line-3')).toHaveTextContent(/does not change the BOQ quantity or rate/);
});

test('a line approved earlier shows "Approved already" and has no Approve or Reject button', async () => {
  await render(<RequisitionLineDecisions
    lines={[{ id: 'a', serialNo: '1', description: 'Split AC', unit: 'Nos', qtyRequested: 2, qtyApproved: 2, overBy: 0, status: 'approved', approvedEarlier: true }]}
    drafts={{}}
    onChange={jest.fn()}
  />);
  expect(screen.getByTestId('approved-already-1')).toHaveTextContent('Approved already');
  expect(screen.queryByTestId('ok-line-1')).toBeNull();
  expect(screen.queryByTestId('reject-line-1')).toBeNull();
});
