import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { TallyScreen } from '../src/modules/tally/TallyScreen';
import { api } from '../src/shared/api/apiClient';

const none = { ready: 0, done: 0 };
const mockCounts = { sales: { ready: 4, done: 1 }, purchase: { ready: 0, done: 2 }, receipt: none, expense: { ready: 3, done: 0 }, supplier_payment: none, notes: none, subcontract_payment: none };
const mockFile = { id: 'x1', kind: 'sales', from: '2026-11-01', to: '2026-11-30', vouchers: 31, total: 5000, status: 'generated', reexportReason: '', confirmation: null, createdAt: '2026-12-02T10:00:00Z' };
jest.mock('../src/shared/download', () => ({ saveBlob: jest.fn(() => true) }));
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { role: 'owner', permissions: ['invoice.edit'] } }) }));
jest.mock('../src/shared/api/apiClient', () => ({ ...jest.requireActual('../src/shared/api/apiClient'),
  apiBlob: jest.fn(async () => ({})),
  api: jest.fn(async (path: string, init?: { method?: string }) => (path.startsWith('/tally/preview') ? mockCounts : path === '/tally/exports' ? (init?.method ? { id: 'n1' } : [mockFile]) : [])) }));
const Stack = createNativeStackNavigator();
const posts = () => jest.mocked(api).mock.calls.filter(([, init]) => init?.method === 'POST').map(([path, init]) => [path, init?.body]);

beforeEach(async () => {
  jest.mocked(api).mockClear();
  await render(<NavigationContainer><Stack.Navigator><Stack.Screen name="Tally" component={TallyScreen as never} /></Stack.Navigator></NavigationContainer>);
});

test('shows how many records are ready and makes a file only for the kinds that have some', async () => {
  expect(await screen.findByTestId('tally-ready')).toHaveTextContent(/Client bills1 already in a file4.*Records ready4/);
  await fireEvent.press(screen.getByTestId('tally-kind-expense'));
  expect(screen.getByTestId('tally-ready')).toHaveTextContent(/Expenses3.*Records ready7/);
  await fireEvent.press(screen.getByTestId('tally-create'));
  await waitFor(() => expect(posts()).toHaveLength(2));
  expect(posts().map(([, body]) => (body as { kind: string }).kind)).toEqual(['sales', 'expense']);
});

test('making a file again needs a reason; the accountant writes how many records Tally took', async () => {
  await screen.findByTestId('tally-ready');
  await fireEvent.press(screen.getByTestId('tally-again'));
  await fireEvent.press(await screen.findByTestId('tally-again-save'));
  expect(await screen.findByTestId('tally-problem')).toHaveTextContent('Write why it is made again');
  expect(posts()).toHaveLength(0);
  await fireEvent.changeText(screen.getByTestId('tally-reason'), 'File was lost');
  await fireEvent.press(screen.getByTestId('tally-again-save'));
  await waitFor(() => expect(posts()[0]?.[1]).toMatchObject({ kind: 'sales', reexport: true, reason: 'File was lost' }));

  await fireEvent.press(screen.getByTestId('tally-open-x1'));
  await fireEvent.changeText(await screen.findByTestId('tally-imported'), '30');
  await fireEvent.press(screen.getByTestId('tally-confirm'));
  await waitFor(() => expect(posts()).toContainEqual(['/tally/exports/x1/confirm', { importedCount: 30 }]));
});
