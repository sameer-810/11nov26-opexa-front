import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../shared/designSystem';
import { brandName } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorBanner } from '../../shared/ui/Banner';
import { errText } from '../inventory/ui';
import { whenText } from '../reminder/when';
import { ROLE_LABEL } from '../team/types';
import type { Role } from '../auth/types';
import { activityApi, entityLabel, fieldLabel, whatHappened, words, type ActivityEntry, type ActivityFilters, type AuditValue } from './activityApi';

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const show = (v: AuditValue) => {
  if (v === null || v === '') return 'Empty';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return typeof v === 'string' && ISO_TIME.test(v) ? whenText(v) : /^[a-z]+(_[a-z]+)*$/.test(String(v)) ? words(String(v)) : String(v);
};
const roleText = (r: string | null | undefined) => (r ? ROLE_LABEL[r as Role] ?? entityLabel(r) : '');
const changesText = (e: ActivityEntry) => e.changes.map((c) => `${fieldLabel(c.field)}: ${show(c.old)} → ${show(c.new)}`);
const FEW = 3;

function What({ e, open }: { e: ActivityEntry; open: boolean }) {
  const context = [e.site && `Site ${e.site}`, e.store && `Store ${e.store}`, e.source && `From ${entityLabel(e.source.type)}${e.source.number ? ` ${e.source.number}` : ''}`, e.assignedTo && `For ${e.assignedTo}`, e.approvalStatus && `Approval ${entityLabel(e.approvalStatus)}`].filter(Boolean).join(', ');
  const changes = changesText(e);
  const shown = open ? changes : changes.slice(0, FEW);
  return (
    <View>
      <Text style={styles.text}>{whatHappened(e)}</Text>
      {context ? <Text style={styles.small} testID={`activity-${e.id}-context`}>{context}</Text> : null}
      {shown.map((c, i) => <Text key={i} style={styles.small} testID={`activity-${e.id}-change-${i}`}>{c}</Text>)}
      {shown.length < changes.length ? <Text style={styles.link}>See {changes.length - shown.length} More</Text> : null}
      {e.remarks && e.action !== 'login' ? <Text style={styles.small}>{e.remarks}</Text> : null}
    </View>
  );
}

// Who did what, when, and what changed (old → new). Pressing a row shows all its changes.
export function ActivityTimeline({ entries, showProject = false }: { entries: ActivityEntry[]; showProject?: boolean }) {
  const [open, setOpen] = useState<string[]>([]);
  const project = (e: ActivityEntry) => (e.project ? brandName(e.project.name) : '');
  const who = (e: ActivityEntry) => e.user?.name ?? 'By Itself';
  const columns: Column<ActivityEntry>[] = [
    { key: 'time', label: 'Time', width: 190, render: (e) => whenText(e.at), csv: (e) => whenText(e.at) },
    { key: 'who', label: 'Who', width: 170, render: (e) => <View><Text style={styles.b}>{who(e)}</Text>{e.user?.role ? <Text style={styles.small}>{roleText(e.user.role)}</Text> : null}</View>, csv: who },
    { key: 'what', label: 'What Happened', width: 400, render: (e) => <What e={e} open={open.includes(e.id)} />, csv: (e) => [whatHappened(e), ...changesText(e)].join('; ') },
    ...(showProject ? [{ key: 'project', label: 'Project', width: 190, render: project } as Column<ActivityEntry>] : []),
  ];
  return (
    <DataTable columns={columns} rows={entries} keyOf={(e) => e.id} testID="history" rowTestID={(e) => `activity-${e.id}`} exportName="History" compactBelow={600}
      onRowPress={(e) => setOpen((x) => (x.includes(e.id) ? x.filter((i) => i !== e.id) : [...x, e.id]))}
      phoneRow={(e) => ({ title: who(e), sub: [whenText(e.at), showProject ? project(e) : ''].filter(Boolean).join(', '), extra: <What e={e} open={open.includes(e.id)} /> })} />
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  link: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.primary },
});

const PAGE = 30;

// Loads the activity for some filters, newest first, 30 at a time ("See More").
// Callers give it key={JSON.stringify(filters)} so new filters start again from page 1.
export function ActivityFeed({ filters, showProject = false }: { filters: ActivityFilters; showProject?: boolean }) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(true);
  const [problem, setProblem] = useState('');
  const key = JSON.stringify(filters);

  useEffect(() => {
    let live = true;
    const f: ActivityFilters = JSON.parse(key);
    setBusy(true);
    setProblem('');
    activityApi.list({ ...f, page, limit: PAGE })
      .then((r) => { if (live) { setEntries((cur) => (page === 1 ? r.items : [...cur, ...r.items])); setTotal(r.total); } })
      .catch((e: unknown) => { if (live) setProblem(errText(e)); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [key, page]);

  return (
    <View style={styles.list}>
      {problem ? <ErrorBanner message={problem} testID="activity-problem" /> : null}
      {!busy && !problem && entries.length === 0 ? <EmptyState title="Nothing Here Yet" body="What people do is written here: who, when and what changed." /> : null}
      {entries.length ? <ActivityTimeline entries={entries} showProject={showProject} /> : null}
      {entries.length ? <Text style={styles.small} testID="activity-count">Showing {entries.length} of {total}</Text> : null}
      {busy ? <ActivityIndicator /> : null}
      {!busy && entries.length < total ? <Button title="See More" variant="outline" onPress={() => setPage((p) => p + 1)} testID="activity-more" /> : null}
    </View>
  );
}
