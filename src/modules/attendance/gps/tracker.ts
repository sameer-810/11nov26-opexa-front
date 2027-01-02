// Records where the person is between check-in and check-out, on the browser they checked in with, only when GPS
// tracking is on for them (the server decides). One point a minute, queued first and then sent, so nothing is lost
// while offline. A browser can stop giving positions when the tab is hidden or the screen is locked: that time is
// simply missing, and is never filled in.
import { Platform } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { attendanceApi } from '../api/attendanceApi';
import { queue, type Point, type Track } from './queue';

export type GpsState = { status: 'off' | 'recording' | 'blocked' | 'noSignal'; waiting: number; lastSent: number | null };
type Fix = { lat: number; lng: number; accuracy: number; speed?: number | null; heading?: number | null; at?: number };

const EVERY_SECONDS = 60;
const MAX_ACCURACY = 1000; // the server refuses anything vaguer
const BATCH = 200;
const LONGEST_DAY = 20 * 3600000; // a check-out missed or made elsewhere must not leave recording on
const KEEP = 7 * 86400000; // the server deletes older points anyway
// Only these mean the server will never take this check-in's points. Any other refusal is tried again.
const GONE = ['GPS_TRACKING_OFF', 'NOT_FOUND', 'ATTENDANCE_NOT_OPEN', 'SESSION_COMPLETED'];
const gone = (e: unknown) => e instanceof ApiError && GONE.includes(e.code);

let state: GpsState = { status: 'off', waiting: 0, lastSent: null };
const listeners = new Set<() => void>();
const set = (change: Partial<GpsState>) => { state = { ...state, ...change }; listeners.forEach((l) => l()); };
export const gpsStore = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
};

let userId: string | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;

const supported = () => Platform.OS === 'web' && typeof navigator !== 'undefined' && Boolean(navigator.geolocation);
const mine = async () => (await queue.all('tracks')).filter((t) => t.userId === userId);
const latest = async () => (await mine()).filter((t) => !t.ended && Date.now() - t.startedAt < LONGEST_DAY).sort((a, b) => b.startedAt - a.startedAt)[0];
// A pending track is one the server has not yet said to record.
const recording = async () => { const t = await latest(); return t && !t.pending ? t : undefined; };
const byId = async (attendanceId: string) => (await queue.all('tracks')).find((t) => t.attendanceId === attendanceId);
// Read again before writing: sending and checking out can both change the same track.
const patch = async (attendanceId: string, change: Partial<Track>) => {
  const now = await byId(attendanceId);
  if (now) await queue.put('tracks', { ...now, ...change });
};

function halt() {
  if (timer) clearInterval(timer);
  timer = undefined;
  set({ status: 'off' });
}

async function forget(attendanceId: string) {
  const ids = (await queue.all('points')).filter((p) => p.attendanceId === attendanceId).map((p) => p.eventId);
  await queue.remove('points', ids);
  await queue.remove('tracks', [attendanceId]);
}

// Asks the server about this check-in: may it be recorded, is it still open, and what time the server has.
async function ask(attendanceId: string): Promise<'ok' | 'gone' | 'unknown'> {
  try {
    const s = await attendanceApi.gpsStart(attendanceId);
    await patch(attendanceId, {
      sessionId: s.id,
      pending: false,
      everySeconds: s.config?.samplingIntervalSeconds,
      clockOffset: s.serverTime ? s.serverTime - Date.now() : 0,
      ...(s.open === false ? { ended: true } : {}),
    });
    return 'ok';
  } catch (e) {
    if (!gone(e)) return 'unknown';
    await forget(attendanceId);
    return 'gone';
  }
}

async function record(attendanceId: string, fix: Fix) {
  if (!(fix.accuracy <= MAX_ACCURACY) || !(await byId(attendanceId))) return;
  const at = fix.at ?? Date.now();
  const inRange = (v: number | null | undefined, max: number) => (typeof v === 'number' && v >= 0 && v <= max ? v : null);
  await queue.put('points', {
    // Half-minute slots: two tabs recording the same check-in store one point, not two.
    eventId: `${attendanceId}:${Math.floor(at / 30000)}`,
    attendanceId,
    latitude: fix.lat,
    longitude: fix.lng,
    accuracy: Math.max(0, fix.accuracy),
    capturedAt: new Date(at).toISOString(),
    speed: inRange(fix.speed, 100),
    heading: inRange(fix.heading, 360),
    sequence: Math.round(at),
  });
  void gpsFlush();
}

async function sample() {
  const track = await recording();
  if (!track) return halt();
  // A check-out made on another device, or tracking switched off, stops this one.
  void ask(track.attendanceId).then(async () => { if (timer && !(await recording())) { halt(); void gpsFlush(); } });
  navigator.geolocation.getCurrentPosition(
    ({ coords, timestamp }) => {
      if (!timer) return; // checked out or signed out while the position was being found
      set({ status: 'recording' });
      void record(track.attendanceId, { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, speed: coords.speed, heading: coords.heading, at: timestamp });
    },
    (e) => { if (timer) set({ status: e.code === 1 ? 'blocked' : 'noSignal' }); },
    { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 },
  );
}

