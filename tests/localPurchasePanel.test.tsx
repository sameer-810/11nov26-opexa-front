import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { LocalPurchasesTable } from '../src/modules/localPurchase/components/LocalPurchasesTable';
import { LpPanel } from '../src/modules/localPurchase/components/LpPanel';
import { localPurchaseApi } from '../src/modules/localPurchase/localPurchaseApi';
import type { LocalPurchase } from '../src/modules/localPurchase/types';

const mockAct = jest.fn().mockResolvedValue({});
jest.mock('../src/modules/approval/api/approvalApi', () => ({ approvalApi: { act: (...a: unknown[]) => mockAct(...a), pending: jest.fn() } }));

const lp = {
  id: 'l1', number: 'LP-0001', description: 'Brazing rod', qty: 2, unit: 'Kg', rate: 920, amount: 1840, billNo: 'SH-4471', purchaseDate: '2026-12-27', reason: 'Joints could not wait',
  billable: true, paymentMethod: 'cash', paymentStatus: 'paid', status: 'pending_approval', attachments: [], qtyReceived: null,
} as unknown as LocalPurchase;
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useNavigation: () => ({ navigate: mockNavigate }), useFocusEffect: (run: () => void) => jest.requireActual('react').useEffect(run, [run]) }));
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: null }) }));
beforeEach(() => mockAct.mockClear());

test('the person who may decide approves from the panel', async () => {
  const done = jest.fn();
  await render(<LpPanel lp={lp} approvalId="a1" onDone={done} />);
  await fireEvent.press(screen.getByTestId('lp-approve'));
  await waitFor(() => expect(done).toHaveBeenCalled());
  expect(mockAct).toHaveBeenCalledWith('a1', 'approve', undefined);
});

test('sending back needs a reason', async () => {
  await render(<LpPanel lp={lp} approvalId="a1" onDone={jest.fn()} />);
  await fireEvent.press(screen.getByTestId('lp-send-back'));
  await fireEvent.press(screen.getByTestId('lp-decide'));
  expect(mockAct).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('lp-comment'), 'Add the bill photo');
  await fireEvent.press(screen.getByTestId('lp-decide'));
  await waitFor(() => expect(mockAct).toHaveBeenCalledWith('a1', 'send_back', 'Add the bill photo'));
});

test('anyone else only sees the purchase', async () => {
  await render(<LpPanel lp={lp} onDone={jest.fn()} />);
  expect(screen.getByTestId('lpd-bill')).toHaveTextContent(/SH-4471/);
  for (const id of ['lp-approve', 'lp-send-back', 'lp-reject']) expect(screen.queryByTestId(id)).toBeNull();
});

test('the list is a full sheet; a row opens the purchase on its own page', async () => {
  jest.spyOn(localPurchaseApi, 'listAll').mockResolvedValue([lp]);
  await render(<LocalPurchasesTable mayCreate={false} />);
  await fireEvent.press(await screen.findByTestId('lp-LP-0001'));
  expect(mockNavigate).toHaveBeenCalledWith('LocalPurchaseDetail', { id: 'l1' });
  expect(screen.queryByTestId('lp-panel')).toBeNull();
});
