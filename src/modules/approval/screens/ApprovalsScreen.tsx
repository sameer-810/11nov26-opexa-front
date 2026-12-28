import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { ApiError } from '../../../shared/api/apiClient';
import { formatDate, formatMoney } from '../../../shared/format';
import { ForwardApproval } from '../components/ForwardApproval';
import { approvalApi, type ApprovalAction, type ApprovalDetail, type PendingApproval } from '../api/approvalApi';
import { decisionsFor, draftsFor, RequisitionLineDecisions, type LineDraft } from '../components/RequisitionLineDecisions';
import { AttachmentList } from '../../requisition/components/Attachments';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import { expenseApi } from '../../expense/expenseApi';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { ROLE_LABEL } from '../../team/types';
import { ApprovalHistory } from '../components/ApprovalHistory';
import { ApprovalDetails } from '../components/ApprovalDetails';
import { StockAvailabilityPanel } from '../../stockPlan/StockAvailabilityPanel';

type Props = NativeStackScreenProps<RootStackParamList, 'Approvals'>;
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
// "Waiting for me" lists my pending decisions; the others filter the requests I have decided on.
type Tab = 'waiting' | 'approved' | 'rejected' | 'sent_back' | 'completed';
const TABS: { value: Tab; label: string }[] = [{ value: 'waiting', label: 'Waiting for me' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'sent_back', label: 'Returned for correction' }, { value: 'completed', label: 'All decided by me' }];
const typeLabel = (t: string) => t.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const role = (r: string | null | undefined) => (r ? ROLE_LABEL[r as keyof typeof ROLE_LABEL] ?? typeLabel(r) : '');
const project = (a: PendingApproval) => (a.projectCode ? `${a.projectCode} ${a.projectName ?? ''}`.trim() : '—');
const level = (a: PendingApproval) => (a.currentLevel ? `Level ${a.currentLevel.sequence}` : a.status === 'pending' ? `Level ${a.currentSequence}` : '—');
const statusTone = (s: string) => (s === 'approved' ? 'success' : s === 'rejected' ? 'danger' : s === 'sent_back' ? 'warning' : 'info');
const day = (d: string) => (d ? d.slice(0, 10) : '');
const waitingDuration = (d: string) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000));
  return minutes < 60 ? `${minutes}m` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${Math.floor(minutes / 1440)}d`;
};

export function ApprovalsScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId; // project workspace: this project's approvals only
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('waiting');
  const [items, setItems] = useState<PendingApproval[] | null>(null);
  const [error, setError] = useState('');
  const [f, setF] = useState({ project: '', type: '', level: '', from: '', to: '', q: '' });
  const [open, setOpen] = useState<{ item: PendingApproval; detail: ApprovalDetail | null } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, LineDraft>>({});
  const [comment, setComment] = useState('');
  const [problem, setProblem] = useState('');
  const [acting, setActing] = useState('');
  const waiting = tab === 'waiting';
  const load = useCallback(async () => {
    setError(''); setItems(null);
    try {
      const all = await (tab === 'waiting' ? approvalApi.pending(projectId) : approvalApi.completed(projectId));
      setItems(tab === 'waiting' || tab === 'completed' ? all : all.filter((a) => a.status === tab));
    } catch (e) { setError(message(e, 'Could not load approvals')); }
  }, [tab]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const options = useMemo(() => {
    const uniq = (pairs: [string, string][]) => [...new Map(pairs.filter(([v]) => v)).entries()].map(([value, label]) => ({ value, label }));
    return {
      projects: uniq((items ?? []).map((a) => [a.projectId ?? '', a.projectCode ?? ''])),
      types: uniq((items ?? []).map((a) => [a.transactionType, typeLabel(a.transactionType)])),
      levels: uniq((items ?? []).map((a) => [String(a.currentSequence), level(a)])),
    };
  }, [items]);
  const rows = (items ?? []).filter((a) => (!f.project || a.projectId === f.project) && (!f.type || a.transactionType === f.type) && (!f.level || String(a.currentSequence) === f.level)
    && (!f.from || day(a.submittedAt) >= f.from) && (!f.to || day(a.submittedAt) <= f.to));

  const expand = async (item: PendingApproval) => {
    setProblem(''); setComment('');
    setOpen({ item, detail: null });
    try {
      const d = await approvalApi.get(item.id);
      setOpen({ item, detail: d });
      setDrafts(draftsFor(d.details?.lines ?? []));
    } catch (e) { setProblem(message(e, 'Could not open')); }
  };
  const act = async (id: string, action: ApprovalAction) => {
    if (action !== 'approve' && comment.trim().length < 1) return setProblem('Give a reason for rejecting or sending back');
    const d = open?.detail;
    const lines = d?.id === id && action === 'approve' ? decisionsFor(d.details?.lines ?? [], drafts) : [];
    if (typeof lines === 'string') return setProblem(lines);
    setActing(`${id}:${action}`); setProblem('');
    try { await approvalApi.act(id, action, comment.trim() || undefined, lines.length ? lines : undefined, d?.id === id && d.details?.kind === 'boq_variation' ? d.details.revision : undefined); setOpen(null); await load(); } catch (e) { setProblem(message(e, 'Try again')); if (e instanceof ApiError && e.code === 'STALE_REVISION') { setOpen(null); await load(); } } finally { setActing(''); }
  };
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const cols: Column<PendingApproval>[] = [
    { key: 'number', label: 'Request no.', width: 120, render: (a) => a.transactionNumber, sort: (a) => a.transactionNumber, search: (a) => a.transactionNumber },
    { key: 'type', label: 'Type', width: 150, render: (a) => typeLabel(a.transactionType), sort: (a) => a.transactionType, search: (a) => a.transactionType },
    { key: 'project', label: 'Project', width: 170, render: project, sort: project, search: project },
    { key: 'by', label: 'Requested by', width: 140, render: (a) => a.requesterName ?? '—', sort: (a) => a.requesterName, search: (a) => a.requesterName },
    { key: 'date', label: 'Request date', width: 110, render: (a) => (a.submittedAt ? formatDate(a.submittedAt) : '—'), sort: (a) => a.submittedAt },
    { key: 'waiting', label: 'Waiting', width: 90, render: (a) => a.status === 'pending' ? waitingDuration(a.submittedAt) : '—', sort: (a) => a.submittedAt },
    { key: 'lines', label: 'Pending lines', width: 100, align: 'right', render: (a) => a.pendingLineCount == null ? '—' : String(a.pendingLineCount), sort: (a) => a.pendingLineCount ?? -1 },
    { key: 'level', label: 'Current level', width: 170, render: level, sort: (a) => a.currentSequence },
    { key: 'amount', label: 'Amount', width: 120, align: 'right', render: (a) => (a.amount == null ? '—' : formatMoney(a.amount)), sort: (a) => a.amount ?? 0, total: (rs) => (rs.some((a) => a.amount == null) ? '—' : formatMoney(rs.reduce((x, a) => x + (a.amount ?? 0), 0))) },
    { key: 'status', label: 'Status', width: 150, csv: (a) => a.status, sort: (a) => a.status, render: (a) => <StatusChip label={typeLabel(a.status)} tone={statusTone(a.status)} /> },
    { key: 'action', label: 'Action', width: 110, noExport: true, render: (a) => (waiting ? <Button title="Review" variant="outline" onPress={() => void expand(a)} testID={`review-${a.id}`} /> : <Button title="View" variant="ghost" onPress={() => void expand(a)} testID={`view-${a.id}`} />) },
  ];
  const d = open?.detail?.details ?? null;

  // One button for the whole request until a line is changed or rejected.
  const asked = (open?.detail?.details?.lines ?? []).filter((l) => l.status !== 'rejected');
  const changed = asked.some((l) => { const x = drafts[l.id]; return x && (x.rejectReason !== null || Number(x.qty) !== l.qtyApproved); });
  const approveTitle = changed ? 'Save My Decision' : asked.length > 1 ? `Approve All ${asked.length} Lines` : 'Approve';

  return (
    <AppScreen
      title="My approvals"
      onBack={() => navigation.navigate('Dashboard')}
      crumbs={[{ label: 'Dashboard', onPress: () => navigation.navigate('Dashboard') }, { label: 'Approvals' }]}
      right={
        <View style={styles.row}>
          <Button title="Delegate" variant="ghost" onPress={() => navigation.navigate('Delegations')} testID="open-delegations" />
          {can(user, PERMS.APPROVAL_MANAGE) ? <Button title="Settings" variant="ghost" onPress={() => navigation.navigate('ApprovalSettings')} testID="open-approval-settings" /> : null}
        </View>
      }
      testID="approvals-screen"
    >
      <ChoiceChips label="Show" value={tab} onChange={(v) => { setOpen(null); setTab(v as Tab); }} options={TABS} testID="approvals-tab" />
      {items?.length ? (
        <View style={styles.gap}>
          {options.projects.length > 1 ? <ChoiceChips label="Project" value={f.project} onChange={set('project')} options={[{ value: '', label: 'All' }, ...options.projects]} testID="approvals-project" /> : null}
          {options.types.length > 1 ? <ChoiceChips label="Request type" value={f.type} onChange={set('type')} options={[{ value: '', label: 'All' }, ...options.types]} testID="approvals-type" /> : null}
          {waiting && options.levels.length > 1 ? <ChoiceChips label="Approval level" value={f.level} onChange={set('level')} options={[{ value: '', label: 'All' }, ...options.levels]} testID="approvals-level" /> : null}
          <View style={styles.row}>
            <View style={styles.flex}><TextField label="From (YYYY-MM-DD)" value={f.from} onChangeText={set('from')} testID="approvals-from" /></View>
            <View style={styles.flex}><TextField label="To (YYYY-MM-DD)" value={f.to} onChangeText={set('to')} testID="approvals-to" /></View>
          </View>
        </View>
      ) : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!items && !error ? <ActivityIndicator /> : null}
      {items?.length === 0 ? <EmptyState title={waiting ? 'No approvals waiting' : 'Nothing decided by you yet'} /> : null}
      {problem ? <ErrorBanner message={problem} testID="approval-problem" /> : null}
      {items?.length ? (
        <DataTable
          testID="approvals"
          columns={cols}
          rows={rows}
          keyOf={(a) => a.id}
          serial
          search={f.q}
          exportName={waiting ? 'Approvals waiting' : 'Approvals decided'}
          empty="No requests match these filters."
          toolbar={<TextField label="Search request, project, person" value={f.q} onChangeText={set('q')} testID="approvals-search" />}
          rowTestID={(a) => `approval-${a.transactionNumber}`}
          onRowPress={(a) => void expand(a)}
        />
      ) : null}
      {open ? (
        <View style={styles.card} testID="approval-detail">
          <View style={styles.row}>
            <Text style={styles.title}>{open.item.transactionNumber} · {typeLabel(open.item.transactionType)}</Text>
            <StatusChip label={typeLabel(open.item.status)} tone={statusTone(open.item.status)} />
            <Button title="Close" variant="ghost" onPress={() => setOpen(null)} testID="approval-close" />
          </View>
          <Text style={styles.text}>{project(open.item)} · {open.item.requesterName ?? '—'} · {open.item.amount == null ? '' : `${formatMoney(open.item.amount)} · `}{level(open.item)}</Text>
          {d?.kind === 'requisition' && d.requisitionId ? <Button title="Open the material request" variant="outline" onPress={() => navigation.navigate('RequisitionDetail', { id: d.requisitionId ?? '' })} testID="approval-open-mr" style={styles.self} /> : null}
          {!open.detail && !problem ? <ActivityIndicator /> : null}
          <ApprovalDetails d={d} onOpenLp={(lpId) => navigation.navigate('LocalPurchaseDetail', { id: lpId })} />
          {d?.parent ? <Text style={styles.text} testID="approval-additional">Additional material for {d.parent.number}{d.additionalReason ? `. Why: ${d.additionalReason}` : ''}</Text> : null}
          {waiting && d?.kind === 'requisition' && d.requisitionId ? <StockAvailabilityPanel requisitionId={d.requisitionId} /> : null}
          {waiting && d?.lines ? <RequisitionLineDecisions lines={d.lines} drafts={drafts} onChange={(lineId, x) => setDrafts((v) => ({ ...v, [lineId]: x }))} /> : null}
          {d?.requisitionId && d.attachments?.length ? <AttachmentList items={d.attachments} onError={setProblem} fetchFile={(a) => requisitionApi.downloadAttachment(d.requisitionId ?? '', a)} /> : null}
          {d?.expenseId && d.attachments?.length ? <AttachmentList items={d.attachments} onError={setProblem} fetchFile={(a) => expenseApi.downloadAttachment(d.expenseId ?? '', a)} /> : null}
          <Text style={styles.title}>Approval history</Text>
          <ApprovalHistory items={open.detail?.history ?? open.item.history ?? []} testID={`history-${open.item.id}`} />
          {problem ? <ErrorBanner message={problem} testID="approval-problem-here" /> : null}
          {waiting ? (
            <>
              <TextField label="Comment (required to reject or send back)" value={comment} onChangeText={setComment} testID="approval-comment" />
              <View style={styles.row}>
                <Button title={approveTitle} onPress={() => act(open.item.id, 'approve')} loading={acting === `${open.item.id}:approve`} testID={`approve-${open.item.id}`} />
                <Button title="Request changes" variant="outline" onPress={() => act(open.item.id, 'send_back')} loading={acting === `${open.item.id}:send_back`} testID={`send-back-${open.item.id}`} />
                <Button title="Reject" variant="ghost" onPress={() => act(open.item.id, 'reject')} loading={acting === `${open.item.id}:reject`} testID={`reject-${open.item.id}`} />
              </View>
              <ForwardApproval approvalId={open.item.id} onDone={() => { setOpen(null); void load(); }} />
            </>
          ) : null}
        </View>
      ) : null}
    </AppScreen>
  );
}
const styles = StyleSheet.create({
  gap: { gap: spacing.sm }, flex: { flexGrow: 1, flexBasis: 200 }, self: { alignSelf: 'flex-start' },
  card: { borderWidth: 1, borderColor: colors.primary, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.text }, text: { color: colors.textMuted },
});
