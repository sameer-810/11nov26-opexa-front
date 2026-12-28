import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDateTime } from '../../../shared/format';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { requisitionApi } from '../api/requisitionApi';
import type { Requisition, TimelineEvent } from '../types';
import { ROLE_LABEL } from '../../team/types';
import type { Role } from '../../auth/types';

const LABEL: Record<TimelineEvent['type'], string> = {
  created: 'Request raised',
  submitted: 'Sent for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  sent_back: 'Sent back for changes',
  resubmitted: 'Changed and resubmitted',
  skipped: 'Approval level skipped',
  cancelled: 'Cancelled',
  ordered: 'Purchase order raised',
  dispatched: 'Dispatched by supplier',
  received: 'Received at site',
  issued: 'Given to contractor',
  challan: 'Material received · delivery challan',
  challan_cancelled: 'Delivery challan cancelled',
};
const TONE: Partial<Record<TimelineEvent['type'], string>> = { approved: colors.success, received: colors.success, issued: colors.success, challan: colors.success, challan_cancelled: colors.danger, rejected: colors.danger, cancelled: colors.danger, sent_back: '#B45309' };
const role = (r: string | null | undefined) => (r ? ROLE_LABEL[r as Role] ?? r.replace(/_/g, ' ') : '');

type Stage = { key: string; label: string; state: 'done' | 'now' | 'stopped' | 'todo'; note: string; last?: TimelineEvent; refs: string[] };

// The request's journey from the events already recorded on it: raised, approved, ordered, sent by the supplier,
// received. Nothing is created here; a stage with no record yet simply reads "Not yet".
export function lifecycleOf(events: TimelineEvent[], status?: Requisition['status']): Stage[] {
  const of = (...types: TimelineEvent['type'][]) => events.filter((e) => types.includes(e.type));
  const cancelled = new Set(of('challan_cancelled').map((e) => e.challanId));
  const stopped = status === 'rejected' || status === 'cancelled';
  const approvals = of('approved');
  const approved = status ? status === 'open' : approvals.length > 0 && !of('rejected', 'cancelled').length;
  const groups: [string, string, TimelineEvent[], boolean][] = [
    ['created', 'Material Request created', of('created'), true],
    ['approved', 'Approval completed', approved ? approvals : stopped ? of('rejected', 'cancelled') : [], approved],
    ['ordered', 'Purchase Order created', of('ordered'), of('ordered').length > 0],
    ['dispatched', 'Supplier delivery recorded', of('dispatched'), of('dispatched').length > 0],
    ['received', 'Material received', [...of('received'), ...of('challan').filter((e) => !cancelled.has(e.challanId))], of('received').length > 0 || of('challan').some((e) => !cancelled.has(e.challanId))],
  ];
  let open = !stopped; // the first stage not done yet is the one in progress
  return groups.map(([key, label, list, done]) => {
    const state: Stage['state'] = done ? 'done' : key === 'approved' && stopped ? 'stopped' : open && (key !== 'approved' || status !== 'draft') ? 'now' : 'todo';
    if (!done) open = false;
    const note = state === 'stopped' ? (status === 'cancelled' ? 'Cancelled' : 'Rejected')
      : state === 'done' ? (list.length > 1 ? `${list.length} records` : 'Done')
        : state === 'now' ? (key === 'approved' ? 'Waiting for approval' : 'In progress') : 'Not yet';
    return { key, label, state, note, last: list[list.length - 1], refs: key === 'created' || key === 'approved' ? [] : list.map((e) => e.comment).filter(Boolean).slice(-3) };
  });
}
const STAGE_TONE = { done: colors.success, now: colors.warning, stopped: colors.danger, todo: colors.border } as const;

// Who did what and when on a material request, oldest first. `version` reloads it after a change.
export function RequisitionTimeline({ requisitionId, version, status }: { requisitionId: string; version: string; status?: Requisition['status'] }) {
  const [events, setEvents] = useState<TimelineEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    requisitionApi.timeline(requisitionId).then((e) => { if (live) setEvents(e); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [requisitionId, version]);

  if (failed) return <Text style={styles.muted}>History could not be loaded.</Text>;
  if (!events) return null;
  const stages = lifecycleOf(events, status);
  return (
    <>
    <View style={styles.box} testID="req-lifecycle">
      <Text style={styles.title}>Where this request is</Text>
      {stages.map((s, i) => (
        <View key={s.key} style={styles.event} testID={`req-stage-${s.key}`} accessibilityLabel={`${s.label}: ${s.note}`}>
          <View style={styles.rail}>
            <View style={[styles.stageDot, { borderColor: STAGE_TONE[s.state] }, s.state === 'done' && { backgroundColor: colors.success }]}>{s.state === 'done' ? <Text style={styles.tick}>✓</Text> : null}</View>
            {i < stages.length - 1 ? <View style={[styles.line, s.state === 'done' && { backgroundColor: colors.success }]} /> : null}
          </View>
          <View style={[styles.flex, styles.stageBody]}>
            <Text style={[styles.what, s.state === 'todo' && styles.todo]}>{s.label}</Text>
            <Text style={[styles.muted, s.state === 'now' && styles.now, s.state === 'stopped' && styles.stopped]}>
              {[s.note, s.last && s.state !== 'todo' ? formatDateTime(s.last.at) : null, s.last?.by && s.state !== 'todo' ? s.last.by.name : null].filter(Boolean).join(' · ')}
            </Text>
            {s.refs.map((r, n) => <Text key={`${r}-${n}`} style={styles.comment}>{r}</Text>)}
          </View>
        </View>
      ))}
      <Text style={styles.muted}>Who took the material is shown above, issue by issue, and in the Project Store.</Text>
    </View>
    <View style={styles.box} testID="req-timeline">
      <Text style={styles.title}>Full history</Text>
      {events.map((e, i) => (
        <View key={`${e.type}-${i}`} style={styles.event} testID={`req-event-${i}`}>
          <View style={[styles.dot, { backgroundColor: TONE[e.type] ?? colors.primary }]} />
          <View style={styles.flex}>
            <Text style={styles.what}>
              {LABEL[e.type]}
              {e.level && e.type !== 'submitted' ? ` · level ${e.level}${e.levelRole ? ` (${role(e.levelRole)})` : ''}` : ''}
            </Text>
            <Text style={styles.muted}>{[e.by ? `${e.by.name}${e.by.role ? `, ${role(e.by.role)}` : ''}` : null, formatDateTime(e.at)].filter(Boolean).join(' · ')}</Text>
            {e.comment ? <Text style={styles.comment}>{e.comment}</Text> : null}
          </View>
        </View>
      ))}
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  rail: { alignItems: 'center', width: 22 },
  stageDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  tick: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  line: { flex: 1, width: 2, minHeight: 14, backgroundColor: colors.border, marginVertical: 2 },
  stageBody: { paddingBottom: spacing.sm },
  todo: { color: colors.textMuted, fontWeight: '600' },
  now: { color: colors.warning, fontWeight: '700' },
  stopped: { color: colors.danger, fontWeight: '700' },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  event: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  flex: { flex: 1, gap: 2 },
  what: { fontSize: 14, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  comment: { fontSize: 13, color: colors.text },
});
