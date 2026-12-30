import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Panel, SearchBox, Tabs, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { DateBox } from '../../procurement/components/DateBox';
import { whenText } from '../../reminder/when';
import { approvalApi, type PendingApproval } from '../api/approvalApi';
import { ApprovalPage, projectOf as project } from '../components/ApprovalPage';
import { ApprovalReminder } from '../components/ApprovalReminder';
import { rupees, statusOf, typeName } from '../words';

type Props = NativeStackScreenProps<RootStackParamList, 'Approvals'>;
// "Waiting" lists what waits for me; the others are the requests I have already decided on.
type Tab = 'waiting' | 'approved' | 'rejected' | 'sent_back' | 'completed';
const TABS: { value: Tab; label: string }[] = [{ value: 'waiting', label: 'Waiting' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'sent_back', label: 'Sent Back' }, { value: 'completed', label: 'All' }];
const day = (d: string) => (d ? d.slice(0, 10) : '');
const NO_FILTER = { project: '', type: '', level: '', from: '', to: '', q: '' };

// Every request as a sheet; pressing a row opens that request on its own page.
export function ApprovalsScreen(props: Props) {
  const { navigation, route } = props;
  const page = useRowPage(navigation, route);
  return page.open
    ? <ApprovalPage key={page.open} id={page.open} onBack={page.hide} onOpenMr={(id) => navigation.navigate('RequisitionDetail', { id })} onOpenLp={(id) => navigation.navigate('LocalPurchaseDetail', { id })} />
    : <ApprovalsList {...props} onOpen={page.show} />;
}

function ApprovalsList({ navigation, route, onOpen }: Props & { onOpen: (id: string) => void }) {
  const projectId = route.params?.projectId; // inside a project: this project's approvals only
  const { user } = useAuth();
  const phone = !useWide(600);
  const [tab, setTab] = useState<Tab>('waiting');
  const [items, setItems] = useState<PendingApproval[] | null>(null);
  const [error, setError] = useState('');
  const [f, setF] = useState(NO_FILTER);
  const [filtering, setFiltering] = useState(false);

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
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  const options = (pairs: [string, string][], first: string) => [{ value: '', label: first }, ...[...new Map(pairs.filter(([v]) => v)).entries()].map(([value, label]) => ({ value, label }))];
  const waiting = tab === 'waiting';
  const filtered = Object.values(f).some(Boolean);
  const many = all.length > 8 || filtered;
  const amount = (a: PendingApproval) => (a.amount == null ? '' : rupees(a.amount));
  const columns: Column<PendingApproval>[] = [
    { key: 'number', label: 'Request', width: 105, render: (a) => a.transactionNumber, sort: (a) => a.transactionNumber },
    { key: 'type', label: 'What', width: 150, render: (a) => typeName(a.transactionType), sort: (a) => typeName(a.transactionType) },
    { key: 'lines', label: 'Lines', width: 65, align: 'right', hidden: !rows.some((a) => a.pendingLineCount), render: (a) => String(a.pendingLineCount || ''), sort: (a) => a.pendingLineCount ?? 0 },
    { key: 'project', label: 'Project', width: 170, hidden: Boolean(projectId), render: project, sort: project },
    { key: 'by', label: 'Asked By', width: 135, render: (a) => a.requesterName ?? '', sort: (a) => a.requesterName ?? '' },
    { key: 'on', label: 'Asked On', width: 165, render: (a) => whenText(a.submittedAt), sort: (a) => a.submittedAt },
    { key: 'amount', label: 'Amount', width: 110, align: 'right', hidden: !rows.some((a) => a.amount != null), render: amount, sort: (a) => a.amount ?? 0 },
    { key: 'status', label: 'Status', width: 105, render: (a) => { const [label, tone] = statusOf(a.status); return <StatusChip label={label} tone={tone} />; }, sort: (a) => a.status },
  ];

  const tabs = <Tabs label="Show" value={tab} onChange={(v) => { setF(NO_FILTER); setTab(v as Tab); }} options={phone ? TABS.filter((t) => t.value !== 'sent_back') : TABS} testID="approvals-tab" />;
  const away = <Button title={phone ? 'Away?' : 'Away? Choose Who Works For You'} variant="outline" onPress={() => navigation.navigate('Delegations')} testID="open-delegations" />;
  const settings = can(user, PERMS.APPROVAL_MANAGE) ? <Button title="Approval Settings" variant="ghost" icon="sliders" onPress={() => navigation.navigate('ApprovalSettings')} testID="open-approval-settings" style={styles.start} /> : null;
  return (
    <AppScreen title="Approvals" help={phone ? 'Check and approve what others asked' : undefined} onBack={() => navigation.navigate('Dashboard')} links={phone ? undefined : tabs} right={<><ApprovalReminder />{away}</>} testID="approvals-screen">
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
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!items && !error ? <Skeleton /> : null}
      {items?.length === 0 ? <EmptyState title={waiting ? 'No Approvals Waiting' : 'Nothing Here Yet'} body={waiting ? 'New requests will come here. You get a message for each one.' : 'What you decide is kept here.'} /> : null}
      {items?.length ? <DataTable testID="approvals" serial exportName="Approvals" columns={columns} rows={rows} keyOf={(a) => a.id} empty="Nothing matches this filter." rowTestID={(a) => `approval-${a.transactionNumber}`} onRowPress={(a) => onOpen(a.id)} /> : null}
      {items || error ? settings : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fill: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
