import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BoqVariationPanel } from '../src/modules/project/components/BoqVariationPanel';
import { variationApi } from '../src/modules/variation/variationApi';
import { requisitionApi } from '../src/modules/requisition/api/requisitionApi';
import { approvalApi } from '../src/modules/approval/api/approvalApi';
import { projectFinanceApi } from '../src/modules/projectFinance/projectFinanceApi';
import * as client from '../src/shared/api/apiClient';
import type { Variation } from '../src/modules/variation/types';

const me = { id: 'eng', role: 'engineer', permissions: ['requisition.create'] };
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: me }) }));
afterEach(() => jest.restoreAllMocks());

const variation = (over: Partial<Variation> = {}): Variation => ({
  id: 'v1', number: 'VAR-0001', projectId: 'p1', workOrderItemId: 'w2', serialNo: '2', description: 'Split AC 2 TR', unit: 'Nos', extraQty: 2, boqQty: 10, approvedBefore: 0,
  reason: 'Two more rooms', status: 'draft', requisition: null, requestedBy: { id: 'eng', name: 'Salman' }, approvedBy: null, approvedAt: null, decisionNote: '', createdAt: '2026-12-01',
  revision: 1, reapprovalRequired: false, history: [{ action: 'requested', by: { id: 'eng', name: 'Salman' }, at: '2026-12-01T10:00:00Z', from: '', to: 'draft', note: 'Two more rooms' }], ...over,
});
const owner = { id: 'md', name: 'Ehtesham', role: 'owner' };

const show = async (list: Variation[], waiting: string[] = []) => {
  const listed = jest.spyOn(variationApi, 'list').mockResolvedValue(list);
  jest.spyOn(approvalApi, 'pending').mockResolvedValue(waiting.map((id) => ({ id })) as never);
  jest.spyOn(requisitionApi, 'approvers').mockResolvedValue([{ id: 'md', name: 'Ehtesham', role: 'owner', label: 'Ehtesham · Owner / MD' }]);
  const props = { onChanged: jest.fn(), onReview: jest.fn(), onOpenRequest: jest.fn() };
  await render(<BoqVariationPanel projectId="p1" {...props} />);
  await screen.findByTestId('boq-variations');
  await fireEvent.press(screen.getByTestId('boq-variations-toggle'));
  return { ...props, listed };
};

test('a draft variation shows Send for Approval after the last row and names nobody', async () => {
  const { listed } = await show([variation({ id: 'v0', number: 'VAR-0000', status: 'approved', requestedBy: { id: 'pm', name: 'Ahmed' } }), variation()]);
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/Draft/);
  expect(screen.queryByTestId('boq-variation-status')).toBeNull();
  const submit = jest.spyOn(variationApi, 'submit').mockResolvedValue(variation({ status: 'pending_approval' }));
  expect(screen.getByTestId('boq-variation-asked')).toBeTruthy();
  listed.mockResolvedValue([variation({ status: 'pending_approval', approver: owner })]);
  await fireEvent.press(screen.getByTestId('boq-variation-send-btn'));
  await waitFor(() => expect(submit).toHaveBeenCalledWith('p1', 'v1'));
  expect(submit).toHaveBeenCalledTimes(1); // only my own draft, not the approved one
  // Submitted: the button is gone, the status is shown in its place.
  await waitFor(() => expect(screen.getByTestId('boq-variation-status')).toHaveTextContent(/Approving/));
  expect(screen.queryByTestId('boq-variation-send-btn')).toBeNull();
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/Approving/);
  expect(screen.queryByText(/Ehtesham/)).toBeNull();
});

test('approved shows Approved; editing during approval warns, saves a revision and shows Updated – Reapproval Required', async () => {
  const pending = variation({ status: 'pending_approval', approver: owner });
  const { listed } = await show([pending]);
  await open('VAR-0001');
  await fireEvent.press(screen.getByTestId('boq-variation-edit-VAR-0001'));
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/makes revision 2 and sends it for approval again/);
  const revised = variation({ status: 'pending_approval', approver: owner, extraQty: 3, revision: 2, reapprovalRequired: true, history: [...pending.history, { action: 'revised', by: { id: 'eng', name: 'Salman' }, at: '2026-12-02T10:00:00Z', from: 'pending_approval', to: 'pending_approval', note: 'extraQty 2 to 3', revision: 2 }] });
  const revise = jest.spyOn(variationApi, 'revise').mockResolvedValue(revised);
  listed.mockResolvedValue([revised]);
  await fireEvent.changeText(screen.getByTestId('boq-variation-qty-VAR-0001'), '13');
  await fireEvent.press(screen.getByTestId('boq-variation-save-VAR-0001'));
  await waitFor(() => expect(revise).toHaveBeenCalledWith('p1', 'v1', { revisedQty: 13, reason: 'Two more rooms', engineerRemarks: '' }));
  await waitFor(() => expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/VAR-0001 · Rev 2.*Updated – Reapproval Required/));
  expect(screen.getByTestId('boq-variation-status')).toHaveTextContent(/Updated – Reapproval Required/);
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/Rev 2, revised by Salman: extraQty 2 to 3/);
});

