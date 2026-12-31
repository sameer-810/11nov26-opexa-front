import { Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { NotificationAlert } from '../src/modules/notification/components/NotificationAlert';
import { notificationApi, type AppNotification } from '../src/modules/notification/api/notificationApi';
import { reminderApi } from '../src/modules/reminder/reminderApi';
import { SOUNDS, claimForSound, playSound, soundFor, soundForBatch, soundingNow, stopSound } from '../src/shared/sound/alertSounds';

let mockSoundSwitch = true;
let mockRing: number | undefined;
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u1', notificationSound: mockSoundSwitch, reminderRingSeconds: mockRing } }) }));

// A stand-in for the browser's audio player: records what was started and stopped, and can refuse like a browser does.
type Fake = { src: string; paused: boolean; onended: (() => void) | null };
let players: Fake[] = [];
let browserBlocks = false;
class FakeAudio implements Fake {
  paused = false;
  onended: (() => void) | null = null;
  constructor(public src: string) { players.push(this); }
  play() { return browserBlocks ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve(); }
  pause() { this.paused = true; }
}
const started = () => players.filter(() => !browserBlocks).map((p) => p.src);

const note = (id: string, type: string, extra: Partial<AppNotification> = {}): AppNotification => ({ id, type, title: `Alert ${id}`, body: '', link: `/app/x/${id}`, read: false, createdAt: '2026-12-24T10:00:00.000Z', ...extra });
const due = (id: string) => note(id, 'reminder.user', {
  title: 'Reminder: Review the BOQ', link: '/app/reminders',
  meta: { reminderId: 'r1', module: 'boq', recordLink: '/app/projects/p1', recordLabel: 'BOQ-001 Original Tender BOQ', reminderTitle: 'Review the BOQ', note: 'Please review the BOQ and complete the pending task.', dueAt: '2026-12-24T10:00:00.000Z' },
});

let inbox: AppNotification[] = [];
const onOpen = jest.fn();
const tick = () => act(async () => { await jest.advanceTimersByTimeAsync(30000); });
async function show(first: AppNotification[] = []) {
  inbox = first;
  await render(<NotificationAlert onOpen={onOpen} />);
  await act(async () => { await jest.advanceTimersByTimeAsync(0); });
}
async function arrive(...items: AppNotification[]) { inbox = [...inbox, ...items]; await tick(); }

beforeEach(() => {
  jest.useFakeTimers();
  jest.replaceProperty(Platform, 'OS', 'web');
  (globalThis as { Audio?: unknown }).Audio = FakeAudio;
  (globalThis as { localStorage?: unknown }).localStorage = undefined;
  players = []; browserBlocks = false; mockSoundSwitch = true; mockRing = undefined; onOpen.mockClear(); stopSound();
  jest.spyOn(notificationApi, 'list').mockImplementation(async () => ({ items: inbox, unread: inbox.length }));
  jest.spyOn(notificationApi, 'read').mockImplementation(async (id) => { inbox = inbox.filter((n) => n.id !== id); return { updated: 1 }; });
  jest.spyOn(reminderApi, 'complete').mockResolvedValue({} as never);
});
afterEach(() => { stopSound(); jest.restoreAllMocks(); jest.useRealTimers(); });

describe('the two sounds', () => {
  test('about 2 seconds for a notification, about 8 for a reminder, chosen by the type of the event', () => {
    expect(SOUNDS['notification-short'].seconds).toBe(2);
    expect(SOUNDS['reminder-alert'].seconds).toBe(8);
    expect(['approval.request', 'approval.approved', 'requisition.created', 'po.updated'].map(soundFor)).toEqual(Array(4).fill('notification-short'));
    expect(soundFor('reminder.user')).toBe('reminder-alert');
    expect(soundForBatch(['approval.request', 'reminder.user'])).toBe('reminder-alert');
  });

  test('the sound files really last 2 and 8 seconds', () => {
    const fs = jest.requireActual<{ readFileSync: (path: string) => { toString: (enc: string, from: number, to: number) => string; readUInt32LE: (at: number) => number } }>('fs');
    const seconds = (file: string) => {
      const b = fs.readFileSync(`public/sounds/${file}`) // Jest runs from the app folder;
      expect(b.toString('ascii', 0, 4)).toBe('RIFF');
      return b.readUInt32LE(40) / b.readUInt32LE(28); // data bytes / bytes per second
    };
    expect(seconds(SOUNDS['notification-short'].file)).toBeCloseTo(2, 1);
    expect(seconds(SOUNDS['reminder-alert'].file)).toBeCloseTo(8, 1);
  });

  test('a sound ends by itself and is never laid over a more important one', async () => {
    expect(await playSound('reminder-alert')).toBe('played');
    expect(await playSound('notification-short')).toBe('busy');
    expect(await playSound('reminder-alert')).toBe('busy');
    expect(players).toHaveLength(1);
    jest.advanceTimersByTime(8600);
    expect(soundingNow()).toBeNull();
    expect(await playSound('notification-short')).toBe('played');
    expect(await playSound('reminder-alert')).toBe('played'); // the reminder takes over from the short one
    expect(players[1].paused).toBe(true);
    expect(soundingNow()).toBe('reminder-alert');
  });

  test('a blocked browser is reported as blocked, and a phone as not played here', async () => {
    browserBlocks = true;
    expect(await playSound('notification-short')).toBe('blocked');
    expect(soundingNow()).toBeNull();
    jest.replaceProperty(Platform, 'OS', 'android');
    expect(await playSound('notification-short')).toBe('unsupported');
  });

  test('two windows of one browser: the same notification sounds once', () => {
    const data = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
    expect(claimForSound(['n1'])).toBe(true);
    expect(claimForSound(['n1'])).toBe(false);
    expect(claimForSound(['n1', 'n2'])).toBe(true);
  });
});

describe('the alert pop-up', () => {
  test('what was already unread makes no sound; a new notification plays the short sound once', async () => {
    await show([note('old', 'approval.request')]);
    expect(players).toHaveLength(0);
    expect(screen.queryByTestId('notification-alert')).toBeNull();

    await arrive(note('n1', 'approval.request', { needsAction: true, title: 'MR-0001 needs your approval' }));
    expect(started()).toEqual(['/sounds/notification-short.wav']);
    expect(screen.getByTestId('alert-title')).toHaveTextContent('MR-0001 needs your approval');
    await tick(); // the same notification delivered again by the next poll
    await tick();
    expect(players).toHaveLength(1);

    await fireEvent.press(screen.getByTestId('alert-open')); // "Review" goes straight to the request
    expect(onOpen).toHaveBeenCalledWith('/app/x/n1');
  });

  test('several at once make one sound; with a reminder among them it is the reminder alert', async () => {
    await show();
    await arrive(note('n1', 'approval.request'), due('n2'), note('n3', 'po.updated'));
    expect(started()).toEqual(['/sounds/reminder-alert.wav']);
    expect(screen.getByText('+2 more')).toBeTruthy();
  });

  test('a due reminder: what to do, the record, the time, and its actions; dismissing leaves the reminder pending', async () => {
    await show();
    await arrive(due('n1'));
    expect(started()).toEqual(['/sounds/reminder-alert.wav']);
    const card = screen.getByTestId('notification-alert');
    expect(screen.getByTestId('alert-title')).toHaveTextContent('Reminder due: BOQ-001 Original Tender BOQ — Review the BOQ');
    expect(card).toHaveTextContent(/Please review the BOQ and complete the pending task\./);
    expect(card).toHaveTextContent(/Scheduled for/);
    expect(card).toHaveTextContent(/Action required/);
    expect(screen.getByTestId('alert-open-record')).toHaveTextContent('Open BOQ');
    expect(screen.getByTestId('alert-open')).toHaveTextContent('View reminder');

    // The sound running out changes nothing: the alert is still there and the reminder was not touched.
    await act(async () => { await jest.advanceTimersByTimeAsync(31000); });
    expect(soundingNow()).toBeNull();
    expect(screen.getByTestId('notification-alert')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('alert-dismiss'));
    expect(reminderApi.complete).not.toHaveBeenCalled();
    expect(notificationApi.read).toHaveBeenCalledWith('n1');
    expect(screen.queryByTestId('notification-alert')).toBeNull();
  });

  test('acknowledging the alert stops its sound; Open record and Mark completed do what they say', async () => {
    await show();
    await arrive(due('n1'));
    expect(soundingNow()).toBe('reminder-alert');
    await fireEvent.press(screen.getByTestId('alert-open-record'));
    expect(players[0].paused).toBe(true);
    expect(soundingNow()).toBeNull();
    expect(onOpen).toHaveBeenCalledWith('/app/projects/p1');
    expect(reminderApi.complete).not.toHaveBeenCalled();

    await arrive(due('n2'));
    await fireEvent.press(screen.getByTestId('alert-complete'));
    expect(reminderApi.complete).toHaveBeenCalledWith('r1');
    expect(screen.queryByTestId('notification-alert')).toBeNull();
  });

  test('sound blocked by the browser: the alert still shows, says so, and one click turns sound on', async () => {
    await show();
    browserBlocks = true;
    await arrive(due('n1'));
    expect(soundingNow()).toBeNull();
    expect(screen.getByTestId('notification-alert')).toBeTruthy();
    expect(screen.getByTestId('alert-enable-sound')).toHaveTextContent(/blocked the alert sound/);

    browserBlocks = false;
    await fireEvent.press(screen.getByTestId('alert-enable-sound'));
    expect(soundingNow()).toBe('reminder-alert');
    expect(screen.queryByTestId('alert-enable-sound')).toBeNull();
  });

  test('with the person\'s sound switch off the alert shows silently', async () => {
    mockSoundSwitch = false;
    await show();
    await arrive(due('n1'));
    expect(players).toHaveLength(0);
    expect(screen.getByTestId('notification-alert')).toBeTruthy();
  });
});

test('an alarm comes before waiting messages, rings for the time chosen, and stops by itself', async () => {
  mockRing = 60;
  await show();
  await arrive(note('n1', 'approval.request'));
  await arrive(due('n2'));
  expect(screen.getByTestId('alert-title')).toHaveTextContent(/Review the BOQ/);
  expect(soundingNow()).toBe('reminder-alert');
  await act(async () => { await jest.advanceTimersByTimeAsync(59000); });
  expect(soundingNow()).toBe('reminder-alert');
  await act(async () => { await jest.advanceTimersByTimeAsync(1500); });
  expect(soundingNow()).toBeNull();
});

test('an alarm rings for 30 seconds when the person has chosen nothing', async () => {
  await show();
  await arrive(due('n3'));
  await act(async () => { await jest.advanceTimersByTimeAsync(29000); });
  expect(soundingNow()).toBe('reminder-alert');
  await act(async () => { await jest.advanceTimersByTimeAsync(1500); });
  expect(soundingNow()).toBeNull();
});

test('a pop-up whose notification was read elsewhere goes away, and is not shown again', async () => {
  await show();
  await arrive(note('n1', 'approval.assigned'));
  expect(screen.getAllByTestId('notification-alert')).toHaveLength(1);
  inbox = inbox.map((n) => ({ ...n, read: true }));
  await tick();
  expect(screen.queryByTestId('notification-alert')).toBeNull();
  await tick();
  expect(screen.queryByTestId('notification-alert')).toBeNull();
});
