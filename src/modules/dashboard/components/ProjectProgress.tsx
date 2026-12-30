import { useCallback, useLayoutEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { api, cached } from '../../../shared/api/apiClient';
import { colors, glass, palette, radius } from '../../../shared/designSystem';
import { brandName, formatShortMoney } from '../../../shared/format';
import { lit } from '../../../shared/ui/Glass';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Button } from '../../../shared/ui/Button';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';

export type StepKey = 'boq' | 'material' | 'site' | 'billing' | 'handover';
export type ProjectStep = {
  id: string; code: string; name: string; clientName: string; step: StepKey; fixedPct: number; items: number; boqValue?: number;
  approval: { number: string; status: 'pending' | 'approved' | 'rejected' | 'sent_back'; waiting: number } | null;
};
export const progressApi = { list: () => api<ProjectStep[]>('/dashboard/progress') };
export const STEPS: { key: StepKey; label: string }[] = [
  { key: 'boq', label: 'BOQ' }, { key: 'material', label: 'Material' }, { key: 'site', label: 'Site Work' }, { key: 'billing', label: 'Billing' }, { key: 'handover', label: 'Handover' },
];
const APPROVAL = { pending: ['Waiting For Approval', 'warning'], approved: ['Approved', 'success'], rejected: ['Rejected', 'danger'], sent_back: ['Sent Back', 'warning'] } as const;
export const ApprovalChip = ({ status }: { status: keyof typeof APPROVAL }) => <StatusChip label={APPROVAL[status][0]} tone={APPROVAL[status][1]} />;

// The five steps as one line: blue is done, the orange ring is where the project is now, grey is still to come.
export function StepLine({ step, notes }: { step: StepKey; notes?: Partial<Record<StepKey, string>> }) {
  const at = STEPS.findIndex((s) => s.key === step);
  const narrow = useWindowDimensions().width < 700; // a phone has room for the names only; the note is for the step now
  const now = STEPS[at];
  return (
    <View>
    <View accessibilityRole="image" accessibilityLabel={`Step ${at + 1} of ${STEPS.length}: ${STEPS[at]?.label ?? ''}`} style={styles.line}>
      {STEPS.map((s, i) => (
        <View key={s.key} style={i < STEPS.length - 1 ? styles.leg : notes ? (narrow ? styles.legEnd : styles.legLast) : null}>
          <View style={styles.legRow}>
            <View style={[styles.dot, i < at && styles.dotDone, i === at && styles.dotNow]} />
            {i < STEPS.length - 1 ? <View style={[styles.bar, i < at && styles.barDone]} /> : null}
          </View>
          {notes ? <View style={styles.legText}><Text style={[styles.stepName, narrow && styles.stepNarrow]}>{s.label}</Text>{notes[s.key] && !narrow ? <Text style={styles.small}>{notes[s.key]}</Text> : null}</View> : null}
        </View>
      ))}
    </View>
    {narrow && now && notes?.[now.key] ? <Text style={styles.nowNote}>Now: {now.label}, {notes[now.key]}</Text> : null}
    </View>
  );
}

type Row = Omit<ProjectStep, 'step' | 'fixedPct' | 'items'> & { step?: StepKey; fixedPct?: number; closed: boolean };

