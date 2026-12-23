import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { VariationsScreen } from '../src/modules/variation/screens/VariationsScreen';
import { variationApi } from '../src/modules/variation/variationApi';
import { projectApi } from '../src/modules/project/api/projectApi';
import { requisitionApi } from '../src/modules/requisition/api/requisitionApi';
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

const show = async (list: Variation[], boqLine: Record<string, unknown> = line) => {
  jest.spyOn(projectApi, 'get').mockResolvedValue({ id: 'p1', code: 'P-001', name: 'ABC Mall', status: 'active' } as unknown as Project);
  jest.spyOn(projectApi, 'boqView').mockResolvedValue({ projectId: 'p1', lines: [boqLine], totals: {} } as unknown as BoqView);
  jest.spyOn(variationApi, 'list').mockResolvedValue(list);
  jest.spyOn(requisitionApi, 'approvers').mockResolvedValue([{ id: 'md', name: 'Owner', role: 'owner', label: 'MD' }]);
  const navigation = { navigate: jest.fn() };
  await render(<NavigationContainer><VariationsScreen navigation={navigation as never} route={{ key: 'k', name: 'ProjectVariations', params: { id: 'p1' } } as never} /></NavigationContainer>);
  await screen.findByTestId('variations-screen');
  return navigation;
};

test('BOQ variations: four separate quantities; an engineer asks for one more machine, which waits for approval', async () => {
  await show([]);
  expect(screen.getByTestId('vq-2')).toHaveTextContent(/Original 10 · approved 10 · variation 0 · execution 9 Nos/);
  expect(screen.getByTestId('vq-2')).not.toHaveTextContent(/amount/);
  const create = jest.spyOn(variationApi, 'create').mockResolvedValue(variation());
  await fireEvent.press(screen.getByTestId('vq-request-2'));
  await fireEvent.changeText(screen.getByTestId('variation-qty'), '1');
  await fireEvent.changeText(screen.getByTestId('variation-reason'), 'Server room needs one more unit');
  await fireEvent.press(screen.getByTestId('variation-save'));
  await waitFor(() => expect(create).toHaveBeenCalledWith('p1', { workOrderItemId: 'w2', extraQty: 1, reason: 'Server room needs one more unit' }));
  expect(await screen.findByTestId('variation-message')).toHaveTextContent(/VAR-0001 saved as a draft/);
});

test('BOQ variations: commercial users see the amount; the requester cancels a waiting variation and resubmits one sent back', async () => {
  await show([variation(), variation({ id: 'v2', number: 'VAR-0002', status: 'sent_back', decisionNote: 'Attach the client mail' })], { ...line, variationQty: 1, allowedQty: 11, executedAmount: 468000 });
  expect(screen.getByTestId('vq-2')).toHaveTextContent(/variation 1 .*limit 11 · amount ₹4,68,000/);
  expect(screen.getByTestId('variation-VAR-0002')).toHaveTextContent(/Sent back.*"Attach the client mail"/);
  const cancel = jest.spyOn(variationApi, 'cancel').mockResolvedValue(variation({ status: 'cancelled' }));
  await fireEvent.press(screen.getByTestId('variation-cancel-VAR-0001'));
  await fireEvent.changeText(screen.getByTestId('variation-cancel-reason-VAR-0001'), 'Client dropped it');
  await fireEvent.press(screen.getByTestId('variation-cancel-save-VAR-0001'));
  await waitFor(() => expect(cancel).toHaveBeenCalledWith('p1', 'v1', 'Client dropped it'));
  const again = jest.spyOn(variationApi, 'resubmit').mockResolvedValue(variation({ id: 'v2', number: 'VAR-0002' }));
  await fireEvent.press(screen.getByTestId('variation-approver'));
  await fireEvent.press(screen.getByTestId('variation-approver-md'));
  await fireEvent.press(await screen.findByTestId('variation-resubmit-VAR-0002'));
  await fireEvent.changeText(screen.getByTestId('variation-resubmit-qty-VAR-0002'), '2');
  await fireEvent.press(screen.getByTestId('variation-resubmit-save-VAR-0002'));
  await waitFor(() => expect(again).toHaveBeenCalledWith('p1', 'v2', { extraQty: 2, reason: 'Server room needs one more unit', approverId: 'md' }));
});
