import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { VariationsScreen } from '../src/modules/variation/screens/VariationsScreen';
import { variationApi } from '../src/modules/variation/variationApi';
import { projectApi } from '../src/modules/project/api/projectApi';
import { approvalApi } from '../src/modules/approval/api/approvalApi';
import { projectFinanceApi, type Revision } from '../src/modules/projectFinance/projectFinanceApi';
import type { Variation } from '../src/modules/variation/types';
import type { BoqView, Project } from '../src/modules/project/types';

const me: { id: string; role: string; permissions: string[] } = { id: 'eng', role: 'engineer', permissions: ['requisition.create'] };
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: me }) }));
afterEach(() => jest.restoreAllMocks());

const line = { id: 'w2', serialNo: '2', description: 'Split AC 2 TR', unit: 'Nos', quantity: 10, rate: 52000, originalQty: 10, boqApprovedQty: 10, variationQty: 0, pendingVariationQty: 0, allowedQty: 10, executedQty: 9, approvedQty: 0, billedQty: 0, overBoq: false, overBoqQty: 0 };
const variation = (over: Partial<Variation> = {}): Variation => ({
  id: 'v1', number: 'VAR-0001', projectId: 'p1', workOrderItemId: 'w2', serialNo: '2', description: 'Split AC 2 TR', unit: 'Nos', extraQty: 1, boqQty: 10, approvedBefore: 0,
  reason: 'Server room needs one more unit', status: 'pending_approval', requisition: null, requestedBy: { id: 'eng', name: 'Salman' }, approvedBy: null, approvedAt: null, decisionNote: '', createdAt: '2026-11-30',
  history: [{ action: 'requested', by: { id: 'eng', name: 'Salman' }, at: '2026-11-30T10:00:00Z', from: '', to: 'pending_approval', note: 'Server room needs one more unit' }], ...over,
});

const show = async (list: Variation[], boqLine: Record<string, unknown> = line, { waiting = [] as string[], revisions = [] as Revision[] } = {}) => {
  jest.spyOn(projectApi, 'get').mockResolvedValue({ id: 'p1', code: 'P-001', name: 'ABC Mall', status: 'active', boqLocked: true } as unknown as Project);
  jest.spyOn(projectApi, 'boqView').mockResolvedValue({ projectId: 'p1', lines: [boqLine], totals: {} } as unknown as BoqView);
  jest.spyOn(variationApi, 'list').mockResolvedValue(list);
  jest.spyOn(projectFinanceApi, 'revisions').mockResolvedValue(revisions);
  jest.spyOn(approvalApi, 'pending').mockResolvedValue(waiting.map((id) => ({ id })) as never);
  const navigation = { navigate: jest.fn() };
  // push / goBack stand in for the stack: a row opens the same screen with `open`.
  function Stack() {
    const [params, setParams] = useState<{ id: string; open?: string }>({ id: 'p1' });
    const stack = { ...navigation, push: (_: string, p: typeof params) => setParams(p), canGoBack: () => true, goBack: () => setParams({ id: 'p1' }) };
    return <VariationsScreen navigation={stack as never} route={{ key: 'k', name: 'ProjectVariations', params } as never} />;
  }
  await render(<NavigationContainer><Stack /></NavigationContainer>);
  await screen.findByTestId('variations-screen');
  return navigation;
};

const newChange = async () => {
  await fireEvent.press(screen.getByTestId('variation-new'));
  await fireEvent.press(screen.getByTestId('variation-line'));
  await fireEvent.press(screen.getByTestId('variation-line-w2'));
};

test('BOQ change: the item shows its four separate quantities; an engineer asks for one more machine and keeps it as a draft', async () => {
  await show([]);
  await newChange();
  const facts = screen.getByTestId('vq-2');
  for (const text of [/In BOQ At First10 Nos/, /Approved10 Nos/, /Approved Changes0 Nos/, /Work Done9 Nos/]) expect(facts).toHaveTextContent(text);
  expect(facts).not.toHaveTextContent(/Amount/);
  const create = jest.spyOn(variationApi, 'create').mockResolvedValue(variation({ status: 'draft' }));
  await fireEvent.changeText(screen.getByTestId('variation-qty'), '1');
  await fireEvent.changeText(screen.getByTestId('variation-reason'), 'Server room needs one more unit');
  await fireEvent.press(screen.getByTestId('variation-save'));
  await waitFor(() => expect(create).toHaveBeenCalledWith('p1', { workOrderItemId: 'w2', revisedQty: 1, reason: 'Server room needs one more unit' }));
  expect(await screen.findByTestId('variation-message')).toHaveTextContent(/saved as a draft/);
});

test('BOQ change: the new total is typed, and less than now warns what comes off', async () => {
  await show([]);
  await newChange();
  await fireEvent.changeText(screen.getByTestId('variation-qty'), '9');
  expect(screen.getByTestId('variation-total-note')).toHaveTextContent(/Now 10 Nos, so 1 Nos less/);
  await fireEvent.changeText(screen.getByTestId('variation-reason'), 'Client removed one cabin');
  const create = jest.spyOn(variationApi, 'create').mockResolvedValue(variation({ extraQty: -1 }));
  await fireEvent.press(screen.getByTestId('variation-send'));
  await waitFor(() => expect(create).toHaveBeenCalledWith('p1', { workOrderItemId: 'w2', revisedQty: 9, reason: 'Client removed one cabin', draft: false }));
});

