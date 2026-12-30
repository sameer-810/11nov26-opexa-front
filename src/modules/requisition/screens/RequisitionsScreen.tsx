import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useMorePages, type Pages } from '../../../shared/api/pages';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { OlderRows } from '../../../shared/ui/OlderRows';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, Board, BoardCard, SearchBox, Tabs, useWide } from '../../../shared/ui/page';
import { colors, radius } from '../../../shared/designSystem';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { approvalApi } from '../../approval/api/approvalApi';
import { requisitionApi } from '../api/requisitionApi';
import { PickProject } from '../components/PickProject';
import { dayMonth, inside, items, STAGES, stageOf, STATUS_WORD, type Stage } from '../stage';
import type { Requisition } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Requisitions'>;
type Shown = 'board' | 'all';
const SHOW = 12;

const word = (r: Requisition) => { const s = stageOf(r); return s && s !== 'asked' ? (r.closedAt ? 'Closed' : STAGES.find((x) => x.key === s)?.title ?? '') : STATUS_WORD[r.status]; };
const tone = (r: Requisition) => (r.status === 'rejected' || r.status === 'sent_back' ? 'danger' : r.status === 'cancelled' || r.status === 'draft' ? 'neutral' : stageOf(r) === 'site' ? 'success' : 'warning');
const overText = (r: Requisition) => r.lines.filter((l) => l.overBy > 0).map((l) => `${l.description}: ${formatNumber(l.overBy)} ${l.unit} more than the BOQ${l.overrideReason ? `. ${l.overrideReason}` : ''}`);
const overLines = (r: Requisition) => <View>{overText(r).map((t) => <Text key={t} style={styles.over}>{t}</Text>)}</View>;

