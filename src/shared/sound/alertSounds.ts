import { Platform } from 'react-native';

// The app's two alert sounds, in one place: which file, how long, and which Android channel plays it on a phone.
// The files live in public/sounds (served as /sounds/... on the web, packed into the phone app by app.json) and are
// written by scripts/makeAlertSounds.js. To change a sound or its length, change it there and here, nowhere else.
export type SoundName = 'notification-short' | 'reminder-alert';
type SoundSpec = { file: string; seconds: number; channelId: string; channelName: string; rank: number };

export const SOUNDS: Record<SoundName, SoundSpec> = {
  'notification-short': { file: 'notification-short.wav', seconds: 2, channelId: 'alerts', channelName: 'Alerts', rank: 1 },
  'reminder-alert': { file: 'reminder-alert.wav', seconds: 8, channelId: 'reminders', channelName: 'Reminders due', rank: 2 },
};

// A reminder that has come due gets the long alert; every other notification the short one.
export const soundFor = (notificationType: string): SoundName => (notificationType.startsWith('reminder.') ? 'reminder-alert' : 'notification-short');
// Several new notifications at once make one sound: the reminder alert if any of them is a reminder.
export const soundForBatch = (types: string[]): SoundName => (types.some((t) => soundFor(t) === 'reminder-alert') ? 'reminder-alert' : 'notification-short');

// played: it is sounding. blocked: the browser refused (no click on the page yet, or sound not allowed).
// busy: an alert at least as important is already sounding, so nothing was added on top of it.
// unsupported: not played here (on a phone the sound comes with the notification itself).
export type PlayResult = 'played' | 'blocked' | 'busy' | 'unsupported';

type Player = { loop?: boolean; play: () => Promise<void>; pause: () => void; onended: (() => void) | null };
let active: { name: SoundName; player: Player; timer: ReturnType<typeof setTimeout> } | null = null;

export function stopSound(): void {
  if (!active) return;
  clearTimeout(active.timer);
  try { active.player.pause(); } catch { /* already stopped */ }
  active = null;
}

export const soundingNow = (): SoundName | null => active?.name ?? null;

// seconds: ring for this long, repeating the file, instead of playing it once.
export async function playSound(name: SoundName, seconds = SOUNDS[name].seconds): Promise<PlayResult> {
  const Ctor = (globalThis as { Audio?: new (src: string) => Player }).Audio;
  if (Platform.OS !== 'web' || !Ctor) return 'unsupported';
  if (active && SOUNDS[active.name].rank >= SOUNDS[name].rank) return 'busy';
  stopSound();
  try {
    const player = new Ctor(`/sounds/${SOUNDS[name].file}`);
    player.loop = seconds > SOUNDS[name].seconds;
    await player.play(); // rejects when the browser blocks sound
    const mine = { name, player, timer: setTimeout(() => { if (active === mine) stopSound(); }, seconds * 1000 + (player.loop ? 0 : 500)) };
    player.onended = () => { if (active === mine) stopSound(); };
    active = mine;
    return 'played';
  } catch {
    return 'blocked';
  }
}

const KEY = 'opexa.soundedAlerts';
// True for the ids no window of this browser has sounded yet, and remembers them: two open tabs get the same
// notification, and only the first makes the sound.
export function claimForSound(ids: string[]): boolean {
  try {
    const store = (globalThis as { localStorage?: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void } }).localStorage;
    if (!store) return ids.length > 0;
    const known: string[] = JSON.parse(store.getItem(KEY) ?? '[]');
    const fresh = ids.filter((id) => !known.includes(id));
    if (fresh.length) store.setItem(KEY, JSON.stringify([...known, ...fresh].slice(-200)));
    return fresh.length > 0;
  } catch {
    return ids.length > 0;
  }
}
