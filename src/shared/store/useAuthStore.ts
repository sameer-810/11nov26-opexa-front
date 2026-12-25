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
// Who the saved screens were fetched for: the person, the company and what they are allowed to see.
const accessKey = (u: User) => JSON.stringify([u.id, u.organizationId, u.role, [...(u.permissions ?? [])].sort()]);

type Status = 'loading' | 'signedOut' | 'signedIn';

type AuthState = {
  status: Status;
  isSignedIn: boolean;
  user: User | null;
  organization: Organization | null;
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

  const clear = useCallback(async () => {
    clearApiMemory();
    accessToken.current = null;
    setUser(null);
    setOrganization(null);
    setStatus('signedOut');
    await kvStore.remove(REFRESH_KEY);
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
    accessToken.current = res.accessToken;
    await kvStore.set(REFRESH_KEY, res.refreshToken);
    setUser(res.user);
    setOrganization(res.organization);
    setStatus('signedIn');
    await localStore.set(ME_KEY, { user: res.user, organization: res.organization });
    await setOutboxUser(res.user.id);
  }, []);

  // One refresh at a time, even if several requests expire together.
  const refreshAccessToken = useCallback(() => {
    if (!refreshing.current) {
      refreshing.current = (async () => {
        const stored = await kvStore.get(REFRESH_KEY);
        if (!stored) return null;
        try {
          const res = await authApi.refresh(stored);
          await apply(res);
          return res.accessToken;
        } catch (e) {
          // No network is not "signed out": keep the session and try again later.
          if (!(e instanceof ApiError && e.code === 'NETWORK_ERROR')) await clear();
          return null;
        } finally {
          refreshing.current = null;
        }
      })();
    }
    return refreshing.current;
  }, [apply, clear]);

  useEffect(() => {
    setTokenHandlers({ getAccessToken: () => accessToken.current, refreshAccessToken });
  }, [refreshAccessToken]);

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
        setStatus('signedIn');
        await setOutboxUser(saved.user.id);
      }
      const token = await refreshAccessToken();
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
    await kvStore.set(REFRESH_KEY, tokens.refreshToken);
    setUser(u);
    await localStore.set(ME_KEY, { user: u, organization });
  }, [organization]);

  const value = useMemo(
    () => ({ status, isSignedIn: status === 'signedIn', user, organization, signIn, signOut, setCurrentUser, setSession }),
    [status, user, organization, signIn, signOut, setCurrentUser, setSession],
  );
  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
