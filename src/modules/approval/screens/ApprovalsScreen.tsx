import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius } from '../../../shared/designSystem';
import { brandName } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Panel, SearchBox, Split, Tabs, Two, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { DateBox } from '../../procurement/components/DateBox';
import { dayText, whenText } from '../../reminder/when';
import { approvalApi, type PendingApproval } from '../api/approvalApi';
import { ApprovalBody, DecisionButtons } from '../components/ApprovalBody';
import { HowItGoesUp } from '../components/HowItGoesUp';
import { useDecision } from '../useDecision';
import { askedTitle, rupees, statusOf, typeName } from '../words';

type Props = NativeStackScreenProps<RootStackParamList, 'Approvals'>;
// "Waiting" lists what waits for me; the others are the requests I have already decided on.
type Tab = 'waiting' | 'approved' | 'rejected' | 'sent_back' | 'completed';
const TABS: { value: Tab; label: string }[] = [{ value: 'waiting', label: 'Waiting' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'sent_back', label: 'Sent Back' }, { value: 'completed', label: 'All' }];
const HEAD: Record<Tab, string> = { waiting: 'Waiting For Approval', approved: 'Approved By You', rejected: 'Rejected By You', sent_back: 'Sent Back By You', completed: 'Decided By You' };
const project = (a: PendingApproval) => (a.projectName ? brandName(a.projectName) : a.projectCode || 'Office');
const day = (d: string) => (d ? d.slice(0, 10) : '');
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const NO_FILTER = { project: '', type: '', level: '', from: '', to: '', q: '' };

