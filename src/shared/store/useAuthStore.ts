import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setTokenHandlers } from '../api/apiClient';
import { kvStore } from '../offline/kvStore';
import { registerForPush, unregisterPush } from '../push/push';
import { localStore } from '../offline/localStore';
import { CACHE_PREFIX, ApiError, clearApiMemory } from '../api/apiClient';
import { setOutboxUser } from '../offline/outbox';

const ME_KEY = 'opexa.me'; // last signed-in profile, so the app opens without network
import { authApi } from '../../modules/auth/api/authApi';
import type { AuthResponse, Organization, SignInInput, User } from '../../modules/auth/types';

const REFRESH_KEY = 'opexa.refreshToken';
const ENDED = 'Your session has ended. Please sign in again.';
const SIGNED_OUT = 'You have been signed out. Please sign in again.';

// Browser tabs share one stored refresh token, and using it replaces it. One tab at a time may do that, so a second
// tab always sends the token the first one just stored. Phones and browsers without Web Locks run it directly; the
// server also accepts a token for a minute after it was replaced.
type Locks = { request: <T>(name: string, run: () => Promise<T>) => Promise<T> };
const oneTabAtATime = <T,>(run: () => Promise<T>): Promise<T> => {
  const locks = (globalThis as { navigator?: { locks?: Locks } }).navigator?.locks;
  return locks ? locks.request('opexa.auth.refresh', run) : run();
};
// Who the saved screens were fetched for: the person, the company and what they are allowed to see.
const accessKey = (u: User) => JSON.stringify([u.id, u.organizationId, u.role, [...(u.permissions ?? [])].sort()]);

type Status = 'loading' | 'signedOut' | 'signedIn';

