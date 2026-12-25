import { env } from '../../config/env';
import { localStore } from '../offline/localStore';
import { netStore } from '../offline/connectivity';

export type FieldError = { field: string; message: string };

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public details: FieldError[] = [],
  ) {
    super(message);
  }
}

type TokenHandlers = {
  getAccessToken: () => string | null;
  // Gets a new access token using the stored refresh token. Returns null when the session is over (the person has
  // been signed out by then). Throws when it could not be asked (no network, server trouble): the session is kept.
  refreshAccessToken: () => Promise<string | null>;
  // The server refused the account itself (deactivated, deleted): there is nothing to refresh, sign out.
  onAccountRefused?: (err: ApiError) => void;
};

let handlers: TokenHandlers = { getAccessToken: () => null, refreshAccessToken: async () => null };
const sessionEnded = () => new ApiError('Your session has ended. Please sign in again.', 401, 'SESSION_ENDED');

// Runs one signed request. Only the server's TOKEN_EXPIRED starts a refresh, and the request is repeated once at
// most. Every other answer keeps its own status and code: a 403 stays a 403, wrong credentials stay wrong credentials.
async function withSession<T>(run: (token: string | null) => Promise<T>): Promise<T> {
  let token = handlers.getAccessToken();
  // Opened without network: there is no access token yet, get one now that we may be online.
  if (!token) token = await handlers.refreshAccessToken();
  if (!token) throw sessionEnded();
  try {
    return await run(token);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err;
    if (err.code !== 'TOKEN_EXPIRED') {
      handlers.onAccountRefused?.(err);
      throw err;
    }
    // Another request may have refreshed while this one was on its way: use that token, do not refresh again.
    const newer = handlers.getAccessToken();
    const fresh = newer && newer !== token ? newer : await handlers.refreshAccessToken();
    if (!fresh) throw sessionEnded();
    return run(fresh);
  }
}
export const setTokenHandlers = (h: TokenHandlers) => {
  handlers = h;
};

type Options = { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown; auth?: boolean; headers?: Record<string, string> };

// A read that gets no answer in this time fails with a message and a way to retry, instead of leaving its screen on
// "Loading" for good. Writes and uploads are not cut off: they may take longer and must not be sent twice.
const READ_TIMEOUT_MS = 30000;