export function ApprovalsScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId; // inside a project: this project's approvals only
  const { user } = useAuth();
  const phone = !useWide(600);
  const side = useWide(1000); // list and request beside each other
  const [tab, setTab] = useState<Tab>('waiting');
  const [items, setItems] = useState<PendingApproval[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [f, setF] = useState(NO_FILTER);
  const [filtering, setFiltering] = useState(false);
  const [chosen, setChosen] = useState('');
  const [goesUp, setGoesUp] = useState(false);

  const load = useCallback(async () => {
    setError(''); setItems(null);
    try {
      const all = await (tab === 'waiting' ? approvalApi.pending(projectId) : approvalApi.completed(projectId));
      setItems(tab === 'waiting' || tab === 'completed' ? all : all.filter((a) => a.status === tab));
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load the approvals'); }
  }, [tab, projectId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const all = items ?? [];
  const q = f.q.trim().toLowerCase();
  const rows = all.filter((a) => (!f.project || a.projectId === f.project) && (!f.type || a.transactionType === f.type) && (!f.level || String(a.currentSequence) === f.level)
    && (!f.from || day(a.submittedAt) >= f.from) && (!f.to || day(a.submittedAt) <= f.to)
    && (!q || [a.transactionNumber, typeName(a.transactionType), project(a), a.requesterName].some((v) => v?.toLowerCase().includes(q))));
  const open = rows.find((a) => a.id === chosen) ?? (side ? rows[0] : undefined) ?? null;
  const done = (problem = '') => { setChosen(''); setGoesUp(false); setNotice(problem); void load(); };
  const x = useDecision(open, done);
  const choose = (a: PendingApproval) => { setNotice(''); setChosen(a.id); };
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  const options = (pairs: [string, string][], first: string) => [{ value: '', label: first }, ...[...new Map(pairs.filter(([v]) => v)).entries()].map(([value, label]) => ({ value, label }))];
  const waiting = tab === 'waiting';
  const filtered = Object.values(f).some(Boolean);
  const many = all.length > 8 || filtered;
  const amount = (a: PendingApproval) => (a.amount == null ? '' : rupees(a.amount));
  const columns: Column<PendingApproval>[] = [
    { key: 'what', label: HEAD[tab], width: 230, render: (a) => <Two title={askedTitle(a)} sub={a.requesterName ?? undefined} />, sort: (a) => a.transactionNumber },
    { key: 'project', label: 'Project', width: 180, render: project, sort: project },
    waiting ? { key: 'amount', label: 'Amount', width: 110, align: 'right', hidden: !rows.some((a) => a.amount != null), render: amount, sort: (a) => a.amount ?? 0 }
      : { key: 'status', label: '', width: 110, align: 'right', render: (a) => { const [label, tone] = statusOf(a.status); return <StatusChip label={label} tone={tone} />; } },
  ];
  const list = (
    <DataTable testID="approvals" columns={columns} rows={rows} keyOf={(a) => a.id} compactBelow={0} empty="Nothing matches this filter." rowTestID={(a) => `approval-${a.transactionNumber}`}
      rowStyle={(a) => (side && a.id === open?.id ? styles.on : undefined)} onRowPress={choose} />
  );
  const cards = rows.map((a) => (
    <View key={a.id} style={styles.card} testID={`approval-${a.transactionNumber}`}>
      <View style={styles.row}><Text style={[styles.b, styles.fill]}>{askedTitle(a)}</Text><Text style={styles.b}>{amount(a)}</Text></View>
      <Text style={styles.text}>{project(a)}</Text>
      <Text style={styles.muted}>{[a.requesterName, a.submittedAt && lower(dayText(a.submittedAt))].filter(Boolean).join(', ')}</Text>
      {waiting ? null : <StatusChip label={statusOf(a.status)[0]} tone={statusOf(a.status)[1]} />}
      <Button title={waiting && a.transactionType === 'requisition' ? 'See And Approve' : 'Open'} variant={waiting && a.transactionType === 'requisition' ? 'primary' : 'outline'} onPress={() => choose(a)} testID={`${waiting ? 'review' : 'view'}-${a.id}`} />
    </View>
  ));

  const canDecide = open?.status === 'pending' && waiting;
  const body = open ? (
    <ApprovalBody key={open.id} item={open} x={x} phone={phone} onGoesUp={() => { setChosen(open.id); setGoesUp(true); }} onForwarded={() => done()}
      onOpenMr={(id) => navigation.navigate('RequisitionDetail', { id })} onOpenLp={(id) => navigation.navigate('LocalPurchaseDetail', { id })} />
  ) : null;
  const buttons = open && canDecide ? <DecisionButtons item={open} x={x} /> : null;
  const by = open ? [open.requesterName, project(open), open.submittedAt && lower(whenText(open.submittedAt))].filter(Boolean).join(', ') : '';

  if (open && goesUp && x.detail) {
    return (
      <AppScreen title={open.transactionNumber} help="When someone asks, all levels above get a message and a mail. One of them approves." onBack={() => setGoesUp(false)} testID="approval-goes-up-screen" footer={phone ? buttons : undefined}
        right={phone || !buttons ? undefined : <View style={styles.right}>{buttons}</View>}>
        <HowItGoesUp detail={x.detail} />
      </AppScreen>
    );
  }
  if (open && !side) {
    return (
      <AppScreen title={open.transactionNumber} help={canDecide ? (x.detail?.details?.lines ? 'Approve each line, or all together' : 'Check it, then approve or reject') : undefined} onBack={() => setChosen('')} testID="approval-detail" footer={buttons ?? undefined}>
        <Text style={styles.muted}>{[typeName(open.transactionType), by, amount(open)].filter(Boolean).join(', ')}</Text>
        {x.problem && !canDecide ? <ErrorBanner message={x.problem} /> : null}
        {body}
      </AppScreen>
    );
  }

  const tabs = <Tabs label="Show" value={tab} onChange={(v) => { setChosen(''); setNotice(''); setF(NO_FILTER); setTab(v as Tab); }} options={phone ? TABS.filter((t) => t.value !== 'sent_back') : TABS} testID="approvals-tab" />;
  const away = <Button title={phone ? 'Away?' : 'Away? Choose Who Works For You'} variant="outline" onPress={() => navigation.navigate('Delegations')} testID="open-delegations" />;
  const settings = can(user, PERMS.APPROVAL_MANAGE) ? <Button title="Approval Settings" variant="ghost" icon="sliders" onPress={() => navigation.navigate('ApprovalSettings')} testID="open-approval-settings" style={styles.start} /> : null;
  return (
    <AppScreen title="Approvals" help={phone ? 'Check and approve what others asked' : undefined} onBack={() => navigation.navigate('Dashboard')} links={phone ? undefined : tabs} right={away} testID="approvals-screen">
      {phone ? tabs : null}
      {many ? (
        <View style={styles.row}>
          <View style={styles.fill}><SearchBox label="Search" value={f.q} onChange={set('q')} placeholder="Request, project or person" testID="approvals-search" /></View>
          <Button title="Filter" icon="funnel" variant="outline" onPress={() => setFiltering(!filtering)} testID="approvals-filter" />
        </View>
      ) : null}
      {many && filtering ? (
        <Panel>
          <FormGrid columns={3}>
            {projectId ? null : <SelectField label="Project" value={f.project} onChange={set('project')} options={options(all.map((a) => [a.projectId ?? '', project(a)]), 'All Projects')} testID="approvals-project" />}
            <SelectField label="What" value={f.type} onChange={set('type')} options={options(all.map((a) => [a.transactionType, typeName(a.transactionType)]), 'Everything')} testID="approvals-type" />
            {waiting ? <SelectField label="Level" value={f.level} onChange={set('level')} options={options(all.map((a) => [String(a.currentSequence), `Level ${a.currentSequence}`]), 'All Levels')} testID="approvals-level" /> : null}
            <DateBox label="Asked From" value={f.from} onChange={set('from')} testID="approvals-from" />
            <DateBox label="Asked To" value={f.to} onChange={set('to')} testID="approvals-to" />
          </FormGrid>
          {filtered ? <Button title="Clear" variant="ghost" onPress={() => setF(NO_FILTER)} style={styles.start} testID="approvals-clear" /> : null}
        </Panel>
      ) : null}
      {notice ? <ErrorBanner message={notice} testID="approval-problem" /> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!items && !error ? <Skeleton /> : null}
      {items?.length === 0 ? <EmptyState title={waiting ? 'No Approvals Waiting' : 'Nothing Here Yet'} body={waiting ? 'New requests will come here. You get a message for each one.' : 'What you decide is kept here.'} /> : null}
      {!items?.length ? null : side ? (
        <Split width={500} main={list} side={open ? (
          <Panel title={askedTitle(open)} note={by} footer={buttons ?? undefined} testID="approval-detail">
            {x.problem && !canDecide ? <ErrorBanner message={x.problem} /> : null}
            {body}
          </Panel>
        ) : null} />
      ) : cards}
      {items || error ? settings : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, padding: 14, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fill: { flex: 1 },
  right: { minWidth: 360 },
  start: { alignSelf: 'flex-start' },
  on: { backgroundColor: colors.primarySoft },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, lineHeight: 20, color: colors.text },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
});
