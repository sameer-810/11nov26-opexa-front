// Browser location recording: only when the server says tracking is on, queued while offline, sent once back online,
// completed after check-out. Positions are made up.
import { Platform } from 'react-native';
import { ApiError } from '../src/shared/api/apiClient';
import { attendanceApi } from '../src/modules/attendance/api/attendanceApi';
import { queue } from '../src/modules/attendance/gps/queue';
import { gpsCheckedIn, gpsCheckedOut, gpsCheckingOut, gpsFlush, gpsStop, gpsStore } from '../src/modules/attendance/gps/tracker';

const user = { id: 'u1', gpsTracking: true };
const fix = (at: number) => ({ lat: 19.01, lng: 72.84, accuracy: 8, at });
const offline = () => Promise.reject(new ApiError('Cannot reach the server.', 0, 'NETWORK_ERROR'));
const settle = async () => { for (let i = 0; i < 5; i += 1) { await new Promise<void>((r) => { setImmediate(() => r()); }); await gpsFlush(); } };

const position = jest.fn((ok: PositionCallback) => ok({ coords: { latitude: 19.02, longitude: 72.85, accuracy: 9, speed: null, heading: NaN }, timestamp: Date.now() } as unknown as GeolocationPosition));
let sent: { eventId: string; heading: number | null }[] = [];

beforeEach(async () => {
  Platform.OS = 'web';
  Object.defineProperty(globalThis.navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: position } });
  position.mockClear();
  sent = [];
  await queue.remove('points', (await queue.all('points')).map((p) => p.eventId));
  await queue.remove('tracks', (await queue.all('tracks')).map((t) => t.attendanceId));
  jest.spyOn(attendanceApi, 'gpsStart').mockResolvedValue({ id: 's1', config: { samplingIntervalSeconds: 60 } });
  jest.spyOn(attendanceApi, 'gpsPoints').mockImplementation(async (_, points) => { sent.push(...(points as typeof sent)); return { accepted: points.length, duplicates: 0, rejected: 0, open: true }; });
  jest.spyOn(attendanceApi, 'gpsComplete').mockResolvedValue({ id: 's1' });
});
afterEach(() => { gpsStop(); jest.restoreAllMocks(); });

test('with tracking off, location is never asked for and nothing is stored', async () => {
  (attendanceApi.gpsStart as jest.Mock).mockRejectedValue(new ApiError('Off', 403, 'GPS_TRACKING_OFF'));
  await gpsCheckedIn(user, 'a1', fix(Date.now()));
  await settle();
  expect(position).not.toHaveBeenCalled();
  expect(await queue.all('points')).toHaveLength(0);
  expect(gpsStore.get().status).toBe('off');
});

test('check-in to check-out: points are sent, the session is completed and recording stops', async () => {
  await gpsCheckedIn(user, 'a1', fix(Date.now() - 120000));
  await settle();
  expect(gpsStore.get().status).toBe('recording');
  expect(sent).toHaveLength(2); // the check-in place and the first reading
  expect(sent.every((p) => p.heading === null)).toBe(true);

  await gpsCheckingOut('a1', fix(Date.now() + 60000));
  await gpsCheckedOut('a1');
  await settle();
  expect(sent).toHaveLength(3);
  expect(attendanceApi.gpsComplete).toHaveBeenCalledWith('s1');
  expect(gpsStore.get()).toMatchObject({ status: 'off', waiting: 0 });
  expect(await queue.all('tracks')).toHaveLength(0);
});

test('offline points wait, survive check-out, and go out once the connection is back', async () => {
  const points = attendanceApi.gpsPoints as jest.Mock;
  const online = points.getMockImplementation()!;
  points.mockImplementation(offline);
  await gpsCheckedIn(user, 'a1', fix(Date.now() - 120000));
  await settle();
  await gpsCheckedOut('a1');
  await settle();
  expect(gpsStore.get().waiting).toBeGreaterThan(0);
  expect(attendanceApi.gpsComplete).not.toHaveBeenCalled();

  points.mockImplementation(online);
  await settle();
  expect(gpsStore.get().waiting).toBe(0);
  expect(sent.length).toBeGreaterThan(0);
  expect(attendanceApi.gpsComplete).toHaveBeenCalledTimes(1);
});

test('a sign-out while the server is still answering leaves nothing recording', async () => {
  let answer!: (s: { id: string }) => void;
  (attendanceApi.gpsStart as jest.Mock).mockImplementationOnce(() => new Promise((r) => { answer = r; }));
  const starting = gpsCheckedIn(user, 'a1', fix(Date.now()));
  await new Promise<void>((r) => { setImmediate(() => r()); });
  gpsStop();
  answer({ id: 's1' });
  await starting;
  await new Promise<void>((r) => { setImmediate(() => r()); });
  expect(position).not.toHaveBeenCalled();
  expect(gpsStore.get().status).toBe('off');
});

test('a day closed elsewhere records no more, and a device clock set wrong is corrected', async () => {
  (attendanceApi.gpsStart as jest.Mock).mockResolvedValue({ id: 's1', open: false, serverTime: Date.now() - 3600000 });
  await gpsCheckedIn(user, 'a1', fix(Date.now()));
  await settle();
  expect(position).not.toHaveBeenCalled();
  expect(gpsStore.get().status).toBe('off');
  expect(new Date((sent[0] as unknown as { capturedAt: string }).capturedAt).getTime()).toBeLessThan(Date.now() - 3500000);
  expect(attendanceApi.gpsComplete).toHaveBeenCalled();
});

test("another person's queued points are not sent, and a refused session is dropped", async () => {
  await queue.put('tracks', { attendanceId: 'a9', userId: 'someone-else', startedAt: Date.now() });
  await queue.put('points', { eventId: 'a9:1', attendanceId: 'a9', latitude: 19, longitude: 72, accuracy: 5, capturedAt: new Date().toISOString(), speed: null, heading: null, sequence: Date.now() });
  (attendanceApi.gpsPoints as jest.Mock).mockRejectedValue(new ApiError('Done', 409, 'SESSION_COMPLETED'));
  await gpsCheckedIn(user, 'a1', fix(Date.now()));
  await settle();
  expect((await queue.all('points')).map((p) => p.attendanceId)).toEqual(['a9']);
  expect((await queue.all('tracks')).map((t) => t.attendanceId)).toEqual(['a9']);
});
