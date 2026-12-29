import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { ApiError, cached } from '../../shared/api/apiClient';
import { colors, radius, spacing } from '../../shared/designSystem';
import type { useRowPage } from '../../shared/hooks/useRowPage';

// The row of a sheet that has its own page (see useRowPage).
export type RowPage = ReturnType<typeof useRowPage>;

export const errText = (e: unknown) => (e instanceof ApiError ? (e.details.length ? `${e.message.replace(/[.:]\s*$/, '')}: ${e.details.map((d) => d.message).join('; ')}` : e.message) : 'Something went wrong');

// Load on mount / when deps change; reload() after an action.
// Only the newest request counts: a slow answer to an earlier search or filter is dropped.
// saved: show what was last seen while the server answers (see cached()). Never for stock, balances or approvals.
export function useData<T>(fn: () => Promise<T>, { saved = false }: { saved?: boolean } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const newest = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++newest.current;
    setError('');
    try { const d = await fn(); if (mine === newest.current) setData(d); } catch (e) { if (mine === newest.current) setError(errText(e)); }
  }, [fn]);
  useEffect(() => {
    if (!saved) { void reload(); return undefined; }
    let live = true;
    setError('');
    cached(fn, (d) => { if (live) setData(d); }).catch((e) => { if (live) setError(errText(e)); });
    return () => { live = false; };
  }, [reload, fn, saved]);
  return { data, error, reload };
}

// Runs an action, reporting its error; returns true on success.
export function useAction(onDone: () => void) {
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setProblem('');
    try { await fn(); onDone(); return true; } catch (e) { setProblem(errText(e)); return false; } finally { setBusy(''); }
  };
  return { busy, problem, run, setProblem };
}

export const s = StyleSheet.create({
  list: { gap: 12 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 6, backgroundColor: colors.surface },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  title: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  number: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.primary },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  warn: { fontSize: 14, lineHeight: 19, color: '#8A3F0C', fontWeight: '600' },
  danger: { fontSize: 14, lineHeight: 19, color: colors.danger, fontWeight: '600' },
  cell: { flexGrow: 1, flexBasis: 160 },
  self: { alignSelf: 'flex-start' },
  form: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 18, gap: 14, backgroundColor: colors.surface },
});