// Sends what this track has queued. Returns false when it should be tried again later.
async function send(attendanceId: string): Promise<boolean> {
  let track = await byId(attendanceId);
  if (track && (!track.sessionId || track.pending)) {
    if ((await ask(attendanceId)) === 'gone') return true;
    track = await byId(attendanceId);
  }
  if (!track?.sessionId) return false;
  const { sessionId, clockOffset = 0 } = track;
  const points = (await queue.all('points')).filter((p) => p.attendanceId === attendanceId).sort((a, b) => a.sequence - b.sequence);
  try {
    for (let i = 0; i < points.length; i += BATCH) {
      const batch: Point[] = points.slice(i, i + BATCH);
      try {
        // Times are sent on the server's clock, so a device clock set wrong does not lose them.
        const result = await attendanceApi.gpsPoints(sessionId, batch.map(({ attendanceId: _, ...p }) => ({ ...p, capturedAt: new Date(p.sequence + clockOffset).toISOString() })));
        set({ lastSent: Date.now() });
        if (!result.open) await patch(attendanceId, { ended: true });
      } catch (e) {
        // A batch the server will never accept must not block the ones behind it.
        if (!(e instanceof ApiError && (e.status === 422 || e.status === 413))) throw e;
      }
      await queue.remove('points', batch.map((p) => p.eventId));
    }
    const now = await byId(attendanceId);
    if (now?.ended && !(await queue.all('points')).some((p) => p.attendanceId === attendanceId)) {
      await attendanceApi.gpsComplete(sessionId);
      await queue.remove('tracks', [attendanceId]);
    }
    return true;
  } catch (e) {
    if (!gone(e)) return false;
    await forget(attendanceId);
    return true;
  }
}

function begin(track: Track) {
  timer = setInterval(() => void sample(), (track.everySeconds ?? EVERY_SECONDS) * 1000);
  set({ status: 'recording' });
  void sample();
}

let sending: Promise<void> | null = null;
let again = false;
export function gpsFlush(): Promise<void> {
  if (sending) { again = true; return sending; }
  sending = (async () => {
    do {
      again = false;
      const owner = userId;
      const old = (await queue.all('points')).filter((p) => Date.now() - p.sequence > KEEP).map((p) => p.eventId);
      await queue.remove('points', old);
      // Signing out part-way must not send one person's points as another.
      for (const track of await mine()) if (userId !== owner || !(await send(track.attendanceId))) break;
      const left = await mine();
      const ids = new Set(left.map((t) => t.attendanceId));
      const waiting = (await queue.all('points')).filter((p) => ids.has(p.attendanceId)).length;
      set({ waiting });
      const live = await recording();
      if (timer && !live) halt();
      else if (!timer && live && supported()) begin(live);
      // Anything not settled is tried again in a minute, even with the recording timer stopped.
      if (retry) clearTimeout(retry);
      retry = !timer && (waiting || left.some((t) => t.ended || t.pending)) ? setTimeout(() => void gpsFlush(), EVERY_SECONDS * 1000) : undefined;
    } while (again);
  })().catch(() => undefined).finally(() => { sending = null; });
  return sending;
}

// Starts or carries on recording for this person, if this browser checked them in and they have not checked out.
export async function gpsResume(id: string) {
  userId = id;
  if (!supported()) return;
  halt();
  const track = await latest();
  if (track) await ask(track.attendanceId); // before any position is read
  if (userId === id) await gpsFlush();
}

// Takes a point now, for a tab that has just come back to the front.
export const gpsSample = () => { if (timer) void sample(); };

export function gpsStop() {
  userId = null;
  if (retry) clearTimeout(retry);
  retry = undefined;
  halt();
  set({ waiting: 0, lastSent: null });
}

// Right after check-in. Location is only asked for once the server says tracking is on for this person.
export async function gpsCheckedIn(user: { id: string; gpsTracking?: boolean }, attendanceId: string, fix: Fix) {
  if (!supported()) return;
  userId = user.id;
  const at = fix.at ?? Date.now();
  // Saved before asking, so a check-out, sign-out or reload while the answer is on its way is not missed.
  await queue.put('tracks', { attendanceId, userId: user.id, startedAt: Date.now(), pending: true });
  const answer = await ask(attendanceId);
  if (answer === 'gone') return;
  // No answer: record only for a person known to have tracking on. The server still decides what it keeps.
  if (answer === 'unknown') {
    if (!user.gpsTracking) return gpsFlush();
    await patch(attendanceId, { pending: false });
  }
  await record(attendanceId, { ...fix, at });
  if (userId === user.id) await gpsFlush();
}

// Just before check-out is sent: the place of check-out is the last point.
export async function gpsCheckingOut(attendanceId: string, fix: Fix) {
  await record(attendanceId, fix);
}

// After check-out is saved: recording stops, and the session is completed once everything queued has arrived.
export async function gpsCheckedOut(attendanceId: string) {
  if (!(await byId(attendanceId))) return;
  await patch(attendanceId, { ended: true });
  halt();
  await gpsFlush();
}