// Every project with the step it is on and its latest approval. Press one to open it. The projects come from the project
// list, so a project is never missing here; closed ones are shown when asked for.
// onReady: the block has its size, so what stands under it can be shown without being pushed down.
export function ProjectProgress({ onOpen, manage, onReady }: { onOpen: (id: string) => void; manage?: boolean; onReady?: () => void }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [steps, setSteps] = useState<ProjectStep[]>([]);
  const [error, setError] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const wide = useWindowDimensions().width >= 900;
  const load = useCallback(() => {
    setError(false);
    cached(() => projectApi.list(), setProjects).catch(() => setError(true));
    cached(() => progressApi.list(), (r) => setSteps(Array.isArray(r) ? r : [])).catch(() => undefined);
  }, []);
  useFocusEffect(load);
  const ready = Boolean(projects) || error;
  useLayoutEffect(() => { if (ready) onReady?.(); }, [ready, onReady]);
  if (error && !projects) return <ErrorState message="Could not load projects" onRetry={load} />;
  if (!projects) return <Skeleton kind="cards" />;
  if (!projects.length) return <EmptyState title="No projects yet" body={manage ? 'Create a project and load its client work order (BOQ).' : 'You have not been assigned to a project yet.'} />;
  const all: Row[] = projects.map((p) => {
    const now = steps.find((x) => x.id === p.id);
    return { id: p.id, code: p.code, name: p.name, clientName: p.clientName, boqValue: now?.boqValue ?? p.boqValue, approval: now?.approval ?? null, step: now?.step, fixedPct: now?.fixedPct, closed: p.status === 'closed' };
  });
  const closed = all.filter((p) => p.closed).length;
  const rows = all.filter((p) => showClosed || !p.closed);
  const more = closed ? <Button title={showClosed ? 'Hide closed projects' : `Show ${closed} closed project${closed === 1 ? '' : 's'}`} variant="ghost" onPress={() => setShowClosed((x) => !x)} testID="show-closed" /> : null;
  const facts = (p: Row) => [p.boqValue === undefined ? brandName(p.clientName) : formatShortMoney(p.boqValue), p.fixedPct === undefined ? '' : `${p.fixedPct}% fixed`].filter(Boolean).join(', ');
  const approval = (p: Row) => (p.closed ? <Text style={styles.small}>Closed</Text> : (p.approval ? <><Text style={styles.approval} numberOfLines={1}>{p.approval.number}{p.approval.waiting > 1 ? ` and ${p.approval.waiting - 1} more` : ''}</Text><ApprovalChip status={p.approval.status} /></> : <Text style={styles.small}>Nothing sent for approval</Text>));
  if (!wide) {
    return (
      <View style={styles.cards} testID="project-progress">
        {rows.map((p) => (
          <Pressable key={p.id} onPress={() => onOpen(p.id)} accessibilityRole="link" style={(s) => [styles.card, lit(s) && styles.lit]} testID={`project-${p.code}`}>
            <View style={styles.between}><Text style={[styles.name, styles.flex]} numberOfLines={1}>{brandName(p.name)}</Text><Text style={styles.small}>{STEPS.find((s) => s.key === p.step)?.label}</Text></View>
            {p.step ? <StepLine step={p.step} /> : null}
            <View style={styles.between}>{approval(p)}</View>
          </Pressable>
        ))}
        {more}
      </View>
    );
  }
  return (
    <View style={styles.cards}>
    <View style={styles.table} testID="project-progress">
      <View style={[styles.row, styles.head]}>
        <Text style={[styles.th, styles.project]}>Project</Text>
        <View style={styles.steps}>{STEPS.map((s, i) => <Text key={s.key} style={[styles.th, i < STEPS.length - 1 && styles.flex]}>{s.label}</Text>)}</View>
        <Text style={[styles.th, styles.status]}>Approval Status</Text>
      </View>
      {rows.map((p) => (
        <Pressable key={p.id} onPress={() => onOpen(p.id)} accessibilityRole="link" style={(s) => [styles.row, lit(s) && styles.lit]} testID={`project-${p.code}`}>
          <View style={styles.project}><Text style={styles.name} numberOfLines={1}>{brandName(p.name)}</Text><Text style={styles.small} numberOfLines={1}>{facts(p)}</Text></View>
          <View style={styles.steps}><View style={styles.flex}>{p.step ? <StepLine step={p.step} /> : null}</View><View style={styles.stepsEnd} /></View>
          <View style={[styles.status, styles.between]}>{approval(p)}</View>
        </Pressable>
      ))}
    </View>
    {more ? <View style={styles.more}>{more}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'flex-start', width: '100%' },
  leg: { flex: 1 },
  legLast: { minWidth: 84 },
  legEnd: { minWidth: 58 },
  stepNarrow: { fontSize: 12.5 },
  nowNote: { fontSize: 14, color: colors.text, marginTop: 10 },
  legRow: { flexDirection: 'row', alignItems: 'center' },
  legText: { marginTop: 7, paddingRight: 8 },
  stepName: { fontSize: 15, fontWeight: '600', color: colors.text },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 5, borderColor: '#D3DAE6', backgroundColor: colors.surface },
  dotDone: { backgroundColor: palette.blue, borderColor: palette.blue },
  dotNow: { borderColor: palette.orange },
  bar: { flex: 1, height: 5, backgroundColor: '#DDE3ED' },
  barDone: { backgroundColor: palette.blue },
  table: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 20, minHeight: 70, paddingHorizontal: 20, paddingVertical: 9, borderTopWidth: 1, borderColor: glass.line },
  head: { minHeight: 46, borderTopWidth: 0 },
  th: { fontSize: 15, fontWeight: '500', color: '#3C4A63' },
  project: { flex: 1, minWidth: 180 },
  steps: { flex: 1.5, flexDirection: 'row', maxWidth: 420 },
  stepsEnd: { width: 45 },
  status: { flex: 0.9, minWidth: 230 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  approval: { flexShrink: 1, fontSize: 14.5, fontWeight: '500', color: colors.text },
  small: { fontSize: 14, color: colors.textMuted },
  lit: { backgroundColor: colors.primarySoft },
  cards: { gap: 10 },
  more: { alignItems: 'flex-start' },
  card: { gap: 10, padding: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
});