type AuthState = {
  status: Status;
  isSignedIn: boolean;
  user: User | null;
  organization: Organization | null;
  // Why the person was signed out without asking (session ended, account deactivated); shown on the sign-in screen.
  notice: string;
  signIn: (input: SignInInput) => Promise<void>;
  signOut: () => Promise<void>;
  setCurrentUser: (user: User) => void;
  // After a password change the server signs every device out and hands this one a new session.
  setSession: (tokens: { accessToken: string; refreshToken: string }, user: User) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const accessToken = useRef<string | null>(null);
  const refreshing = useRef<Promise<string | null> | null>(null);
  const [notice, setNotice] = useState('');
  const signedIn = useRef(false);

  // `refused` is the refresh token the server turned down: the stored one is removed only while it is still that
  // token, so a newer one saved by another tab stays.
  const clear = useCallback(async (why = '', refused?: string) => {
    clearApiMemory();
    accessToken.current = null;
    signedIn.current = false;
    setUser(null);
    setOrganization(null);
    setNotice(why);
    setStatus('signedOut');
    if (!refused || (await kvStore.get(REFRESH_KEY)) === refused) await kvStore.remove(REFRESH_KEY);
    await localStore.remove(ME_KEY);
    await localStore.removeByPrefix(CACHE_PREFIX); // saved screens belong to the person who signed out
    await setOutboxUser(null);
  }, []);

  const apply = useCallback(async (res: AuthResponse) => {
    // Saved screens belong to one person with one set of rights: a different person, company, role or permission
    // list (also a change made by the admin since the last visit) starts with none.
    const before = await localStore.get<{ user: User }>(ME_KEY);
    if (before && accessKey(before.user) !== accessKey(res.user)) {
      clearApiMemory();
      await localStore.removeByPrefix(CACHE_PREFIX);
    }
    // Both tokens change together: the next request already carries the new access token.
    accessToken.current = res.accessToken;
    signedIn.current = true;
    await kvStore.set(REFRESH_KEY, res.refreshToken);
    setNotice('');
    setUser(res.user);
    setOrganization(res.organization);
    setStatus('signedIn');
    await localStore.set(ME_KEY, { user: res.user, organization: res.organization });
    await setOutboxUser(res.user.id);
  }, []);

  // One refresh at a time in this tab, however many requests expire together, and one tab at a time in the browser.
  // Gives null once the person is signed out. Throws when the server could not be asked or did not answer the
  // question (no network, 5xx, too many requests): that says nothing about the session, so it is kept.
  const refreshAccessToken = useCallback(() => {
    refreshing.current ??= oneTabAtATime(async () => {
      let stored = await kvStore.get(REFRESH_KEY);
      if (!stored) {
        // Signed out in another tab, or the browser's storage was emptied.
        if (signedIn.current) await clear(SIGNED_OUT);
        return null;
      }
      for (let again = false; ; again = true) {
        try {
          const res = await authApi.refresh(stored);
          await apply(res);
          return res.accessToken;
        } catch (e) {
          if (!(e instanceof ApiError && (e.status === 401 || e.status === 403))) throw e;
          // Another tab replaced the token while this one was asking: the session is alive, use the new token once.
          const latest = await kvStore.get(REFRESH_KEY);
          if (!again && latest && latest !== stored) { stored = latest; continue; }
          // A first visit with a leftover token is not told anything; a person who was working is told why.
          await clear(!signedIn.current ? '' : e.code === 'ACCOUNT_DISABLED' || e.code === 'ORG_DISABLED' ? e.message : ENDED, stored);
          return null;
        }
      }
    }).finally(() => { refreshing.current = null; });
    return refreshing.current;
  }, [apply, clear]);

  useEffect(() => {
    setTokenHandlers({
      getAccessToken: () => accessToken.current,
      refreshAccessToken,
      // A signed request answered "this account may not sign in" (deactivated or deleted): nothing to refresh.
      onAccountRefused: (e) => { if (signedIn.current) void clear(e.code === 'ACCOUNT_DISABLED' ? e.message : ENDED); },
    });
  }, [refreshAccessToken, clear]);

  // Signing out in one tab signs the others out at once (web only: the stored token is shared between tabs).
  useEffect(() => {
    const target = globalThis as { addEventListener?: (t: string, f: (e: { key: string | null; newValue: string | null }) => void) => void; removeEventListener?: (t: string, f: (e: { key: string | null; newValue: string | null }) => void) => void };
    const onStorage = (e: { key: string | null; newValue: string | null }) => { if (e.key === REFRESH_KEY && e.newValue === null && signedIn.current) void clear(SIGNED_OUT); };
    target.addEventListener?.('storage', onStorage);
    return () => target.removeEventListener?.('storage', onStorage);
  }, [clear]);

  // On app start: restore the saved session if there is one.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // A device that still holds a session opens at once with the saved profile; the server confirms the session
      // in the background (requests wait for it) and signs the person out if it has ended. Works offline too.
      const saved = await localStore.get<{ user: User; organization: AuthResponse['organization'] }>(ME_KEY);
      const known = Boolean(saved && (await kvStore.get(REFRESH_KEY)));
      if (cancelled) return;
      if (saved && known) {
        setUser(saved.user);
        setOrganization(saved.organization);
        signedIn.current = true;
        setStatus('signedIn');
        await setOutboxUser(saved.user.id);
      }
      // The server could not be reached: a known session stays open on its saved profile and is confirmed by the
      // first request that gets through.
      const token = await refreshAccessToken().catch(() => null);
      if (!cancelled && !token && !known) setStatus('signedOut');
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshAccessToken]);

  const signIn = useCallback(async (input: SignInInput) => apply(await authApi.signIn(input)), [apply]);
  const signOut = useCallback(async () => {
    await unregisterPush(); // needs the session, so before revoking it
    const stored = await kvStore.get(REFRESH_KEY);
    if (stored) await authApi.signOut(stored).catch(() => undefined);
    await clear();
  }, [clear]);

  // Register this phone for push once signed in (no-op on the web).
  const userId = user?.id;
  useEffect(() => {
    if (status === 'signedIn' && userId) registerForPush();
  }, [status, userId]);

  const setCurrentUser = useCallback((u: User) => setUser(u), []);
  const setSession = useCallback(async (tokens: { accessToken: string; refreshToken: string }, u: User) => {
    accessToken.current = tokens.accessToken;
    signedIn.current = true;
    await kvStore.set(REFRESH_KEY, tokens.refreshToken);
    setUser(u);
    await localStore.set(ME_KEY, { user: u, organization });
  }, [organization]);

  const value = useMemo(
    () => ({ status, isSignedIn: status === 'signedIn', user, organization, notice, signIn, signOut, setCurrentUser, setSession }),
    [status, user, organization, notice, signIn, signOut, setCurrentUser, setSession],
  );
  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
