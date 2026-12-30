import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { RemindersScreen } from '../src/modules/reminder/RemindersScreen';
import { SetReminder } from '../src/modules/reminder/SetReminder';
import { reminderApi, toInstant, type Reminder } from '../src/modules/reminder/reminderApi';

jest.mock('../src/shared/ui/AppScreen', () => ({ AppScreen: ({ children }: { children: unknown }) => children }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (run: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(run, [run]) }));
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'engineer', permissions: [] } }) }));

const reminder = (over: Partial<Reminder>): Reminder => ({
  id: 'r1', title: 'Send BOQ to client', note: '', module: 'boq', recordId: 'b1', recordLabel: 'BOQ-001 Tender', projectId: 'aaaaaaaaaaaaaaaaaaaaaaaa', link: '/app/projects/aaaaaaaaaaaaaaaaaaaaaaaa',
  dueAt: '2020-01-01T10:00:00.000Z', status: 'pending', state: 'due', overdue: true, completedAt: null, notifiedAt: null, createdBy: 'u1', createdByName: 'Salman',
  createdAt: '2019-12-31T10:00:00.000Z', updatedAt: '2019-12-31T10:00:00.000Z', canManage: true, history: [{ at: '2019-12-31T10:00:00.000Z', byName: 'Salman', action: 'created', detail: '' }], ...over,
});
afterEach(() => jest.restoreAllMocks());

test('date and time typed by the person become one instant; nonsense is refused', () => {
  expect(toInstant('2030-02-28', '16:30')).toBe(new Date(2030, 1, 28, 16, 30).toISOString());
  for (const [d, t] of [['2030-02-30', '10:00'], ['2030-13-01', '10:00'], ['2030-01-01', '25:00'], ['01-01-2030', '10:00'], ['2030-01-01', '']]) expect(toInstant(d, t)).toBeNull();
});

test('Reminders page: overdue is marked, filters reach the server, a row opens its page, tick off', async () => {
  const mine = reminder({});
  const theirs = reminder({ id: 'r2', title: 'Call supplier', module: 'general', recordId: null, recordLabel: '', link: null, state: 'upcoming', overdue: false, canManage: false, createdByName: 'Asif' });
  const list = jest.spyOn(reminderApi, 'list').mockResolvedValue({ items: [mine, theirs], due: 1 });
  const complete = jest.spyOn(reminderApi, 'complete').mockResolvedValue({ ...mine, status: 'completed', state: 'completed', overdue: false });
  const navigation = { navigate: jest.fn(), push: jest.fn() };
  await render(<RemindersScreen {...({ navigation, route: { name: 'Reminders', params: undefined } } as unknown as Parameters<typeof RemindersScreen>[0])} />);

  expect(await screen.findByTestId('rem-status-r1')).toHaveTextContent(/Late/);
  expect(screen.getByTestId('rem-r1')).toHaveTextContent(/Send BOQ to client.*BOQ.*Salman/);
  // Someone else's reminder is visible and can be ticked off, but not changed or deleted.
  expect(screen.getByTestId('rem-status-r2')).not.toHaveTextContent(/Late/);
  expect(screen.getByTestId('rem-done-r2')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('rem-r2')); // a row opens the reminder's own page
  expect(navigation.push).toHaveBeenCalledWith('Reminders', { open: 'r2' });

  await fireEvent.press(screen.getByTestId('rem-state-completed'));
  await fireEvent.changeText(screen.getByTestId('rem-search'), 'client');
  await waitFor(() => expect(list).toHaveBeenLastCalledWith({ state: 'completed', module: undefined, q: 'client' }));

  await fireEvent.press(await screen.findByTestId('rem-done-r1'));
  await waitFor(() => expect(complete).toHaveBeenCalledWith('r1'));
});

