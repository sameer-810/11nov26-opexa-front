// The life of a session in the app: an expired access token is refreshed once and the request repeated once; only the
// server's TOKEN_EXPIRED does that; a refresh that could not be asked never signs anyone out; two tabs sharing the
// stored refresh token do not end each other's session.
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { api, apiBlob, ApiError, clearApiMemory } from '../src/shared/api/apiClient';
import { kvStore } from '../src/shared/offline/kvStore';
import { localStore } from '../src/shared/offline/localStore';
import { AuthProvider, useAuth } from '../src/shared/store/useAuthStore';

const KEY = 'opexa.refreshToken';
const person = { id: 'u1', organizationId: 'o1', name: 'Asha', email: 'asha@gat.in', role: 'owner', permissions: [] };
const company = { id: 'o1', name: 'GAT' };
const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body, blob: async () => new Blob(['x']) });
const good = (data: unknown) => answer(200, { success: true, data });
const bad = (status: number, code: string, message = code) => answer(status, { success: false, error: { code, message } });

type Call = { path: string; token: string; body: { refreshToken?: string } };
// A small server: one live refresh token (r1, then r2...), access tokens a1, a2..., and `expire()` to end the live access token.
function server() {
  let n = 1; let live = 'a1'; let refresh = 'r1';
  const calls: Call[] = [];
  const state = { down: false, refreshAnswer: null as null | (() => ReturnType<typeof answer>), route: null as null | ((c: Call) => ReturnType<typeof answer> | Promise<ReturnType<typeof answer>> | undefined) };
  globalThis.fetch = jest.fn(async (url: string, init: { headers?: Record<string, string>; body?: string } = {}) => {
    if (state.down) throw new Error('offline');
    const c = { path: url.replace(/^.*\/api\/v1/, ''), token: (init.headers?.Authorization ?? '').replace('Bearer ', ''), body: init.body ? JSON.parse(init.body) : {} };
    calls.push(c);
    if (c.path === '/auth/refresh') {
      if (state.refreshAnswer) return state.refreshAnswer();
      if (c.body.refreshToken !== refresh) return bad(401, 'SESSION_EXPIRED', 'Your session has ended. Please sign in again.');
      n += 1; live = `a${n}`; refresh = `r${n}`;
      return good({ accessToken: live, refreshToken: refresh, user: person, organization: company });
    }
    const own = await state.route?.(c);
    if (own) return own;
    return c.token === live ? good({ path: c.path, token: c.token }) : bad(401, 'TOKEN_EXPIRED', 'Session expired');
  }) as unknown as typeof fetch;
  return { calls, state, expire: () => { live = 'gone'; }, refreshes: () => calls.filter((c) => c.path === '/auth/refresh').length, current: () => refresh };
}

function Who() {
  const { status, user, notice } = useAuth();
  return <Text testID="who">{`${status}|${user?.name ?? '-'}|${notice}`}</Text>;
}
// Opens the app on a device that holds a session (saved profile + refresh token r1); start-up exchanges r1 for r2.
async function open() {
  await kvStore.set(KEY, 'r1');
  await localStore.set('opexa.me', { user: person, organization: company });
  await render(<AuthProvider><Who /></AuthProvider>);
  await waitFor(() => expect(screen.getByTestId('who')).toHaveTextContent('signedIn|Asha|'));
}
const who = () => screen.getByTestId('who');
const fails = async (p: Promise<unknown>) => p.then(() => { throw new Error('expected a failure'); }, (e: ApiError) => e);

beforeEach(async () => { clearApiMemory(); await kvStore.remove(KEY); await localStore.remove('opexa.me'); });

test('a saved session is restored, and an expired access token is refreshed and the request repeated once', async () => {
  const s = server();
  await open();
  await waitFor(async () => expect(await kvStore.get(KEY)).toBe('r2'));
  expect(await api<{ token: string }>('/projects')).toMatchObject({ token: 'a2' });

  s.expire();
  expect(await api<{ token: string }>('/sites')).toMatchObject({ token: 'a3' });
  expect(s.calls.filter((c) => c.path === '/sites').map((c) => c.token)).toEqual(['a2', 'a3']); // sent twice, never a third time
  expect(await kvStore.get(KEY)).toBe('r3');
  expect(s.refreshes()).toBe(2);
});

