import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, spacing } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canEditBoq, PERMS } from '../../../shared/permissions';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { projectFinanceApi, type BoqHeader, type BoqHeaderDetail, type BoqHistory } from '../../projectFinance/projectFinanceApi';
import { projectApi } from '../api/projectApi';
import { ProjectBoqPanel } from './ProjectBoqPanel';
import { BoqRequirementPanel } from './BoqRequirementPanel';
import { BoqExecutionPanel } from './BoqExecutionPanel';
import { FinancialOverviewPanel } from './FinancialOverviewPanel';
import { BoqItemForm } from './BoqItemForm';
import type { Project } from '../types';

type Props = { project: Project; navigation: NativeStackNavigationProp<RootStackParamList>; onChanged: () => void };
const STATUS: Record<BoqHeader['status'], string> = { draft: 'Draft', submitted: 'Awaiting approval', approved: 'Approved', rejected: 'Rejected', revision_required: 'Revision required' };
const TONE = { draft: 'neutral', submitted: 'warning', approved: 'success', rejected: 'danger', revision_required: 'warning' } as const;
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '—');

// BOQ Management: the project's BOQs (tender and addenda) in one list; open one to work on it.
export function BoqListPanel({ project, navigation, onChanged }: Props) {
  const id = project.id;
  const { user } = useAuth();
  const [boqs, setBoqs] = useState<BoqHeader[] | null>(null);
  const [openId, setOpenId] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');

  const load = useCallback(async () => {
    try { setBoqs(await projectFinanceApi.boqs(id)); } catch (e) { setProblem(e instanceof ApiError ? e.message : 'Could not load the BOQ list'); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    setProblem('');
    try {
      const b = await projectFinanceApi.createBoq(id, { name });
      setName(''); setCreating(false); await load(); setOpenId(b.id);
    } catch (e) { setProblem(e instanceof ApiError ? e.message : 'Could not create the BOQ'); }
  };

  const money = (v?: number) => (v === undefined ? '—' : formatMoney(v));
  const cols: Column<BoqHeader>[] = [
    { key: 'number', label: 'BOQ no.', width: 90, render: (b) => b.number, sort: (b) => b.number, search: (b) => b.number },
    { key: 'name', label: 'BOQ name', width: 240, render: (b) => b.name, sort: (b) => b.name, search: (b) => b.name },
    { key: 'type', label: 'Type', width: 90, render: (b) => (b.type === 'tender' ? 'Tender' : 'Addendum') },
    { key: 'items', label: 'Items', width: 70, align: 'right', render: (b) => formatNumber(b.itemCount) },
    { key: 'total', label: 'Total amount', width: 130, align: 'right', render: (b) => money(b.finalValue), sort: (b) => b.finalValue ?? 0 },
    { key: 'status', label: 'Status', width: 150, render: (b) => <StatusChip label={STATUS[b.status]} tone={TONE[b.status]} />, csv: (b) => STATUS[b.status] },
    { key: 'created', label: 'Created', width: 100, render: (b) => day(b.createdAt), sort: (b) => b.createdAt },
    { key: 'by', label: 'Created by', width: 130, render: (b) => b.createdBy?.name ?? '—' },
    { key: 'rev', label: 'Rev.', width: 50, align: 'right', render: (b) => String(b.revisionNo) },
    { key: 'open', label: '', width: 80, noExport: true, render: (b) => <Button title={openId === b.id ? 'Close' : 'Open'} variant="ghost" onPress={() => setOpenId(openId === b.id ? '' : b.id)} testID={`boq-open-${b.number}`} /> },
  ];
  const opened = boqs?.find((b) => b.id === openId);
  const tenderOpen = opened?.type === 'tender';

  return (
    <View style={styles.wrap} testID="boq-list-panel">
      <View style={styles.head}>
        <Text style={styles.section}>BOQs of this project</Text>
        {canEditBoq(user) ? <Button title="+ Create New BOQ" onPress={() => setCreating((v) => !v)} testID="boq-create-toggle" /> : null}
      </View>
      {problem ? <ErrorBanner message={problem} testID="boq-list-error" /> : null}
      {creating ? (
        <View style={styles.form}>
          <TextField label="New addendum BOQ name" value={name} onChangeText={setName} placeholder="e.g. Additional ducting work" testID="boq-create-name" />
          <Text style={styles.muted}>The original Tendering BOQ remains BOQ-001. Each new BOQ is an independent addendum with its own number, items, approval and history.</Text>
          <View style={styles.row}>
            <Button title="Create" onPress={create} disabled={name.trim().length < 2} testID="boq-create-save" />
            <Button title="Cancel" variant="ghost" onPress={() => setCreating(false)} />
          </View>
        </View>
      ) : null}
      <DataTable columns={cols} rows={boqs ?? []} keyOf={(b) => b.id} testID="boq-list" cardTestID="boq-list-cards" rowTestID={(b) => `boq-list-row-${b.number}`} empty="No BOQs yet." />
      {tenderOpen ? <ProjectBoqPanel project={project} navigation={navigation} onChanged={() => { void load(); onChanged(); }} /> : null}
      {opened && !tenderOpen ? <BoqDetail key={opened.id} project={project} boqId={opened.id} onChanged={() => { void load(); onChanged(); }} /> : null}
      {opened ? <BoqRequirementPanel key={`${opened.id}-${opened.status}-${opened.itemCount}`} projectId={id} boqId={opened.id} canGenerate={canEditBoq(user)} /> : null}
      <FinancialOverviewPanel projectId={id} />
      <BoqExecutionPanel projectId={id} />
      {!opened ? <Text style={styles.muted}>Open a BOQ to see and edit its items.</Text> : null}
    </View>
  );
}

// An addendum BOQ: its own items, totals (discount and tax) and comments.
function BoqDetail({ project, boqId, onChanged }: { project: Project; boqId: string; onChanged: () => void }) {
  const { user } = useAuth();
  const [d, setD] = useState<BoqHeaderDetail | null>(null);
  const [adding, setAdding] = useState(false);
  const [comment, setComment] = useState('');
  const [problem, setProblem] = useState('');
  const [history, setHistory] = useState<BoqHistory | null>(null);
  const [revising, setRevising] = useState<BoqHeaderDetail['items'][number] | null>(null);
  const [revQty, setRevQty] = useState('');
  const [revReason, setRevReason] = useState('');
  const act = async (fn: () => Promise<BoqHeaderDetail>) => {
    setProblem('');
    try { setD(await fn()); setRevising(null); setRevReason(''); setHistory(null); onChanged(); } catch (e) { setProblem(e instanceof ApiError ? e.message : 'That did not work'); }
  };
  const load = useCallback(async () => { try { setD(await projectFinanceApi.boq(project.id, boqId)); } catch (e) { setProblem(e instanceof ApiError ? e.message : 'Could not load this BOQ'); } }, [project.id, boqId]);
  useEffect(() => { void load(); }, [load]);
  if (!d) return problem ? <ErrorBanner message={problem} /> : null;
  const editable = canEditBoq(user) && ['draft', 'rejected', 'revision_required'].includes(d.status);
  const canSubmit = (can(user, PERMS.PROJECT_MANAGE) || user?.role === 'owner') && ['draft', 'rejected', 'revision_required'].includes(d.status) && d.itemCount > 0;
  const canRevise = canEditBoq(user) && d.status === 'approved';
  const nextSerial = `${d.number.replace('BOQ-', '')}.${d.items.length + 1}`;
  const cols: Column<BoqHeaderDetail['items'][number]>[] = [
    { key: 'serialNo', label: 'S.No', width: 70, render: (i) => i.serialNo, sort: (i) => i.serialNo },
    { key: 'description', label: 'Description', width: 300, render: (i) => i.description, search: (i) => i.description },
    { key: 'unit', label: 'Unit', width: 70, render: (i) => i.unit },
    { key: 'quantity', label: 'Qty', width: 90, align: 'right', render: (i) => formatNumber(i.quantity) },
    ...(d.finalValue === undefined ? [] : [
      { key: 'rate', label: 'Rate', width: 110, align: 'right' as const, render: (i: { rate?: number }) => formatMoney(i.rate ?? 0) },
      { key: 'amount', label: 'Amount', width: 130, align: 'right' as const, render: (i: { quantity: number; rate?: number }) => formatMoney(i.quantity * (i.rate ?? 0)) },
    ]),
  ];
  return (
    <View style={styles.wrap} testID="boq-detail">
      <View style={styles.head}>
        <Text style={styles.section}>{d.number} · {d.name}</Text>
        <StatusChip label={STATUS[d.status]} tone={TONE[d.status]} />
        {editable ? <Button title="Add item" onPress={() => setAdding(true)} testID="boq-detail-add" /> : null}
        {canSubmit ? <Button title={user?.role === 'owner' ? 'Approve & lock BOQ' : 'Submit for approval'} variant="outline" onPress={() => act(() => projectFinanceApi.submitBoq(project.id, boqId))} testID="boq-detail-submit" /> : null}
        <Button title={history ? 'Hide history' : 'History'} variant="ghost" onPress={async () => setHistory(history ? null : await projectFinanceApi.boqHistory(project.id, boqId))} testID="boq-detail-history" />
      </View>
      {d.finalValue !== undefined ? <Text style={styles.muted} testID="boq-detail-totals">Subtotal {formatMoney(d.subtotal ?? 0)} · discount {d.discountPct}% {formatMoney(d.discount ?? 0)} · tax {d.taxPct}% {formatMoney(d.tax ?? 0)} · final {formatMoney(d.finalValue)}</Text> : null}
      {d.status !== 'approved' ? <Text style={styles.muted}>This BOQ does not count toward the contract value until it is approved.</Text> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      {adding ? (
        <BoqItemForm
          format={project.boqFormat ?? 'sitc'}
          suggestedSerial={nextSerial}
          onCancel={() => setAdding(false)}
          onSave={async (input) => { await projectApi.addItem(project.id, { ...input, boqId }); setAdding(false); await load(); onChanged(); }}
        />
      ) : null}
      {canRevise ? <Text style={styles.muted}>This BOQ is approved and locked. Tap an item to request a revision.</Text> : null}
      {revising ? (
        <View style={styles.form} testID="boq-revise-form">
          <Text style={styles.muted}>Revise S.No {revising.serialNo} - {revising.description} (now {formatNumber(revising.quantity)} {revising.unit})</Text>
          <TextField label="New quantity" value={revQty} onChangeText={setRevQty} keyboardType="numeric" testID="boq-revise-qty" />
          <TextField label="Reason" value={revReason} onChangeText={setRevReason} testID="boq-revise-reason" />
          <View style={styles.row}>
            <Button title="Request revision" disabled={revReason.trim().length < 5 || !(Number(revQty) >= 0) || revQty === ''} onPress={() => act(() => projectFinanceApi.reviseBoq(project.id, boqId, { reason: revReason.trim(), changes: [{ action: 'update', workOrderItemId: revising.id, quantity: Number(revQty) }] }))} testID="boq-revise-save" />
            <Button title="Cancel" variant="ghost" onPress={() => setRevising(null)} />
          </View>
        </View>
      ) : null}
      <DataTable columns={cols} rows={d.items} keyOf={(i) => i.id} testID="boq-detail-items" empty="No items in this BOQ yet." onRowPress={canRevise ? (i) => { setRevising(i); setRevQty(String(i.quantity)); } : undefined} />
      {history ? (
        <View style={styles.form} testID="boq-history">
          {history.revisions.map((r) => <Text key={r.id} style={styles.muted}>Revision {r.revisionNo} ({r.status.replace('_', ' ')}): {r.reason}</Text>)}
          {history.audit.map((a, n) => <Text key={n} style={styles.muted}>{a.at.slice(0, 16).replace('T', ' ')} - {a.action.replace('_', ' ')}{a.by ? ` by ${a.by}` : ''}{a.remarks ? ` - ${a.remarks}` : ''}</Text>)}
        </View>
      ) : null}
      <View style={styles.form}>
        {d.comments.map((c) => <Text key={c.id} style={styles.muted}>{c.by}: {c.text}</Text>)}
        <TextField label="Comment" value={comment} onChangeText={setComment} testID="boq-comment-text" />
        <Button title="Add comment" variant="outline" disabled={!comment.trim()} onPress={async () => { setD(await projectFinanceApi.commentBoq(project.id, boqId, comment.trim())); setComment(''); }} testID="boq-comment-add" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap', justifyContent: 'space-between', marginTop: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  form: { gap: spacing.sm },
  section: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