export function RequisitionsScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId;
  const overBoq = route.params?.overBoq === 'true' || (route.params?.overBoq as unknown) === true;
  const { user } = useAuth();
  const [data, setData] = useState<Pages<Requisition> | null>(null);
  const rows = data?.items;
  const [pages, more] = useMorePages(`${projectId} ${overBoq}`);
  const newest = useRef(0); // a late answer to an earlier request is dropped
  const [mine, setMine] = useState<Set<string>>(new Set()); // the requests that wait for my answer
  const [shown, setShown] = useState<Shown>('all');
  const [tab, setTab] = useState<Stage | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [asking, setAsking] = useState<'' | 'create' | 'upload'>('');
  const wide = useWide(900);
  const pc = useWide(1024);

  const load = useCallback(async () => {
    const now = ++newest.current;
    setError('');
    try {
      const d = await requisitionApi.pages({ projectId, overBoq }, pages);
      if (now === newest.current) setData(d);
    } catch (e) {
      if (now === newest.current) setError(e instanceof ApiError ? e.message : 'Could not load requests');
    }
    if (can(user, PERMS.APPROVAL_ACT)) approvalApi.pending(projectId).then((all) => setMine(new Set(all.filter((a) => a.transactionType === 'requisition').map((a) => a.transactionNumber)))).catch(() => undefined);
  }, [projectId, overBoq, pages, user]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const open = (r: Requisition) => navigation.navigate('RequisitionDetail', { id: r.id });
  const create = (id: string) => navigation.navigate('NewRequisition', { projectId: id });
  const upload = (id: string) => navigation.navigate('MrImport', { projectId: id });
  const mayCreate = can(user, PERMS.REQUISITION_CREATE);
  const mayReceive = [PERMS.PROJECT_MANAGE, PERMS.STORE_MANAGE, PERMS.RECEIVING_RECORD].some((p) => can(user, p));

  // The one next step on a card, for the person who can do it.
  const action = (r: Requisition): { action?: string; primary?: boolean; onAction?: () => void } => {
    const stage = stageOf(r);
    if (stage === 'asked' && mine.has(r.number)) return { action: 'Approve', primary: !projectId, onAction: () => open(r) };
    if (r.raisedBy.id === user?.id && mayCreate && (r.status === 'draft' || r.status === 'sent_back')) return { action: r.status === 'draft' ? 'Finish And Send' : 'Correct It', onAction: () => navigation.navigate('NewRequisition', { projectId: r.projectId, requisitionId: r.id }) };
    if (stage === 'buy' && can(user, PERMS.PURCHASE_MANAGE)) return { action: 'Order Now', onAction: () => navigation.navigate('NewPurchaseOrder', { requisitionId: r.id }) };
    if (stage === 'way') return mayReceive && !projectId && r.lines.some((l) => (l.receivable ?? 0) > 0) ? { action: 'Receive', onAction: () => navigation.navigate('MaterialReceived', { requisitionId: r.id }) } : { action: 'Open', onAction: () => open(r) };
    return {};
  };
  const sub = (r: Requisition) => {
    const n = items(r.lines.length);
    if (stageOf(r) !== 'asked') return r.closedAt ? `${n}, Closed ${dayMonth(r.closedAt)}` : `${n}, Asked ${dayMonth(r.createdAt)}`;
    return `${n}, ${r.raisedBy.name ?? ''}`;
  };
  const project = (r: Requisition) => (projectId ? undefined : r.projectName ?? undefined);
  const notes = (r: Requisition) => [r.status === 'pending_approval' ? '' : r.status === 'open' ? '' : STATUS_WORD[r.status], r.overBoq ? 'More Than The BOQ' : '', r.parent ? `Extra For ${r.parent.number}` : ''].filter(Boolean);

  const card = (r: Requisition) => {
    const x = inside(r);
    return <BoardCard key={r.id} title={r.number} line={project(r)} sub={sub(r)} detail={[...x.detail, ...notes(r)]} bad={x.bad} {...action(r)} onPress={() => open(r)} testID={`req-${r.number}`} />;
  };
  // On a phone the whole card opens the request.
  const phoneCard = (r: Requisition) => {
    const x = inside(r);
    const a = action(r);
    return (
      <View key={r.id} style={styles.card}>
        <Pressable onPress={() => open(r)} accessibilityRole="link" accessibilityLabel={`${r.number}, ${word(r)}`} testID={`req-${r.number}`} style={styles.gap}>
          <Text style={styles.b}>{r.number}</Text>
          {project(r) ? <Text style={styles.text}>{project(r)}</Text> : null}
          <Text style={styles.small}>{sub(r)}</Text>
          <View style={styles.rule}>{x.detail.map((d) => <Text key={d} style={styles.text}>{d}</Text>)}{x.bad ? <Text style={styles.over}>{x.bad}</Text> : null}</View>
          {stageOf(r) === 'asked' || notes(r).length ? <View style={styles.chips}>{stageOf(r) === 'asked' ? <StatusChip label={STATUS_WORD[r.status]} tone={tone(r)} /> : null}{r.overBoq ? <StatusChip label="More Than The BOQ" tone="danger" /> : null}</View> : null}
        </Pressable>
        {a.action && a.onAction ? <Button title={a.action} variant={a.primary ? 'primary' : 'outline'} onPress={a.onAction} testID={`req-${r.number}-action`} /> : null}
      </View>
    );
  };

  const cols: Column<Requisition>[] = [
    { key: 'number', label: 'Request', width: 100, render: (r) => r.number, sort: (r) => r.number, search: (r) => r.number },
    ...(projectId ? [] : [{ key: 'project', label: 'Project', width: 190, render: (r: Requisition) => r.projectName ?? '', sort: (r: Requisition) => r.projectName ?? '', search: (r: Requisition) => r.projectName ?? '' }]),
    { key: 'by', label: 'Requested By', width: 140, render: (r) => r.raisedBy.name, sort: (r) => r.raisedBy.name, search: (r) => r.raisedBy.name },
    { key: 'date', label: 'Date', width: 120, render: (r) => dayMonth(r.createdAt), sort: (r) => r.createdAt },
    { key: 'items', label: 'Items', width: 70, align: 'right', render: (r) => String(r.lines.length), sort: (r) => r.lines.length },
    ...(overBoq ? [{ key: 'over', label: 'More Than The BOQ', width: 320, render: overLines, csv: (r: Requisition) => overText(r).join('; ') }] : []),
    { key: 'status', label: 'Where It Is', width: 160, render: (r) => <StatusChip label={word(r)} tone={tone(r)} />, sort: word, csv: word },
    { key: 'act', label: '', width: 170, align: 'right', noExport: true, render: (r) => { const a = action(r); return a.action && a.onAction ? <Button title={a.action} variant={a.primary ? 'primary' : 'outline'} onPress={a.onAction} testID={`req-${r.number}-action`} /> : null; } },
  ];
  const list = overBoq || shown === 'all';
  const grouped = STAGES.map((s) => ({ ...s, rows: (rows ?? []).filter((r) => stageOf(r) === s.key) }));
  const chosen = tab ?? grouped.find((g) => g.rows.length)?.key ?? 'asked';
  const buttons = (
    <>
      {pc && mayCreate && !overBoq ? <Button title="Upload Excel" icon="upload" variant="outline" onPress={() => (projectId ? upload(projectId) : setAsking('upload'))} testID="mr-upload" /> : null}
      {mayCreate && !overBoq ? <Button title="New Request" icon="plus" onPress={() => (projectId ? create(projectId) : setAsking('create'))} style={pc ? undefined : styles.flex} testID={projectId ? 'new-requisition' : 'create-mr'} /> : null}
    </>
  );

  return (
    <AppScreen
      title={overBoq ? 'More Than The BOQ' : 'Material Request'}
      help={overBoq ? 'Requests that ask for more than the client order. Get the order changed before you send the bill.' : `${projectId ? 'Only the requests of this project.' : 'Material requests of all projects.'} Press a row to open the request.`}
      onBack={() => (projectId ? navigation.navigate('ProjectDetail', { id: projectId }) : navigation.navigate('Dashboard'))}
      right={pc ? buttons : undefined}
      footer={!pc && mayCreate && !overBoq ? buttons : undefined}
      testID="requisitions-screen"
    >
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!rows && !error ? <Skeleton kind="board" /> : null}
      {rows && !rows.length ? <EmptyState title={overBoq ? 'Nothing is over the BOQ' : 'No material requests yet'} body={overBoq || !mayCreate ? undefined : 'Press New Request to ask for material for the site.'} /> : null}
      {rows?.length && list ? (
        <>
          <Bar>
            {overBoq ? null : <Button title="Show As Board" variant="outline" onPress={() => { setShown('board'); setQ(''); }} testID="reqs-board" />}
            {rows.length > 8 ? <SearchBox label="Search requests" value={q} onChange={setQ} placeholder="Request, project or person" testID="reqs-search" /> : null}
          </Bar>
          <DataTable exportName="Material requests" columns={cols} rows={rows} keyOf={(r) => r.id} testID="reqs" search={q} rowTestID={(r) => `req-${r.number}`} onRowPress={open} cardExtra={overBoq ? overLines : undefined} />
        </>
      ) : null}
      {rows?.length && !list ? (
        <>
          {wide ? (
            <Board part={data?.more} testID="reqs-board-view" columns={grouped.map((g) => ({ key: g.key, title: g.title, count: g.rows.length, children: g.rows.length ? <>{g.rows.slice(0, SHOW).map(card)}{g.rows.length > SHOW ? <Button title={`See All ${g.rows.length}`} variant="outline" onPress={() => setShown('all')} testID={`reqs-more-${g.key}`} /> : null}</> : <Text style={styles.none}>{g.none}{projectId ? ' for this project' : ''}</Text> }))} />
          ) : (
            <>
              <Tabs label="Where the request is" options={STAGES.map((s) => ({ value: s.key, label: s.title }))} value={chosen} onChange={(v) => setTab(v as Stage)} testID="reqs-tab" />
              {[...grouped.filter((g) => g.key === chosen), ...grouped.filter((g) => g.key !== chosen && g.rows.length)].map((g) => (
                <View key={g.key} style={styles.group}>
                  {g.key === chosen ? null : <Text style={styles.head} accessibilityRole="header">{g.title}</Text>}
                  {g.rows.length ? g.rows.map(phoneCard) : <Text style={styles.none}>{g.none}</Text>}
                </View>
              ))}
            </>
          )}
          <Button title="Show As Sheet" variant="ghost" onPress={() => setShown('all')} style={styles.self} testID="reqs-list" />
        </>
      ) : null}
      {data ? <OlderRows of={data} pages={pages} onMore={more} testID="reqs-older" /> : null}
      {asking ? <PickProject title={asking === 'create' ? 'New Request' : 'Upload Excel'} onClose={() => setAsking('')} onPick={(id) => { setAsking(''); if (asking === 'create') create(id); else upload(id); }} testID={asking === 'create' ? 'create-mr' : 'mr-upload'} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  self: { alignSelf: 'flex-start' },
  gap: { gap: 3 },
  group: { gap: 10 },
  card: { gap: 12, padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  rule: { borderTopWidth: 1, borderColor: colors.border, marginTop: 8, paddingTop: 8, gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  head: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text },
  b: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  none: { fontSize: 15, lineHeight: 21, color: colors.textMuted, paddingVertical: 12, textAlign: 'center' },
  over: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.danger },
});