test('several requests expiring together share one refresh; a late one uses the new token without refreshing again', async () => {
  const s = server();
  await open();
  await waitFor(() => expect(s.refreshes()).toBe(1));
  s.expire();
  const all = await Promise.all(['/a', '/b', '/c', '/d', '/e'].map((p) => api<{ token: string }>(p)));
  expect(all.map((r) => r.token)).toEqual(['a3', 'a3', 'a3', 'a3', 'a3']);
  expect(s.refreshes()).toBe(2);

  // A request that left with the old token and is answered only after another request's refresh has finished.
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  s.state.route = (c) => (c.path === '/late' && c.token === 'a3' ? held.then(() => bad(401, 'TOKEN_EXPIRED')) : undefined);
  const late = api<{ token: string }>('/late');
  s.expire();
  expect(await api<{ token: string }>('/f')).toMatchObject({ token: 'a4' });
  release();
  expect(await late).toMatchObject({ token: 'a4' });
  expect(s.refreshes()).toBe(3);
});

test('a refresh that never succeeds is not retried in a loop: the request fails once with the real reason', async () => {
  const s = server();
  await open();
  await waitFor(() => expect(s.refreshes()).toBe(1));
  // The server keeps answering "expired" even to the new token.
  s.state.route = (c) => (c.path === '/stuck' ? bad(401, 'TOKEN_EXPIRED', 'Session expired') : undefined);
  expect(await fails(api('/stuck'))).toMatchObject({ status: 401, code: 'TOKEN_EXPIRED' });
  expect(s.calls.filter((c) => c.path === '/stuck')).toHaveLength(2);
  expect(s.refreshes()).toBe(2);
  expect(who()).toHaveTextContent('signedIn|Asha|');
});

