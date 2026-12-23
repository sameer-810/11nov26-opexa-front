import { fireEvent, render, screen } from '@testing-library/react-native';
import { VariationCard } from '../src/modules/variation/components/VariationCard';
import type { Variation } from '../src/modules/variation/types';

const variation: Variation = {
  id: 'v1', number: 'VAR-0001', projectId: 'p1', workOrderItemId: 'i1', serialNo: '1', description: 'Pipe', unit: 'Nos',
  extraQty: 2, boqQty: 10, approvedBefore: 0, reason: 'Extra work', status: 'pending_approval', requisition: null,
  requestedBy: { id: 'u1', name: 'Engineer' }, approver: { id: 'u2', name: 'Manager', role: 'project_manager' },
  approvedBy: null, approvedAt: null, decisionNote: '', createdAt: '2026-12-03T10:00:00Z',
  history: [{ action: 'sent_back', at: '2026-12-04T10:00:00Z', by: { id: 'u2', name: 'Manager' }, from: 'pending_approval', to: 'sent_back', note: 'Please clarify quantity' }], attachments: [],
};
const callbacks = { onCancel: jest.fn(), onResubmit: jest.fn(), onOpenRequest: jest.fn() };

test('pending variation shows the assigned approver and review action; history retains remarks', async () => {
  const review = jest.fn();
  await render(<VariationCard v={variation} busy={false} mayCancel={false} mayResubmit={false} mayReview onReview={review} {...callbacks} />);
  expect(screen.getByText(/Assigned approver: Manager.*project manager/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('variation-review-VAR-0001'));
  expect(review).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByTestId('variation-history-VAR-0001'));
  expect(screen.getByText(/Please clarify quantity/)).toBeTruthy();
});

test('requester can submit a draft or correct a returned variation when permitted', async () => {
  const submit = jest.fn();
  const view = await render(<VariationCard v={{ ...variation, status: 'draft' }} busy={false} mayCancel={false} mayResubmit={false} maySubmit onSubmit={submit} {...callbacks} />);
  await fireEvent.press(screen.getByTestId('variation-submit-VAR-0001'));
  expect(submit).toHaveBeenCalledTimes(1);
  await view.unmount();
  await render(<VariationCard v={{ ...variation, status: 'sent_back' }} busy={false} mayCancel={false} mayResubmit {...callbacks} />);
  expect(screen.queryByTestId('variation-review-VAR-0001')).toBeNull();
  await fireEvent.press(screen.getByTestId('variation-resubmit-VAR-0001'));
  expect(screen.getByTestId('variation-resubmit-save-VAR-0001')).toBeTruthy();
});
