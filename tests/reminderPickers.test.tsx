import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { ReminderForm } from '../src/modules/reminder/ReminderForm';
import { reminderApi, type Reminder } from '../src/modules/reminder/reminderApi';
import { placePopup } from '../src/modules/reminder/placePopup';
import { formatTime12, parseTimeInput } from '../src/modules/reminder/timeInput';
import { formatDate, todayLocal } from '../src/shared/format';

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

describe('where a floating popup goes', () => {
  const popup = { width: 296, height: 330 };
  const screen1 = { width: 1280, height: 800 };
  const icon = (x: number, y: number) => ({ x, y, width: 44, height: 46 });

  test('opens just below its icon, right-aligned to it, when there is room', () => {
    expect(placePopup(icon(600, 200), popup, screen1)).toEqual({ side: 'below', top: 250, left: 644 - 296 });
  });
  test('flips above the icon when there is no room below', () => {
    const at = placePopup(icon(600, 600), popup, screen1);
    expect(at.side).toBe('above');
    expect(at.top).toBe(600 - 4 - 330);
  });
  test('stays inside the screen at the left and right edges and at the top and bottom', () => {
    expect(placePopup(icon(2, 200), popup, screen1).left).toBe(8);
    expect(placePopup(icon(1270, 200), popup, screen1).left).toBe(1280 - 296 - 8);
    const phone = { width: 360, height: 640 };
    const tall = placePopup(icon(300, 300), { width: 296, height: 560 }, phone); // fits neither way: clamped on screen
    expect(tall.top).toBeGreaterThanOrEqual(8);
    expect(tall.top + 560).toBeLessThanOrEqual(640 - 8);
  });
  test('on a phone the popup is pulled fully on screen, close to its icon', () => {
    const at = placePopup(icon(310, 420), { width: 264, height: 250 }, { width: 360, height: 700 });
    expect(at.left).toBe(360 - 264 - 8);
    expect(at.side).toBe('above'); // 250 high does not fit in the 222 left below the icon
    expect(at.top).toBe(420 - 4 - 250);
  });
});

describe('Set reminder form: date and time pickers', () => {
  test('calendar opens, will not offer past days, fills the date, and closes', async () => {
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
    expect(input('date').props.value).toBe(formatDate(nextMonth15Id));
    expect(screen.queryByTestId(`${F}-calendar`)).toBeNull();
  });

  test('a date typed by hand still works, and the icon toggles the calendar', async () => {
    await renderForm();
    await fireEvent.changeText(input('date'), '2099-03-04');
    expect(input('date').props.value).toBe(formatDate('2099-03-04'));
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
    expect(screen.getByTestId(`${F}-clock`)).toBeTruthy(); // still open: AM/PM not chosen yet
    await fireEvent.press(screen.getByTestId(`${F}-clock-pm`));
    expect(input('time').props.value).toBe('04:30 PM');
    expect(screen.queryByTestId(`${F}-clock`)).toBeNull(); // hour, minute and AM/PM chosen: closes
  });

  test('Done keeps a half-chosen time and closes; changing only AM/PM on a full time closes at once', async () => {
    await renderForm();
    await fireEvent.press(screen.getByTestId(`${F}-time-picker`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-hour-7`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-done`));
    expect(input('time').props.value).toBe('07:00 AM');
    expect(screen.queryByTestId(`${F}-clock`)).toBeNull();
    await fireEvent.press(screen.getByTestId(`${F}-time-picker`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-pm`));
    expect(input('time').props.value).toBe('07:00 PM');
    expect(screen.queryByTestId(`${F}-clock`)).toBeNull();
  });

  test('Cancel on the time picker puts back what was typed before it opened', async () => {
    await renderForm();
    await fireEvent.changeText(input('time'), '9'); // half typed, not a time yet
    await fireEvent.press(screen.getByTestId(`${F}-time-picker`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-hour-4`));
    expect(input('time').props.value).toBe('04:00 AM');
    await fireEvent.press(screen.getByTestId(`${F}-clock-cancel`));
    expect(input('time').props.value).toBe('9');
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
    expect(screen.getByTestId(`${F}-problem`)).toHaveTextContent(/Choose the date and the time/);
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
    expect(input('date').props.value).toBe(formatDate('2099-06-07'));
    expect(input('time').props.value).toBe('04:30 PM');
    await fireEvent.press(screen.getByTestId(`${F}-save`));
    await waitFor(() => expect(update).toHaveBeenCalledWith('r9', { title: 'Call supplier', note: '', dueAt: due }));
  });

  test('the popups float: tapping outside either one closes it', async () => {
    await renderForm();
    await fireEvent.press(screen.getByTestId(`${F}-date-picker`));
    expect(screen.getByTestId(`${F}-calendar-popup`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`${F}-calendar-popup-backdrop`, { hidden: true }));
    expect(screen.queryByTestId(`${F}-calendar`)).toBeNull();
    await fireEvent.press(screen.getByTestId(`${F}-time-picker`));
    await fireEvent.press(screen.getByTestId(`${F}-clock-popup-backdrop`, { hidden: true }));
    expect(screen.queryByTestId(`${F}-clock`)).toBeNull();
  });

  test('Escape closes the open popup on the web, and only then', async () => {
    const handlers: ((e: { key: string }) => void)[] = [];
    const doc = { addEventListener: jest.fn((_t: string, fn: (e: { key: string }) => void) => { handlers.push(fn); }), removeEventListener: jest.fn() };
    (globalThis as { document?: unknown }).document = doc;
    jest.replaceProperty(Platform, 'OS', 'web');
    try {
      await renderForm();
      await fireEvent.press(screen.getByTestId(`${F}-date-picker`));
      expect(handlers).toHaveLength(1);
      await act(async () => handlers[0]({ key: 'Enter' }));
      expect(screen.getByTestId(`${F}-calendar`)).toBeTruthy();
      await act(async () => handlers[0]({ key: 'Escape' }));
      expect(screen.queryByTestId(`${F}-calendar`)).toBeNull();
      expect(doc.removeEventListener).toHaveBeenCalled();
    } finally {
      delete (globalThis as { document?: unknown }).document;
    }
  });

  test('each popup is a floating layer (absolutely placed, above the page), not part of the form flow', async () => {
    await renderForm();
    await fireEvent.press(screen.getByTestId(`${F}-date-picker`));
    expect(screen.getByTestId(`${F}-calendar-popup`)).toHaveStyle({ position: 'absolute', zIndex: 1000 });
    await fireEvent.press(screen.getByTestId(`${F}-calendar-popup-backdrop`, { hidden: true }));
    await fireEvent.press(screen.getByTestId(`${F}-time-picker`));
    expect(screen.getByTestId(`${F}-clock-popup`)).toHaveStyle({ position: 'absolute', zIndex: 1000 });
    expect(screen.queryByTestId(`${F}-calendar-popup`)).toBeNull(); // only one picker open at a time
  });
});