test('One reminder on its own page: someone else can only tick it off; the maker opens the record, and delete asks first', async () => {
  const mine = reminder({});
  const theirs = reminder({ id: 'r2', title: 'Call supplier', module: 'general', recordId: null, recordLabel: '', link: null, canManage: false, createdByName: 'Asif' });
  jest.spyOn(reminderApi, 'get').mockImplementation(async (id) => (id === 'r1' ? mine : theirs));
  const remove = jest.spyOn(reminderApi, 'remove').mockResolvedValue({ deleted: true });
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true };
  const page = (open: string) => <RemindersScreen {...({ navigation, route: { name: 'Reminders', params: { open } } } as unknown as Parameters<typeof RemindersScreen>[0])} />;
  await render(page('r2'));
  expect(await screen.findByTestId('rem-window')).toHaveTextContent(/Asif/);
  for (const id of ['rem-edit-r2', 'rem-delete-r2', 'rem-open-r2']) expect(screen.queryByTestId(id)).toBeNull();
  expect(screen.queryByTestId('rem-history-r2')).toBeTruthy();

  await screen.rerender(page('r1'));
  expect(await screen.findByTestId('rem-open-r1')).toBeTruthy();
  expect(screen.getByTestId('rem-window')).toHaveTextContent(/BOQ, BOQ-001 Tender/);
  await fireEvent.press(screen.getByTestId('rem-open-r1'));
  expect(navigation.navigate).toHaveBeenCalledWith('ProjectDetail', { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
  await fireEvent.press(screen.getByTestId('rem-delete-r1'));
  expect(remove).not.toHaveBeenCalled();
  await fireEvent.press(await screen.findByTestId('rem-delete-yes-r1'));
  await waitFor(() => expect(remove).toHaveBeenCalledWith('r1'));
  await waitFor(() => expect(navigation.goBack).toHaveBeenCalled());
});

test('Set reminder on a record: checks the time, saves against that record, then lists it', async () => {
  const saved = reminder({ module: 'requisition', recordId: 'q1', recordLabel: 'MR-0007', state: 'upcoming', overdue: false, title: 'Chase delivery' });
  const list = jest.spyOn(reminderApi, 'list').mockResolvedValueOnce({ items: [], due: 0 }).mockResolvedValue({ items: [saved], due: 0 });
  const create = jest.spyOn(reminderApi, 'create').mockResolvedValue(saved);
  await render(<SetReminder module="requisition" recordId="q1" recordLabel="MR-0007" testID="req-reminder" />);
  await waitFor(() => expect(list).toHaveBeenCalledWith({ module: 'requisition', recordId: 'q1' }));

  await fireEvent.press(screen.getByTestId('req-reminder-open'));
  expect(screen.getByTestId('req-reminder-form')).toHaveTextContent(/Remind Me, MR-0007/);
  await fireEvent.changeText(screen.getByTestId('req-reminder-form-title'), 'Chase delivery');
  await fireEvent.press(screen.getByTestId('req-reminder-form-save'));
  expect(screen.getByTestId('req-reminder-form-problem')).toHaveTextContent(/Choose the date and the time/);
  await fireEvent.changeText(screen.getByTestId('req-reminder-form-date'), '2020-01-01');
  await fireEvent.changeText(screen.getByTestId('req-reminder-form-time'), '09:00');
  await fireEvent.press(screen.getByTestId('req-reminder-form-save'));
  expect(screen.getByTestId('req-reminder-form-problem')).toHaveTextContent(/in the future/);
  expect(create).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByTestId('req-reminder-form-date'), '2099-01-01');
  await fireEvent.press(screen.getByTestId('req-reminder-form-save'));
  await waitFor(() => expect(create).toHaveBeenCalledWith({ title: 'Chase delivery', note: '', dueAt: new Date(2099, 0, 1, 9, 0).toISOString(), module: 'requisition', recordId: 'q1' }));
  expect(await screen.findByTestId('req-reminder-item-r1')).toHaveTextContent(/Chase delivery/);
});
