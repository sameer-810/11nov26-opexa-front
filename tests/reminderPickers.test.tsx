import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ReminderForm } from '../src/modules/reminder/ReminderForm';
import { reminderApi, type Reminder } from '../src/modules/reminder/reminderApi';
import { formatTime12, parseTimeInput } from '../src/modules/reminder/timeInput';
import { todayLocal } from '../src/shared/format';

afterEach(() => jest.restoreAllMocks());

const F = 'rf'; // the form's testID prefix
const now = new Date();
const nextMonth15 = new Date(now.getFullYear(), now.getMonth() + 1, 15);
const nextMonth15Id = todayLocal(nextMonth15);
const savedReminder = { id: 'r1' } as Reminder;

const renderForm = async (onSaved = jest.fn(), onCancel = jest.fn()) => {
  await render(<ReminderForm module="general" onSaved={onSaved} onCancel={onCancel} testID={F} />);
  await fireEvent.changeText(screen.getByTestId(`${F}-title`), 'Chase delivery');
};
const input = (name: 'date' | 'time') => screen.getByTestId(`${F}-${name}`);

describe('12-hour time conversion to the 24-hour server format', () => {
  test.each([
    ['12:00 AM', '00:00'], ['09:30 AM', '09:30'], ['12:15 PM', '12:15'], ['04:30 PM', '16:30'], ['11:45 PM', '23:45'],
    ['12:00 PM', '12:00'], ['12:59 AM', '00:59'], ['1:05 am', '01:05'], ['4pm', '16:00'], ['4.30 p.m.', '16:30'], ['11:59PM', '23:59'],
    ['16:30', '16:30'], ['00:00', '00:00'], ['09:00', '09:00'], // typed the old 24-hour way: still accepted
  ])('%s -> %s', (typed, expected) => expect(parseTimeInput(typed)).toBe(expected));

  test.each(['', '13:00 PM', '0:30 AM', '12:60 PM', '4:5 PM', '25:00', 'noon', '4:30 XM', '24:00'])('"%s" is refused', (typed) => expect(parseTimeInput(typed)).toBeNull());

  test('stored 24-hour times read back as 12-hour text', () => {
    expect(formatTime12('00:00')).toBe('12:00 AM');
    expect(formatTime12('12:00')).toBe('12:00 PM');
    expect(formatTime12('16:30')).toBe('04:30 PM');
    expect(formatTime12('23:45')).toBe('11:45 PM');
    expect(formatTime12('')).toBe('');
    expect(formatTime12('7:99')).toBe('');
  });
});