test('BOQ changes: amounts for commercial users; the requester cancels a waiting change and sends one again', async () => {
  await show([variation({ amount: 52000 }), variation({ id: 'v2', number: 'VAR-0002', status: 'sent_back', decisionNote: 'Attach the client mail' }), variation({ id: 'v3', number: 'VAR-0003', status: 'approved', extraQty: -1, revisedQty: 9, amount: -52000 })], { ...line, variationQty: 1, allowedQty: 11, executedAmount: 468000 });
  expect(screen.getByTestId('variation-VAR-0001')).toHaveTextContent(/01, Split AC 2 TR.*10 Nos11 Nos₹52,000.*Waiting/);
  expect(screen.getByTestId('variation-VAR-0003')).toHaveTextContent(/10 Nos9 Nos/); // less work
  expect(screen.getByTestId('variation-list-total-amount')).toHaveTextContent('-₹52,000.00'); // only the approved ones
  const cancel = jest.spyOn(variationApi, 'cancel').mockResolvedValue(variation({ status: 'cancelled' }));
  await fireEvent.press(screen.getByTestId('variation-VAR-0001')); // the row opens the change's own page
  expect(screen.queryByTestId('variation-list')).toBeNull();
  await fireEvent.press(screen.getByTestId('variation-cancel-VAR-0001'));
  await fireEvent.changeText(screen.getByTestId('variation-cancel-reason-VAR-0001'), 'Client dropped it');
  await fireEvent.press(screen.getByTestId('variation-cancel-save-VAR-0001'));
  await waitFor(() => expect(cancel).toHaveBeenCalledWith('p1', 'v1', 'Client dropped it'));
  const again = jest.spyOn(variationApi, 'resubmit').mockResolvedValue(variation({ id: 'v2', number: 'VAR-0002' }));
  await fireEvent.press(await screen.findByTestId('back'));
  expect(screen.getByTestId('variation-asked')).toBeTruthy(); // nobody is picked by name
  await fireEvent.press(screen.getByTestId('variation-VAR-0002'));
  expect(screen.getByTestId('variation-note-VAR-0002')).toHaveTextContent(/Attach the client mail/);
  await fireEvent.press(screen.getByTestId('variation-resubmit-VAR-0002'));
  await fireEvent.changeText(screen.getByTestId('variation-resubmit-qty-VAR-0002'), '2');
  await fireEvent.press(screen.getByTestId('variation-resubmit-save-VAR-0002'));
  await waitFor(() => expect(again).toHaveBeenCalledWith('p1', 'v2', { revisedQty: 2, reason: 'Server room needs one more unit' }));
});

test('only a person whose approval is waited for can approve or send back, with a reason', async () => {
  await show([variation({ requestedBy: { id: 'other', name: 'Sunil' }, approvalRequestId: 'a1', revision: 2 })], line, { waiting: ['a1'] });
  const act = jest.spyOn(approvalApi, 'act').mockResolvedValue({} as never);
  await fireEvent.press(screen.getByTestId('variation-VAR-0001'));
  await fireEvent.press(screen.getByTestId('variation-back-VAR-0001'));
  await fireEvent.changeText(screen.getByTestId('variation-back-reason-VAR-0001'), 'Send the drawing');
  await fireEvent.press(screen.getByTestId('variation-back-save-VAR-0001'));
  await waitFor(() => expect(act).toHaveBeenCalledWith('a1', 'send_back', 'Send the drawing', undefined, 2));
  await screen.findByTestId('variation-message');
  await fireEvent.press(screen.getByTestId('variation-approve-VAR-0001'));
  await waitFor(() => expect(act).toHaveBeenLastCalledWith('a1', 'approve', undefined, undefined, 2));
  await screen.unmount();
  await show([variation({ requestedBy: { id: 'other', name: 'Sunil' }, approvalRequestId: 'a1' })]);
  await fireEvent.press(screen.getByTestId('variation-VAR-0001'));
  expect(screen.queryByTestId('variation-approve-VAR-0001')).toBeNull();
});

test('the answer to a change typed in the BOQ sheet: each line with what was asked, the answer and the reason', async () => {
  const revision = { id: 'r1', revisionNo: 5, reason: 'Two rooms added', status: 'rejected', createdAt: '2026-12-24', requestedBy: 'Sunil', decision: { action: 'rejected', by: 'Asha', at: '2026-12-25', comment: 'Client agreed to 10 only' },
    changes: [{ action: 'update', before: { serialNo: '2', description: 'Split AC 2 TR', unit: 'Nos', quantity: 10, rate: 50000 }, after: { quantity: 11 } }] } as Revision;
  await show([], line, { revisions: [revision] });
  await fireEvent.press(screen.getByTestId('boq-change-5'));
  expect(await screen.findByTestId('boq-change-screen')).toHaveTextContent(/BOQ Change 05/);
  expect(screen.getByTestId('boq-change-lines-row-0')).toHaveTextContent(/2 Split AC 2 TR10 Nos11 Nos₹50,000.*RejectedClient agreed to 10 only/);
  expect(screen.getByTestId('boq-change-facts')).toHaveTextContent(/Lines Sent1Approved0Rejected1/);
});
