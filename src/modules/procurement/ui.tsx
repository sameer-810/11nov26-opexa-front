import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { ApiError } from '../../shared/api/apiClient';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Lines, Panel } from '../../shared/ui/page';
import { colors, radius, spacing } from '../../shared/designSystem';
import { openPrint } from '../invoice/invoiceApi';
import { procurementApi } from './api/procurementApi';
import { requisitionApi } from '../requisition/api/requisitionApi';
import type { Requisition } from '../requisition/types';
import { label, type HistoryEntry, type Rfq } from './types';
import { formatDateTime } from '../../shared/format';
import { Skeleton } from '../../shared/ui/Skeleton';

export const errorText = (e: unknown, fallback = 'Something went wrong') => {
  if (!(e instanceof ApiError)) return fallback;
  return e.details.length ? `${e.message}: ${e.details.map((d) => d.message).join('; ')}` : e.message;
};

// Loads on focus and exposes reload (a slow answer to an earlier search is dropped); screens render <Loading/> until data or error arrives.
export function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const newest = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++newest.current;
    setError('');
    try { const d = await fn(); if (mine === newest.current) setData(d); } catch (e) { if (mine === newest.current) setError(errorText(e, 'Could not load')); }
  }, [fn]);
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  return { data, error, reload, setData };
}

export function Loading({ error, onRetry, loaded, kind }: { error: string; onRetry: () => void; loaded: boolean; kind?: 'list' | 'board' | 'record' }) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  return loaded ? null : <Skeleton kind={kind} />;
}

// A green line that says what was just done.
export const Done = ({ message, testID }: { message: string; testID?: string }) => <View style={styles.done} accessibilityRole="alert" testID={testID}><Text style={styles.doneText}>{message}</Text></View>;

// A titled white card of the approved design.
export const Section = ({ title, children, right, testID }: { title: string; children: ReactNode; right?: ReactNode; testID?: string }) => <Panel title={title} right={right} testID={testID}>{children}</Panel>;

export function History({ rows }: { rows?: HistoryEntry[] }) {
  if (!rows?.length) return null;
  return <Panel title="History"><Lines items={rows.map((h) => ({ label: label(h.action), sub: [h.detail, h.by].filter(Boolean).join(', '), value: formatDateTime(h.at) }))} /></Panel>;
}

// Quote requests with the number of the material request and the project they are for.
export async function rfqsWithNames(q: { status?: string } = {}, requests: Promise<Requisition[]> = requisitionApi.list()): Promise<Rfq[]> {
  const [rows, reqs] = await Promise.all([procurementApi.rfqs(q), requests.catch(() => [])]);
  return rows.map((r) => {
    const from = reqs.find((x) => x.id === r.requisitionId);
    return { ...r, requisitionNumber: r.requisitionNumber ?? from?.number, projectName: r.projectName ?? from?.projectName };
  });
}

export async function printDoc(kind: 'rfq' | 'comparison' | 'po', id: string) {
  const { url } = await procurementApi.printLink(kind, id);
  await openPrint(url);
}

// Opens the phone's own dialler.
export const callSupplier = (phone: string) => { void Linking.openURL(`tel:${phone.replace(/[^+\d]/g, '')}`); };

// Two lines in a cell of a table, for figures (right) and for something that needs care (bad).
export const TwoLines = ({ title, sub, right, bad }: { title: string; sub?: string; right?: boolean; bad?: boolean }) => (
  <View><Text style={[styles.text, right && styles.toRight]}>{title}</Text>{sub ? <Text style={[bad ? styles.danger : styles.muted, right && styles.toRight]}>{sub}</Text> : null}</View>
);

export const styles = StyleSheet.create({
  toRight: { textAlign: 'right' },
  sectionTitle: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text },
  half: { flexGrow: 1, flexBasis: 320 },
  pressed: { backgroundColor: colors.surfaceAlt },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  end: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'flex-end' },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 4 },
  title: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  number: { fontSize: 15, fontWeight: '800', color: colors.primary },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  cell: { flexGrow: 1, flexBasis: 140 },
  list: { gap: spacing.sm },
  done: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  doneText: { fontSize: 15, fontWeight: '600', color: '#065F46' },
  warn: { fontSize: 14, color: '#B45309' },
  danger: { fontSize: 14, color: colors.danger },
});