async function send<T>(path: string, { method = 'GET', body, auth = true, headers = {} }: Options, token: string | null): Promise<T> {
  let res: Response;
  const stop = method === 'GET' ? new AbortController() : null;
  const timer = stop ? setTimeout(() => stop.abort(), READ_TIMEOUT_MS) : null;
  try {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    res = await fetch(`${env.apiUrl}${path}`, {
      method,
      headers: {
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      signal: stop?.signal,
    });
  } catch {
    if (timer) clearTimeout(timer);
    if (stop?.signal.aborted) throw new ApiError('The server is taking too long to answer. Please try again.', 0, 'TIMEOUT');
    netStore.set({ online: false });
    throw new ApiError('Cannot reach the server. Check your internet connection.', 0, 'NETWORK_ERROR');
  }
  netStore.set({ online: true });
  const json = await res.json().catch(() => null);
  if (timer) clearTimeout(timer);
  if (!res.ok || !json?.success) {
    const err = json?.error ?? {};
    throw new ApiError(err.message ?? 'Something went wrong', res.status, err.code ?? 'UNKNOWN', err.details ?? []);
  }
  return json.data as T;
}

export const CACHE_PREFIX = 'opexa.cache:';

// Screen data reopened within FRESH_MS is shown at once from memory while a fresh copy loads in
// the background, and identical GETs running at the same time share one request. Any write (and
// sign-out) empties it, so saved changes show at once.
const FRESH_MS = 15000;
const recent = new Map<string, { at: number; data: unknown }>();
const inFlight = new Map<string, Promise<unknown>>();
export const clearApiMemory = () => { recent.clear(); inFlight.clear(); };

// A copy kept on this device carries the time it was fetched, so one fetched before the last change made here
// is never shown as the "last seen" answer (it still serves as the offline copy).
type Saved<T> = { savedAt: number; data: T };
const LAST_WRITE_KEY = 'opexa.lastWriteAt';
let lastWriteAt = 0;
const lastWriteLoaded = localStore.get<number>(LAST_WRITE_KEY).then((t) => { lastWriteAt = Math.max(lastWriteAt, t ?? 0); });
const noteWrite = () => { clearApiMemory(); lastWriteAt = Date.now(); void localStore.set(LAST_WRITE_KEY, lastWriteAt); };
const unwrap = <T>(v: Saved<T> | T | null): { data: T; savedAt: number } | null =>
  v === null ? null : typeof v === 'object' && v !== null && 'savedAt' in v && 'data' in v ? (v as Saved<T>) : { data: v as T, savedAt: 0 };

// How the GETs started inside cached() answer: 'saved' = only from the copy on this device, 'fresh' = always the server.
let mode: 'saved' | 'fresh' | null = null;

async function savedCopy<T>(path: string): Promise<T> {
  const hit = recent.get(path);
  if (hit) return hit.data as T;
  await lastWriteLoaded;
  const saved = unwrap(await localStore.get<Saved<T> | T>(CACHE_PREFIX + path));
  if (!saved || saved.savedAt <= lastWriteAt) throw new ApiError('Nothing saved yet', 0, 'NO_SAVED_COPY');
  return saved.data;
}

/**
 * Shows what this person last saw at once, then the server's answer: `onData` is called with the saved copy (when
 * there is one that is not older than the last change made on this device) and again with the fresh answer.
 * `call` is the usual API function, e.g. `cached(() => projectApi.list(), setProjects)`; its first request is the one
 * answered from the saved copy. The top bar shows "Updating" until the fresh answer is in.
 * Not for stock, balances, approvals to act on, or money to be paid: those screens wait for the server.
 */
export function cached<T>(call: () => Promise<T>, onData: (data: T) => void): Promise<T> {
  let done = false;
  const ask = (m: 'saved' | 'fresh') => { mode = m; try { return call(); } finally { mode = null; } };
  ask('saved').then((d) => { if (!done) onData(d); }, () => undefined);
  netStore.set({ refreshing: netStore.get().refreshing + 1 });
  return ask('fresh')
    .then((d) => { done = true; onData(d); return d; })
    .finally(() => netStore.set({ refreshing: Math.max(0, netStore.get().refreshing - 1) }));
}

function fetchShared<T>(path: string, options: Options): Promise<T> {
  const pending = inFlight.get(path);
  if (pending) return pending as Promise<T>;
  const p = load<T>(path, options)
    .then((data) => { if (inFlight.get(path) === p) recent.set(path, { at: Date.now(), data }); return data; })
    .finally(() => { if (inFlight.get(path) === p) inFlight.delete(path); });
  inFlight.set(path, p);
  return p;
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  // Signing in and confirming the session change no records, so the saved copies stay usable after them.
  if ((options.method ?? 'GET') !== 'GET') { if (path.startsWith('/auth/')) clearApiMemory(); else noteWrite(); return load<T>(path, options); }
  const asked = mode;
  if (asked === 'saved') return savedCopy<T>(path);
  const hit = recent.get(path);
  if (asked !== 'fresh' && hit && Date.now() - hit.at < FRESH_MS) {
    fetchShared<T>(path, options).catch(() => undefined); // refresh in the background
    return hit.data as T;
  }
  return fetchShared<T>(path, options);
}

async function load<T>(path: string, options: Options): Promise<T> {
  const auth = options.auth ?? true;
  const cacheable = auth && (options.method ?? 'GET') === 'GET';
  try {
    const data = auth ? await withSession((token) => send<T>(path, options, token)) : await send<T>(path, options, null);
    if (cacheable) {
      localStore.set(CACHE_PREFIX + path, { savedAt: Date.now(), data } satisfies Saved<T>);
      netStore.set({ showingSaved: false });
    }
    return data;
  } catch (err) {
    if (cacheable && err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT')) {
      const saved = unwrap(await localStore.get<Saved<T> | T>(CACHE_PREFIX + path));
      if (saved) {
        netStore.set({ showingSaved: true });
        return saved.data;
      }
    }
    throw err;
  }
}

// Downloads a file the API returns (e.g. an Excel template) and returns it as a Blob.
export async function apiBlob(path: string): Promise<Blob> {
  const go = async (token: string | null) => {
    let res: Response;
    try {
      res = await fetch(`${env.apiUrl}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    } catch {
      throw new ApiError('Cannot reach the server. Check your internet connection.', 0, 'NETWORK_ERROR');
    }
    if (res.status === 401 || res.status === 403) {
      const err = (await res.json().catch(() => null))?.error ?? {};
      throw new ApiError(err.message ?? 'Download failed', res.status, err.code ?? 'DOWNLOAD_FAILED');
    }
    if (!res.ok) throw new ApiError('Download failed', res.status, 'DOWNLOAD_FAILED');
    return res.blob();
  };
  return withSession(go);
}