test('403 answers and wrong credentials keep their own code and never start a refresh', async () => {
  const s = server();
  await open();
  await waitFor(() => expect(s.refreshes()).toBe(1));
  s.state.route = (c) => ({
    '/forbidden': bad(403, 'FORBIDDEN', 'You do not have access to this'),
    '/pending': bad(403, 'PASSWORD_CHANGE_REQUIRED', 'Set your new password to continue'),
    '/auth/signin': bad(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect'),
    '/auth/change-password': bad(400, 'WRONG_PASSWORD', 'Current password is incorrect'),
  }[c.path]);
  expect(await fails(api('/forbidden'))).toMatchObject({ status: 403, code: 'FORBIDDEN', message: 'You do not have access to this' });
  expect(await fails(api('/pending'))).toMatchObject({ status: 403, code: 'PASSWORD_CHANGE_REQUIRED' });
  expect(await fails(apiBlob('/forbidden'))).toMatchObject({ status: 403, code: 'FORBIDDEN' });
  expect(await fails(api('/auth/signin', { method: 'POST', body: {}, auth: false }))).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect' });
  expect(await fails(api('/auth/change-password', { method: 'POST', body: {} }))).toMatchObject({ status: 400, code: 'WRONG_PASSWORD' });
  expect(s.refreshes()).toBe(1);
  expect(who()).toHaveTextContent('signedIn|Asha|');
  expect(await kvStore.get(KEY)).toBe('r2');
});

test('no network or a server fault during refresh keeps the session; it recovers by itself', async () => {
  const s = server();
  await open();
  await waitFor(() => expect(s.refreshes()).toBe(1));
  s.expire();
  s.state.refreshAnswer = () => { throw new Error('offline'); };
  expect(await fails(api('/x', { method: 'POST', body: {} }))).toMatchObject({ code: 'NETWORK_ERROR', message: 'Cannot reach the server. Check your internet connection.' });
  s.state.refreshAnswer = () => answer(502, null); // the host waking up: not an answer about the session
  expect(await fails(api('/x', { method: 'POST', body: {} }))).toMatchObject({ status: 502 });
  s.state.refreshAnswer = () => bad(429, 'TOO_MANY_REQUESTS');
  expect(await fails(api('/x', { method: 'POST', body: {} }))).toMatchObject({ status: 429 });
  expect(who()).toHaveTextContent('signedIn|Asha|');
  expect(await kvStore.get(KEY)).toBe('r2');

  s.state.refreshAnswer = null;
  expect(await api<{ token: string }>('/x', { method: 'POST', body: {} })).toMatchObject({ token: 'a3' });
});

test('opened without network: the saved session stays, nothing is cleared', async () => {
  const s = server();
  s.state.down = true;
  await open();
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  expect(who()).toHaveTextContent('signedIn|Asha|');
  expect(await kvStore.get(KEY)).toBe('r1');
  s.state.down = false;
  expect(await api<{ token: string }>('/projects')).toMatchObject({ token: 'a2' });
});

test('a refresh token the server no longer accepts signs out once, with a message for the sign-in page', async () => {
  const s = server();
  await open();
  await waitFor(() => expect(s.refreshes()).toBe(1));
  s.expire();
  s.state.refreshAnswer = () => bad(401, 'SESSION_EXPIRED', 'Your session has ended. Please sign in again.'); // expired, revoked, or the password was reset
  const errors = await Promise.all(['/a', '/b', '/c'].map((p) => fails(api(p))));
  expect(errors.map((e) => e.code)).toEqual(['SESSION_ENDED', 'SESSION_ENDED', 'SESSION_ENDED']);
  expect(s.refreshes()).toBe(2);
  await waitFor(() => expect(who()).toHaveTextContent('signedOut|-|Your session has ended. Please sign in again.'));
  expect(await kvStore.get(KEY)).toBeNull();
  expect(await localStore.get('opexa.me')).toBeNull();
});

test('a deactivated account is signed out with its own message, on a request or on refresh', async () => {
  const s = server();
  await open();
  await waitFor(() => expect(s.refreshes()).toBe(1));
  s.state.route = () => bad(401, 'ACCOUNT_DISABLED', 'This account has been deactivated');
  expect(await fails(api('/projects'))).toMatchObject({ status: 401, code: 'ACCOUNT_DISABLED' });
  await waitFor(() => expect(who()).toHaveTextContent('signedOut|-|This account has been deactivated'));
  expect(s.refreshes()).toBe(1); // nothing to refresh
});

test('two tabs: a token another tab already replaced is retried with the stored one, and that tab\'s newer token is never wiped', async () => {
  const s = server();
  await open(); // this tab holds r2
  await waitFor(() => expect(s.refreshes()).toBe(1));
  s.expire();
  // The other tab refreshes while this tab's request is on its way: the server moves to r3 and the other tab stores it.
  let first = true;
  s.state.refreshAnswer = () => {
    if (!first) { s.state.refreshAnswer = null; return good({ accessToken: 'a9', refreshToken: 'r9', user: person, organization: company }); }
    first = false;
    globalThis.localStorage?.setItem(KEY, 'r3');
    void kvStore.set(KEY, 'r3');
    return bad(401, 'SESSION_EXPIRED');
  };
  s.state.route = (c) => (c.token === 'a9' ? good({ token: 'a9' }) : undefined);
  expect(await api<{ token: string }>('/projects')).toMatchObject({ token: 'a9' });
  expect(s.calls.filter((c) => c.path === '/auth/refresh').map((c) => c.body.refreshToken)).toEqual(['r1', 'r2', 'r3']);
  expect(who()).toHaveTextContent('signedIn|Asha|');
  expect(await kvStore.get(KEY)).toBe('r9');
});

test('two tabs: signing out in the other tab (stored token gone) signs this one out cleanly instead of failing every request', async () => {
  const s = server();
  await open();
  await waitFor(() => expect(s.refreshes()).toBe(1));
  await kvStore.remove(KEY);
  s.expire();
  expect(await fails(api('/projects'))).toMatchObject({ code: 'SESSION_ENDED' });
  await waitFor(() => expect(who()).toHaveTextContent('signedOut|-|You have been signed out. Please sign in again.'));
  expect(s.refreshes()).toBe(1);
});