test('all approved: Approved replaces the button; someone else\'s variation cannot be edited; the decision carries the revision', async () => {
  await show([variation({ status: 'approved', revision: 2, requestedBy: { id: 'pm', name: 'Ahmed' }, approvedBy: owner })]);
  expect(screen.getByTestId('boq-variation-status')).toHaveTextContent(/Approved/);
  expect(screen.queryByTestId('boq-variation-send-btn')).toBeNull();
  expect(screen.queryByTestId('boq-variation-edit-VAR-0001')).toBeNull();
  const api = jest.spyOn(client, 'api').mockResolvedValue({} as never);
  await approvalApi.act('r2', 'approve', undefined, undefined, 2);
  expect(api).toHaveBeenCalledWith('/approvals/r2/action', { method: 'POST', body: { action: 'approve', comment: undefined, approvedLines: undefined, revision: 2 } });
});

const open = (n: string) => fireEvent.press(screen.getByTestId(`boq-variation-open-${n}`));

test('the requester cancels a waiting change with a reason and sends a sent-back one again', async () => {
  await show([variation({ status: 'pending_approval' }), variation({ id: 'v2', number: 'VAR-0002', status: 'sent_back', decisionNote: 'Attach the client mail' })]);
  const cancel = jest.spyOn(variationApi, 'cancel').mockResolvedValue(variation({ status: 'cancelled' }));
  await open('VAR-0001');
  await fireEvent.press(screen.getByTestId('variation-cancel-VAR-0001'));
  await fireEvent.changeText(screen.getByTestId('variation-cancel-reason-VAR-0001'), 'Client dropped it');
  await fireEvent.press(screen.getByTestId('variation-cancel-save-VAR-0001'));
  await waitFor(() => expect(cancel).toHaveBeenCalledWith('p1', 'v1', 'Client dropped it'));
  const again = jest.spyOn(variationApi, 'resubmit').mockResolvedValue(variation({ id: 'v2' }));
  await open('VAR-0002');
  expect(screen.getByTestId('variation-note-VAR-0002')).toHaveTextContent(/Attach the client mail/);
  await fireEvent.press(screen.getByTestId('variation-resubmit-VAR-0002'));
  await fireEvent.changeText(screen.getByTestId('variation-resubmit-qty-VAR-0002'), '14');
  await fireEvent.press(screen.getByTestId('variation-resubmit-save-VAR-0002'));
  await waitFor(() => expect(again).toHaveBeenCalledWith('p1', 'v2', { revisedQty: 14, reason: 'Two more rooms' }));
});

test('only a person whose approval is waited for can approve or send back, with a reason', async () => {
  const theirs = variation({ status: 'pending_approval', requestedBy: { id: 'other', name: 'Sunil' }, approvalRequestId: 'a1', revision: 2 });
  await show([theirs], ['a1']);
  const act = jest.spyOn(approvalApi, 'act').mockResolvedValue({} as never);
  await open('VAR-0001');
  await fireEvent.press(screen.getByTestId('variation-back-VAR-0001'));
  await fireEvent.changeText(screen.getByTestId('variation-back-reason-VAR-0001'), 'Send the drawing');
  await fireEvent.press(screen.getByTestId('variation-back-save-VAR-0001'));
  await waitFor(() => expect(act).toHaveBeenCalledWith('a1', 'send_back', 'Send the drawing', undefined, 2));
  await fireEvent.press(screen.getByTestId('variation-approve-VAR-0001'));
  await waitFor(() => expect(act).toHaveBeenLastCalledWith('a1', 'approve', undefined, undefined, 2));
  await screen.unmount();
  await show([theirs]);
  await open('VAR-0001');
  expect(screen.queryByTestId('variation-approve-VAR-0001')).toBeNull();
});

test('an approved change becomes a material request; a cancelled one stays listed without actions', async () => {
  const { onOpenRequest } = await show([variation({ status: 'approved' }), variation({ id: 'v2', number: 'VAR-0002', status: 'cancelled' })]);
  expect(screen.getByTestId('boq-variation-status')).toHaveTextContent(/Approved/);
  const make = jest.spyOn(projectFinanceApi, 'generateRequirement').mockResolvedValue({ id: 'r9' } as never);
  await open('VAR-0001');
  expect(screen.getByTestId('variation-attach-VAR-0001')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('variation-create-mr-VAR-0001'));
  await waitFor(() => expect(make).toHaveBeenCalledWith('p1', { variationId: 'v1' }));
  await waitFor(() => expect(onOpenRequest).toHaveBeenCalledWith('r9'));
  await open('VAR-0002');
  expect(screen.queryByTestId('variation-cancel-VAR-0002')).toBeNull();
  expect(screen.queryByTestId('variation-attach-VAR-0002')).toBeNull();
});

test('the list starts folded; lines sent together are one row, opening it shows them with the history', async () => {
  await show([variation({ status: 'approved' }), variation({ id: 'v2', serialNo: '3', description: 'Ducting', status: 'approved' })]);
  expect(screen.getByTestId('boq-variations-toggle')).toHaveTextContent(/Variations \(1\)/);
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/2 lines/);
  expect(screen.queryByText(/Ducting/)).toBeNull();
  await open('VAR-0001');
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/Ducting.*requested by Salman/);
  expect(screen.queryByTestId('boq-variation-edit-VAR-0001')).toBeNull();
  await fireEvent.press(screen.getByTestId('boq-variations-toggle'));
  expect(screen.queryByTestId('boq-variation-VAR-0001')).toBeNull();
});
