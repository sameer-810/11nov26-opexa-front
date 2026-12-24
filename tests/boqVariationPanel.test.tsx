import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BoqVariationPanel } from '../src/modules/project/components/BoqVariationPanel';
import { variationApi } from '../src/modules/variation/variationApi';
import { requisitionApi } from '../src/modules/requisition/api/requisitionApi';
import { approvalApi } from '../src/modules/approval/api/approvalApi';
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

const show = async (list: Variation[]) => {
  const listed = jest.spyOn(variationApi, 'list').mockResolvedValue(list);
  jest.spyOn(requisitionApi, 'approvers').mockResolvedValue([{ id: 'md', name: 'Ehtesham', role: 'owner', label: 'Ehtesham · Owner / MD' }]);
  const props = { onChanged: jest.fn(), onReview: jest.fn(), onOpenAll: jest.fn() };
  await render(<BoqVariationPanel projectId="p1" {...props} />);
  await screen.findByTestId('boq-variations');
  return { ...props, listed };
};

test('a draft variation shows Send for Approval after the last row and goes to the chosen approver', async () => {
  const { listed } = await show([variation({ id: 'v0', number: 'VAR-0000', status: 'approved', requestedBy: { id: 'pm', name: 'Ahmed' } }), variation()]);
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/Draft/);
  expect(screen.queryByTestId('boq-variation-status')).toBeNull();
  const submit = jest.spyOn(variationApi, 'submit').mockResolvedValue(variation({ status: 'pending_approval' }));
  expect(screen.getByTestId('boq-variation-send-btn')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('boq-variation-approver'));
  await fireEvent.press(screen.getByTestId('boq-variation-approver-md'));
  listed.mockResolvedValue([variation({ status: 'pending_approval', approver: owner })]);
  await fireEvent.press(screen.getByTestId('boq-variation-send-btn'));
  await waitFor(() => expect(submit).toHaveBeenCalledWith('p1', 'v1', 'md'));
  expect(submit).toHaveBeenCalledTimes(1); // only my own draft, not the approved one
  // Submitted: the button is gone, the status and the approver are shown in its place.
  await waitFor(() => expect(screen.getByTestId('boq-variation-status')).toHaveTextContent(/Approving/));
  expect(screen.queryByTestId('boq-variation-send-btn')).toBeNull();
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/Approving.*Approver: Ehtesham/);
});

test('approved shows Approved; editing during approval warns, saves a revision and shows Updated – Reapproval Required', async () => {
  const pending = variation({ status: 'pending_approval', approver: owner });
  const { listed } = await show([pending]);
  await fireEvent.press(screen.getByTestId('boq-variation-edit-VAR-0001'));
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/makes revision 2 and sends it to Ehtesham for approval again/);
  const revised = variation({ status: 'pending_approval', approver: owner, extraQty: 3, revision: 2, reapprovalRequired: true, history: [...pending.history, { action: 'revised', by: { id: 'eng', name: 'Salman' }, at: '2026-12-02T10:00:00Z', from: 'pending_approval', to: 'pending_approval', note: 'extraQty 2 to 3', revision: 2 }] });
  const revise = jest.spyOn(variationApi, 'revise').mockResolvedValue(revised);
  listed.mockResolvedValue([revised]);
  await fireEvent.changeText(screen.getByTestId('boq-variation-qty-VAR-0001'), '3');
  await fireEvent.press(screen.getByTestId('boq-variation-save-VAR-0001'));
  await waitFor(() => expect(revise).toHaveBeenCalledWith('p1', 'v1', { extraQty: 3, reason: 'Two more rooms', engineerRemarks: '' }));
  await waitFor(() => expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/VAR-0001 · Rev 2.*Updated – Reapproval Required/));
  expect(screen.getByTestId('boq-variation-status')).toHaveTextContent(/Updated – Reapproval Required/);
  await fireEvent.press(screen.getByTestId('boq-variation-history-VAR-0001'));
  expect(screen.getByTestId('boq-variation-VAR-0001')).toHaveTextContent(/Rev 2 · revised · Salman · extraQty 2 to 3/);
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
