import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApprovalReminder, nextAt } from '../src/modules/approval/components/ApprovalReminder';
import { reminderApi, repeatText, type Reminder } from '../src/modules/reminder/reminderApi';
import { routeForLink } from '../src/navigation/routeForLink';
import type { User } from '../src/modules/auth/types';

jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'owner', permissions: [] } }) }));
const saved = { id: 'r1', status: 'pending', repeat: 'daily', days: [1, 2], dueAt: '2030-01-07T04:30:00.000Z', recordLabel: 'All Waiting Approvals' } as Reminder;
afterEach(() => jest.restoreAllMocks());

test('the next time is later today, else tomorrow', () => {
  const now = new Date(2030, 0, 5, 9, 0);
  expect(nextAt('10:30', now)).toBe(new Date(2030, 0, 5, 10, 30).toISOString());
  expect(nextAt('08:00', now)).toBe(new Date(2030, 0, 6, 8, 0).toISOString());
  expect(repeatText({ repeat: 'daily', days: [1, 2] })).toBe('every Mon, Tue');
  expect(repeatText({ repeat: 'daily', days: [] })).toBe('every day');
});

test('daily reminder on the Approvals page: days and time, listed after saving, turned off', async () => {
  const list = jest.spyOn(reminderApi, 'list').mockResolvedValueOnce({ items: [], due: 0 }).mockResolvedValueOnce({ items: [saved], due: 0 }).mockResolvedValue({ items: [], due: 0 });
  const create = jest.spyOn(reminderApi, 'create').mockResolvedValue(saved);
  const remove = jest.spyOn(reminderApi, 'remove').mockResolvedValue({ deleted: true });
  await render(<ApprovalReminder />);
  await waitFor(() => expect(list).toHaveBeenCalledWith({ module: 'approval', recordId: undefined }));
  await fireEvent.press(screen.getByTestId('approval-reminder'));
  expect(screen.queryByTestId('approval-reminder-date')).toBeNull(); // a daily one needs only a time
  for (const d of [0, 3, 4, 5, 6]) await fireEvent.press(screen.getByTestId(`approval-reminder-day-${d}`));
  await fireEvent.changeText(screen.getByTestId('approval-reminder-time'), 'soon');
  await fireEvent.press(screen.getByTestId('approval-reminder-save'));
  expect(screen.getByTestId('approval-reminder-problem')).toHaveTextContent(/10:00 AM/);
  await fireEvent.changeText(screen.getByTestId('approval-reminder-time'), '9:15 am');
  await fireEvent.press(screen.getByTestId('approval-reminder-save'));
  await waitFor(() => expect(create).toHaveBeenCalledWith({ title: 'Check your approvals', module: 'approval', dueAt: nextAt('09:15'), repeat: 'daily', days: [1, 2] }));
  await waitFor(() => expect(screen.getByTestId('approval-reminder')).toHaveTextContent('Reminder On'));
  await fireEvent.press(screen.getByTestId('approval-reminder'));
  expect(screen.getByTestId('approval-reminder-r1')).toHaveTextContent(/Every Mon, Tue/);
  await fireEvent.press(screen.getByTestId('approval-reminder-off-r1'));
  await waitFor(() => expect(remove).toHaveBeenCalledWith('r1'));
});

test('one time alarm on one request: a date and a time, for that request', async () => {
  jest.spyOn(reminderApi, 'list').mockResolvedValue({ items: [], due: 0 });
  const create = jest.spyOn(reminderApi, 'create').mockResolvedValue(saved);
  await render(<ApprovalReminder item={{ id: 'a1', transactionNumber: 'MR-0003' }} />);
  await fireEvent.press(screen.getByTestId('approval-reminder'));
  await fireEvent.press(screen.getByTestId('approval-reminder-often-once'));
  await fireEvent.changeText(screen.getByTestId('approval-reminder-date'), '2020-01-01');
  await fireEvent.press(screen.getByTestId('approval-reminder-save'));
  expect(screen.getByTestId('approval-reminder-problem')).toHaveTextContent(/passed/);
  await fireEvent.changeText(screen.getByTestId('approval-reminder-date'), '2035-02-03');
  await fireEvent.changeText(screen.getByTestId('approval-reminder-time'), '4:30 PM');
  await fireEvent.press(screen.getByTestId('approval-reminder-save'));
  await waitFor(() => expect(create).toHaveBeenCalledWith({ title: 'Approve MR-0003', module: 'approval', recordId: 'a1', dueAt: new Date(2035, 1, 3, 16, 30).toISOString(), repeat: 'once' }));
});

test('a message about one request opens that request', () => {
  const user = { role: 'owner', permissions: ['approval.act'] } as unknown as User;
  const id = 'a'.repeat(24);
  expect(routeForLink(`/app/approvals/${id}`, user)).toEqual({ name: 'Approvals', params: { open: id } });
  expect(routeForLink('/app/approvals', user)).toEqual({ name: 'Approvals', params: undefined });
});
