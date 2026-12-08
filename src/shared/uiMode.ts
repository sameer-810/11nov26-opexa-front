import { useEffect, useSyncExternalStore } from 'react';
import type { User } from '../modules/auth/types';
import { kvStore } from './offline/kvStore';
import { useAuth } from './store/useAuthStore';

// Simple Mode: a guided, one-task-at-a-time app for site staff. Advanced Mode: the full screens.
// The mode only changes what the app shows first; every action is still checked by the server's permissions.
export type UiMode = 'simple' | 'advanced';

// Office and management roles start in Advanced Mode; site roles (engineer, supervisor, staff, worker,
// contractor) start in Simple Mode. Anyone may switch: Advanced shows only what their permissions allow.
const ADVANCED_ROLES = new Set(['owner', 'admin', 'director', 'hod', 'project_manager', 'purchaser', 'accounts', 'hr', 'service_head', 'store_incharge']);

let forced: UiMode | null = null;

export const defaultUiMode = (user: Pick<User, 'role'> | null | undefined): UiMode => forced ?? (user && ADVANCED_ROLES.has(user.role) ? 'advanced' : 'simple');

const key = (userId: string) => `opexa.uiMode.${userId}`;
let state: { userId: string | null; mode: UiMode | null } = { userId: null, mode: null };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Makes every user start in one mode (null: back to the role rule) and forgets cached choices.
// Used by the test suite, and available for a build that should open in Advanced Mode for everyone.
export function forceDefaultUiMode(mode: UiMode | null) {
  forced = mode;
  state = { userId: null, mode: null };
  emit();
}

async function load(userId: string) {
  const saved = await kvStore.get(key(userId));
  if (state.userId !== userId) return;
  state = { userId, mode: saved === 'simple' || saved === 'advanced' ? saved : null };
  emit();
}

export async function setUiMode(userId: string, mode: UiMode) {
  state = { userId, mode };
  emit();
  await kvStore.set(key(userId), mode);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// The mode for the signed-in user: their saved choice, else the default for their role.
export function useUiMode(user: User | null | undefined): UiMode {
  const snapshot = useSyncExternalStore(subscribe, () => state);
  const userId = user?.id ?? null;
  useEffect(() => {
    if (userId && state.userId !== userId) {
      state = { userId, mode: null };
      load(userId);
    }
  }, [userId]);
  return snapshot.userId === userId && snapshot.mode ? snapshot.mode : defaultUiMode(user);
}

// True when the signed-in user sees Simple Mode: screens shared by both modes use it to show the simpler layout.
export const useIsSimple = () => useUiMode(useAuth().user) === 'simple';
