import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { NotificationsScreen } from '../src/modules/notification/screens/NotificationsScreen';
import { EmailPreference, SoundPreference } from '../src/modules/notification/components/EmailPreference';
import { notificationApi } from '../src/modules/notification/api/notificationApi';
import { RemindersScreen } from '../src/modules/reminder/RemindersScreen';
import { reminderApi } from '../src/modules/reminder/reminderApi';
import * as client from '../src/shared/api/apiClient';
import { Skeleton } from '../src/shared/ui/Skeleton';

const mockSave = jest.fn();
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'owner', permissions: [], email: 'a@b.test', emailNotifications: true, notificationSound: true }, setCurrentUser: mockSave }) }));
jest.mock('../src/modules/project/useProjectName', () => ({ useProjectNames: () => ({}) }));

const down = () => new client.ApiError('The server could not be reached.', 0, 'NETWORK');
const props = { navigation: { navigate: jest.fn() }, route: { params: undefined } } as any;
const show = (el: React.JSX.Element) => render(<NavigationContainer>{el}</NavigationContainer>);
const hold = () => { let no!: (e: Error) => void; let ok!: (v: unknown) => void; const p = new Promise((a, b) => { ok = a; no = b; }); return { p, ok, no }; };
afterEach(() => { jest.restoreAllMocks(); mockSave.mockClear(); });

test('a skeleton says nothing for a fast answer, then says Loading once', async () => {
  jest.useFakeTimers();
  await render(<Skeleton />);
  expect(screen.queryByText('Loading')).toBeNull();
  await act(async () => { await jest.advanceTimersByTimeAsync(250); });
  expect(screen.getAllByText('Loading')).toHaveLength(1);
  jest.useRealTimers();
});

const reminder = (id: string, title: string) => ({ id, title, note: '', module: 'general', recordId: null, recordLabel: '', projectId: null, link: null, dueAt: '2030-01-01T10:00:00Z', status: 'pending', state: 'upcoming', overdue: false, completedAt: null, notifiedAt: null, createdBy: 'u1', createdByName: 'A', createdAt: '', updatedAt: '', canManage: true, history: [] }) as any;

test('a reminder ticked off leaves the list at once, and comes back with a message when the server fails', async () => {
  const wait = hold();
  jest.spyOn(reminderApi, 'list').mockResolvedValue({ items: [reminder('a', 'Call client'), reminder('b', 'Check pipe')], due: 0 });
  const send = jest.spyOn(reminderApi, 'complete').mockReturnValue(wait.p as never);
  await show(<RemindersScreen {...props} />);
  await fireEvent.press(await screen.findByTestId('rem-done-a'));
  expect(send).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Call client')).toBeNull();
  expect(screen.getByText('Check pipe')).toBeTruthy();
  await act(async () => { wait.no(down()); });
  expect(await screen.findByText('Call client')).toBeTruthy();
  expect(screen.getByTestId('rem-problem')).toHaveTextContent(/Call client is still to do/);
});

test('Mark All As Read shows at once and is put back when the server fails', async () => {
  const wait = hold();
  jest.spyOn(notificationApi, 'list').mockResolvedValue({ items: [{ id: 'n1', type: 'x', title: 'Pipe came', body: '', link: null, read: false, createdAt: '2026-12-01T00:00:00Z' }], unread: 1 });
  jest.spyOn(notificationApi, 'readAll').mockReturnValue(wait.p as never);
  await show(<NotificationsScreen {...props} />);
  await fireEvent.press(await screen.findByTestId('read-all'));
  expect(screen.queryByTestId('read-all')).toBeNull();
  await act(async () => { wait.no(down()); });
  expect(await screen.findByTestId('read-all')).toBeTruthy();
  expect(screen.getByTestId('messages-problem')).toBeTruthy();
});

test('a switch moves at once and goes back with a message when it is not saved', async () => {
  const wait = hold();
  const send = jest.spyOn(client, 'api').mockReturnValue(wait.p as never);
  await render(<><EmailPreference /><SoundPreference /></>);
  await fireEvent(screen.getByTestId('sound-pref'), 'valueChange', false);
  expect(screen.getByTestId('sound-pref').props.value).toBe(false);
  expect(screen.getByTestId('email-pref').props.value).toBe(true);
  await fireEvent(screen.getByTestId('sound-pref'), 'valueChange', true); // still being saved: not sent again
  expect(send).toHaveBeenCalledTimes(1);
  await act(async () => { wait.no(down()); });
  await waitFor(() => expect(screen.getByTestId('sound-pref').props.value).toBe(true));
  expect(screen.getByText(/Not saved, so it is back as it was/)).toBeTruthy();
  expect(mockSave).not.toHaveBeenCalled();
});
