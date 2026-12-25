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
  // Gets a new access token using the stored refresh token. Returns null if the session is over.
  refreshAccessToken: () => Promise<string | null>;
};

let handlers: TokenHandlers = { getAccessToken: () => null, refreshAccessToken: async () => null };
export const setTokenHandlers = (h: TokenHandlers) => {
  handlers = h;
};

type Options = { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown; auth?: boolean; headers?: Record<string, string> };

async function send<T>(path: string, { method = 'GET', body, auth = true, headers = {} }: Options, token: string | null): Promise<T> {
  let res: Response;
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
    });
  } catch {
    netStore.set({ online: false });
    throw new ApiError('Cannot reach the server. Check your internet connection.', 0, 'NETWORK_ERROR');
  }
  netStore.set({ online: true });
  const json = await res.json().catch(() => null);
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
    let data: T;
    let token = auth ? handlers.getAccessToken() : null;
    // Started offline: there is no access token yet, get one now that we may be online.
    if (auth && !token) token = await handlers.refreshAccessToken();
    try {
      data = await send<T>(path, options, token);
    } catch (err) {
      if (auth && err instanceof ApiError && err.status === 401 && err.code === 'TOKEN_EXPIRED') {
        const fresh = await handlers.refreshAccessToken();
        if (!fresh) throw err;
        data = await send<T>(path, options, fresh);
      } else throw err;
    }
    if (cacheable) {
      localStore.set(CACHE_PREFIX + path, { savedAt: Date.now(), data } satisfies Saved<T>);
      netStore.set({ showingSaved: false });
    }
    return data;
  } catch (err) {
    if (cacheable && err instanceof ApiError && err.code === 'NETWORK_ERROR') {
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
    if (res.status === 401) throw new ApiError('Session expired', 401, 'TOKEN_EXPIRED');
    if (!res.ok) throw new ApiError('Download failed', res.status, 'DOWNLOAD_FAILED');
    return res.blob();
  };
  try {
    return await go(handlers.getAccessToken());
  } catch (err) {
    if (err instanceof ApiError && err.code === 'TOKEN_EXPIRED') {
      const fresh = await handlers.refreshAccessToken();
      if (fresh) return go(fresh);
    }
    throw err;
  }
}