describe('Set reminder form: date and time pickers', () => {
  test('calendar opens, will not offer past days, fills the date as YYYY-MM-DD, and closes', async () => {
    await renderForm();
    expect(screen.queryByTestId(`${F}-calendar`)).toBeNull();
    await fireEvent.press(screen.getByTestId(`${F}-date-picker`));
    expect(screen.getByTestId(`${F}-calendar`)).toBeTruthy();
    // Yesterday (when it falls in this month) and the previous month are not selectable.
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (yesterday.getMonth() === now.getMonth()) expect(screen.getByTestId(`${F}-calendar-day-${todayLocal(yesterday)}`)).toBeDisabled();
    expect(screen.getByTestId(`${F}-calendar-prev`)).toBeDisabled();
    expect(screen.getByTestId(`${F}-calendar-day-${todayLocal()}`)).toBeEnabled();

    await fireEvent.press(screen.getByTestId(`${F}-calendar-next`));
    await fireEvent.press(screen.getByTestId(`${F}-calendar-day-${nextMonth15Id}`));
    expect(input('date').props.value).toBe(nextMonth15Id);
    expect(screen.queryByTestId(`${F}-calendar`)).toBeNull();
  });

  test('a date typed by hand still works, and the icon toggles the calendar', async () => {
    await renderForm();
    await fireEvent.changeText(input('date'), '2099-03-04');
    expect(input('date').props.value).toBe('2099-03-04');
    await fireEvent.press(screen.getByTestId(`${F}-date-picker`));
    expect(screen.getByTestId(`${F}-calendar-month`)).toHaveTextContent('March 2099'); // opens on the typed date's month
    expect(screen.getByTestId(`${F}-calendar-day-2099-03-04`)).toHaveProp('accessibilityState', expect.objectContaining({ selected: true }));
    await fireEvent.press(screen.getByTestId(`${F}-date-picker`));
    expect(screen.queryByTestId(`${F}-calendar`)).toBeNull();
  });

  test('time picker: hour, minute and AM/PM fill the input as "04:30 PM" straight away', async () => {
    await renderForm();
    await fireEvent.press(screen.getByTestId(`${F}-time-picker`));
    expect(screen.getByTestId(`${F}-clock`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`${F}-clock-hour-4`));
    expect(input('time').props.value).toBe('04:00 AM');
    await fireEvent.press(screen.getByTestId(`${F}-clock-min-30`));
    expect(input('time').props.value).toBe('04:30 AM');
    await fireEvent.press(screen.getByTestId(`${F}-clock-pm`));
    expect(input('time').props.value).toBe('04:30 PM');
    await fireEvent.press(screen.getByTestId(`${F}-clock-done`));
    expect(screen.queryByTestId(`${F}-clock`)).toBeNull();
    expect(input('time').props.value).toBe('04:30 PM');
  });

  test('Cancel on the time picker puts back what was typed before it opened', async () => {
    await renderForm();
    await fireEvent.changeText(input('time'), '9:15 am');
    await fireEvent.press(screen.getByTestId(`${F}-time-picker`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-pm`));
    expect(input('time').props.value).toBe('09:15 PM');
    await fireEvent.press(screen.getByTestId(`${F}-clock-cancel`));
    expect(input('time').props.value).toBe('9:15 am');
    expect(screen.queryByTestId(`${F}-clock`)).toBeNull();
  });

  test('typing a time tidies it to 12-hour on leaving the field, and opening one picker closes the other', async () => {
    await renderForm();
    await fireEvent.changeText(input('time'), '4:30pm');
    await fireEvent(input('time'), 'blur');
    expect(input('time').props.value).toBe('04:30 PM');
    await fireEvent.press(screen.getByTestId(`${F}-date-picker`));
    await fireEvent.press(screen.getByTestId(`${F}-time-picker`));
    expect(screen.getByTestId(`${F}-clock`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`${F}-date-picker`));
    expect(screen.queryByTestId(`${F}-clock`)).toBeNull();
    expect(screen.getByTestId(`${F}-calendar`)).toBeTruthy();
  });

  test('picked date + picked time are saved as the 24-hour instant the server expects', async () => {
    const create = jest.spyOn(reminderApi, 'create').mockResolvedValue(savedReminder);
    const onSaved = jest.fn();
    await renderForm(onSaved);
    await fireEvent.press(screen.getByTestId(`${F}-date-picker`));
    await fireEvent.press(screen.getByTestId(`${F}-calendar-next`));
    await fireEvent.press(screen.getByTestId(`${F}-calendar-day-${nextMonth15Id}`));
    await fireEvent.press(screen.getByTestId(`${F}-time-picker`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-hour-4`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-min-30`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-pm`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-done`));
    await fireEvent.press(screen.getByTestId(`${F}-save`));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ title: 'Chase delivery', note: '', dueAt: new Date(nextMonth15.getFullYear(), nextMonth15.getMonth(), 15, 16, 30).toISOString(), module: 'general' }));
    expect(onSaved).toHaveBeenCalledWith(savedReminder);
  });

  test.each([['12:00 AM', 0, 0], ['12:15 PM', 12, 15], ['11:45 PM', 23, 45], ['12:00 PM', 12, 0]])('typed %s is sent as %i:%i', async (typed, h, m) => {
    const create = jest.spyOn(reminderApi, 'create').mockResolvedValue(savedReminder);
    await renderForm();
    await fireEvent.changeText(input('date'), '2099-01-01');
    await fireEvent.changeText(input('time'), typed);
    await fireEvent.press(screen.getByTestId(`${F}-save`));
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ dueAt: new Date(2099, 0, 1, h, m).toISOString() })));
  });

  test('a time typed the old 24-hour way is still accepted', async () => {
    const create = jest.spyOn(reminderApi, 'create').mockResolvedValue(savedReminder);
    await renderForm();
    await fireEvent.changeText(input('date'), '2099-01-01');
    await fireEvent.changeText(input('time'), '16:30');
    await fireEvent.press(screen.getByTestId(`${F}-save`));
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ dueAt: new Date(2099, 0, 1, 16, 30).toISOString() })));
  });

  test('bad time, bad date and a past date each get a clear message and nothing is saved', async () => {
    const create = jest.spyOn(reminderApi, 'create').mockResolvedValue(savedReminder);
    await renderForm();
    await fireEvent.changeText(input('date'), '2099-01-01');
    await fireEvent.changeText(input('time'), '13:00 PM');
    await fireEvent.press(screen.getByTestId(`${F}-save`));
    expect(screen.getByTestId(`${F}-problem`)).toHaveTextContent(/That time is not valid.*AM or PM/);
    await fireEvent.changeText(input('time'), '09:00 AM');
    await fireEvent.changeText(input('date'), '2099-02-31');
    await fireEvent.press(screen.getByTestId(`${F}-save`));
    expect(screen.getByTestId(`${F}-problem`)).toHaveTextContent(/YYYY-MM-DD/);
    await fireEvent.changeText(input('date'), '2020-01-01');
    await fireEvent.press(screen.getByTestId(`${F}-save`));
    expect(screen.getByTestId(`${F}-problem`)).toHaveTextContent(/in the future/);
    expect(create).not.toHaveBeenCalled();
  });

  test('changing a reminder shows its stored 24-hour time as 12-hour text and saves it back unchanged', async () => {
    const due = new Date(2099, 5, 7, 16, 30).toISOString();
    const editing = { id: 'r9', title: 'Call supplier', note: '', dueAt: due } as Reminder;
    const update = jest.spyOn(reminderApi, 'update').mockResolvedValue(savedReminder);
    await render(<ReminderForm module="general" editing={editing} onSaved={jest.fn()} onCancel={jest.fn()} testID={F} />);
    expect(input('date').props.value).toBe('2099-06-07');
    expect(input('time').props.value).toBe('04:30 PM');
    await fireEvent.press(screen.getByTestId(`${F}-save`));
    await waitFor(() => expect(update).toHaveBeenCalledWith('r9', { title: 'Call supplier', note: '', dueAt: due }));
  });
});
