import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDateTime } from '../../../shared/format';
import { colors, spacing } from '../../../shared/designSystem';
import { Panel, Steps } from '../../../shared/ui/page';
import { requisitionApi } from '../api/requisitionApi';
import { dayMonth } from '../stage';
import type { Requisition, TimelineEvent } from '../types';
import { ROLE_LABEL } from '../../team/types';
import type { Role } from '../../auth/types';

const LABEL: Record<TimelineEvent['type'], string> = {
  created: 'Asked', submitted: 'Sent for approval', approved: 'Approved', rejected: 'Rejected', sent_back: 'Sent back for changes', resubmitted: 'Changed and sent again', skipped: 'Approval step skipped', cancelled: 'Cancelled',
  ordered: 'Ordered', dispatched: 'Sent by the supplier', received: 'Reached the site', issued: 'Given to contractor', challan: 'Material received, challan made', challan_cancelled: 'Challan cancelled',
};
const TONE: Partial<Record<TimelineEvent['type'], string>> = { approved: colors.success, received: colors.success, issued: colors.success, challan: colors.success, challan_cancelled: colors.danger, rejected: colors.danger, cancelled: colors.danger, sent_back: '#B45309' };
const role = (r: string | null | undefined) => (r ? ROLE_LABEL[r as Role] ?? r.replace(/_/g, ' ') : '');

type Stage = { key: string; label: string; state: 'done' | 'now' | 'stopped' | 'todo'; note: string; last?: TimelineEvent; refs: string[] };

// The request's way from the events already recorded on it: asked, approved, bought or sent, on the way, at site.
// Nothing is made up here; a step with no record yet has no date.
export function lifecycleOf(events: TimelineEvent[], status?: Requisition['status']): Stage[] {
  const of = (...types: TimelineEvent['type'][]) => events.filter((e) => types.includes(e.type));
  const cancelled = new Set(of('challan_cancelled').map((e) => e.challanId));
  const stopped = status === 'rejected' || status === 'cancelled';
  const approvals = of('approved');
  const approved = status ? status === 'open' : approvals.length > 0 && !of('rejected', 'cancelled').length;
  const came = [...of('received'), ...of('challan').filter((e) => !cancelled.has(e.challanId))];
  const groups: [string, string, TimelineEvent[], boolean][] = [
    ['created', 'Asked', of('created'), true],
    ['approved', approved ? 'Approved' : stopped ? (status === 'cancelled' ? 'Cancelled' : 'Rejected') : 'Waiting For Approval', approved ? approvals : stopped ? of('rejected', 'cancelled') : [], approved],
    ['ordered', 'Buy Or Send', of('ordered'), of('ordered').length > 0],
    ['dispatched', 'On The Way', of('dispatched'), of('dispatched').length > 0],
    ['received', 'At Site', came, came.length > 0],
  ];
  const furthest = groups.reduce((n, g, i) => (g[3] ? i : n), 0);
  return groups.map(([key, label, list, done], i) => {
    // A step passed without its own record (material sent from the main store, say) is behind us too.
    const state: Stage['state'] = done || i < furthest ? 'done' : key === 'approved' && stopped ? 'stopped' : i === furthest + 1 && !stopped && status !== 'draft' ? 'now' : 'todo';
    const note = done ? (list.length > 1 && key !== 'approved' ? `${list.length} times` : '') : state === 'now' && key === 'approved' ? 'Sent to all levels above' : '';
    return { key, label, state, note, last: list[list.length - 1], refs: key === 'created' || key === 'approved' ? [] : list.map((e) => e.comment).filter(Boolean).slice(-3) };
  });
}

// Loads the history once for the steps and the full list. `version` reloads it after a change.
export function useTimeline(requisitionId: string, version: string) {
  const [events, setEvents] = useState<TimelineEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    requisitionApi.timeline(requisitionId).then((e) => { if (live) { setEvents(e); setFailed(false); } }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [requisitionId, version]);
  return { events, failed };
}
type Loaded = ReturnType<typeof useTimeline>;

export function RequestSteps({ events, status, items, neededBy }: { events: Loaded['events']; status?: Requisition['status']; items?: string; neededBy?: string | null }) {
  if (!events) return null;
  return (
    <Panel title="Where This Request Is" testID="req-lifecycle">
      <Steps items={lifecycleOf(events, status).map((x) => ({
        state: x.state === 'done' ? 'done' : x.state === 'todo' ? 'later' : 'now', label: x.label, testID: `req-stage-${x.key}`,
        sub: [x.last?.by?.name, x.last ? dayMonth(x.last.at) : '', x.note, ...x.refs].filter(Boolean).join(', ') || undefined,
        right: x.key === 'created' ? items : x.key === 'received' && x.state !== 'done' && neededBy ? `By ${dayMonth(neededBy)}` : undefined,
      }))} />
    </Panel>
  );
}

// Who did what and when on a material request, oldest first.
export function RequestHistory({ events, failed }: Loaded) {
  if (failed) return <Text style={styles.muted}>History could not be loaded.</Text>;
  if (!events) return null;
  return (
    <Panel title="History" testID="req-timeline">
      {events.map((e, i) => (
        <View key={`${e.type}-${i}`} style={styles.event} testID={`req-event-${i}`}>
          <View style={[styles.dot, { backgroundColor: TONE[e.type] ?? colors.primary }]} />
          <View style={styles.flex}>
            <Text style={styles.what}>{LABEL[e.type]}{e.level && e.type !== 'submitted' ? `, level ${e.level}${e.levelRole ? ` (${role(e.levelRole)})` : ''}` : ''}</Text>
            <Text style={styles.muted}>{[e.by ? `${e.by.name}${e.by.role ? `, ${role(e.by.role)}` : ''}` : null, formatDateTime(e.at)].filter(Boolean).join(', ')}</Text>
            {e.comment ? <Text style={styles.comment}>{e.comment}</Text> : null}
          </View>
        </View>
      ))}
    </Panel>
  );
}

const styles = StyleSheet.create({
  event: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  flex: { flex: 1, gap: 2 },
  what: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  comment: { fontSize: 14, lineHeight: 19, color: colors.text },
});
