import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, spacing } from '../../../shared/designSystem';
import { formatDate, formatDateTime, formatMoney, formatNumber } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canCreateBoq, canEditBoq, PERMS } from '../../../shared/permissions';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { FormGrid, Panel, Tabs, WideField } from '../../../shared/ui/page';
import { projectFinanceApi, type BoqHeader, type BoqHeaderDetail, type BoqHistory } from '../../projectFinance/projectFinanceApi';
import { projectApi } from '../api/projectApi';
import { ProjectBoqPanel } from './ProjectBoqPanel';
import { BoqLinks, plainFrame, Strip, type BoqFrame } from './BoqFrame';
import { SetReminder } from '../../reminder/SetReminder';
import { BoqItemForm } from './BoqItemForm';
import { BoqItemsEntry } from './BoqItemsEntry';
import { BoqAssignment } from './BoqAssignment';
import { BoqAssignCell } from './BoqAssignCell';
import { BOQ_FORMAT_LABEL, type BoqFormat, type Project } from '../types';

// startCreating: opened from "+ Create BOQ", so the create form is already showing.
// frame: puts the open BOQ's name, buttons and content in the page. about: more of the project, shown at the end.
type Props = { project: Project; frame?: BoqFrame; about?: ReactNode; navigation: NativeStackNavigationProp<RootStackParamList>; onChanged: () => void; startCreating?: boolean };
const FORMATS: { value: BoqFormat; label: string; hint: string }[] = [
  { value: 'sitc', label: 'SITC', hint: 'One rate per line' },
  { value: 'supply_installation', label: 'Supply + Installation', hint: 'Separate supply and installation rates' },
];
const OPEN = ['draft', 'rejected', 'revision_required'];
const STATUS: Record<BoqHeader['status'], string> = { draft: 'Draft', submitted: 'Pending Approval', approved: 'Approved', rejected: 'Rejected', revision_required: 'Reapproval Required' };
const TONE = { draft: 'neutral', submitted: 'warning', approved: 'success', rejected: 'danger', revision_required: 'warning' } as const;
const day = (iso: string | null) => (iso ? formatDate(iso) : '—');

// The BOQ of a project. With one BOQ its sheet is the page; with more (tender and addenda) they are chosen above it.
// Under it: the list of BOQs, who each is given to, and a new one.
export function BoqListPanel({ project, frame = plainFrame, about, navigation, onChanged, startCreating = false }: Props) {
  const id = project.id;
  const { user } = useAuth();
  const [boqs, setBoqs] = useState<BoqHeader[] | null>(null);
  const [openId, setOpenId] = useState('');
  const [creating, setCreating] = useState(startCreating);
  const [name, setName] = useState('');
  const [format, setFormat] = useState<BoqFormat | ''>('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const load = useCallback(async () => {
    try { setBoqs(await projectFinanceApi.boqs(id)); } catch (e) { setProblem(e instanceof ApiError ? e.message : 'Could not load the BOQ list'); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  // Coming back from Approvals: show the decided status without a page reload.
  useEffect(() => navigation.addListener?.('focus', () => { void load(); }), [navigation, load]);

  const create = async () => {
    if (!format || saving) return;
    setProblem('');
    setSaving(true);
    try {
      const b = await projectFinanceApi.createBoq(id, { name: name.trim(), pricingFormat: format });
      setName(''); setFormat(''); setCreating(false); await load(); setOpenId(b.id); onChanged();
    } catch (e) { setProblem(e instanceof ApiError ? e.message : 'Could not create the BOQ'); } finally { setSaving(false); }
  };

  const money = (v?: number) => (v === undefined ? '—' : formatMoney(v));
  const cols: Column<BoqHeader>[] = [
    { key: 'number', label: 'BOQ No.', width: 90, render: (b) => b.number, sort: (b) => b.number, search: (b) => b.number },
    { key: 'name', label: 'BOQ Name', width: 240, render: (b) => b.name, sort: (b) => b.name, search: (b) => b.name },
    { key: 'type', label: 'Type', width: 90, render: (b) => (b.type === 'tender' ? 'Tender' : 'Addendum') },
    { key: 'format', label: 'Format', width: 170, render: (b) => (b.pricingFormat ? BOQ_FORMAT_LABEL[b.pricingFormat] : '—'), csv: (b) => (b.pricingFormat ? BOQ_FORMAT_LABEL[b.pricingFormat] : '') },
    { key: 'items', label: 'Items', width: 70, align: 'right', render: (b) => formatNumber(b.itemCount) },
    { key: 'total', label: 'Total Amount', width: 130, hidden: !(boqs ?? []).some((b) => b.finalValue !== undefined), align: 'right', render: (b) => money(b.finalValue), sort: (b) => b.finalValue ?? 0 },
    { key: 'status', label: 'Status', width: 150, render: (b) => <StatusChip label={STATUS[b.status]} tone={TONE[b.status]} />, csv: (b) => STATUS[b.status] },
    { key: 'created', label: 'Created', width: 100, render: (b) => day(b.createdAt), sort: (b) => b.createdAt },
    { key: 'by', label: 'Created By', width: 130, render: (b) => b.createdBy?.name ?? '—' },
    { key: 'assigned', label: 'Given To', width: 170, csv: (b) => b.assignedTo?.name ?? '', search: (b) => b.assignedTo?.name ?? '',
      // The answer of the assignment is put straight into the row: no reload of the list.
      render: (b) => <BoqAssignCell project={project} boq={b} onAssigned={(u) => setBoqs((all) => (all ?? []).map((x) => (x.id === u.id ? { ...x, assignedTo: u.assignedTo, assignedBy: u.assignedBy, assignedAt: u.assignedAt } : x)))} /> },
    { key: 'rev', label: 'Changed', width: 80, align: 'right', render: (b) => String(b.revisionNo) },
    { key: 'open', label: '', width: 80, noExport: true, render: (b) => <Button title="Open" variant="outline" onPress={() => setOpenId(b.id)} testID={`boq-open-${b.number}`} /> },
  ];
  // BOQ-001 is only a reserved number until it is created with a name and a pricing format.
  const created = (boqs ?? []).filter((b) => b.pricingFormat !== null || b.itemCount > 0);
  const first = boqs !== null && !created.length;
  const opened = created.find((b) => b.id === openId) ?? created.find((b) => b.type === 'tender') ?? created[0];
  const tenderOpen = opened?.type === 'tender';
  // A BOQ just created has no items yet: they are entered here, several rows at once.
  // Someone given "Create BOQs" works on the BOQs they created.
  const own = (b: BoqHeader) => can(user, PERMS.BOQ_CREATE) && b.createdBy?.id === user?.id;
  const firstEntry = opened && opened.pricingFormat && opened.itemCount === 0 && (canEditBoq(user) || own(opened)) && OPEN.includes(opened.status) && !opened.locked;
  const seq = opened ? opened.number.replace('BOQ-', '') : '';

  const more = (
    <>
      {opened && firstEntry ? (
        <BoqItemsEntry key={`entry-${opened.id}`} format={opened.pricingFormat ?? 'sitc'} serialFor={(n) => (tenderOpen ? String(n + 1) : `${seq}.${n + 1}`)}
          onSave={async (rows, key) => { await projectFinanceApi.addBoqItems(id, opened.id, rows, key); await load(); onChanged(); }} />
      ) : null}
      {opened ? <BoqAssignment key={`assign-${opened.id}-${opened.assignedTo?.id ?? ''}`} project={project} boq={opened} /> : null}
      <Panel title="BOQs Of This Project" testID="boq-list-panel" right={canCreateBoq(user) ? <Button title="Create BOQ" icon="plus" variant="outline" onPress={() => setCreating((v) => !v)} testID="boq-create-toggle" /> : null}>
        {problem ? <ErrorBanner message={problem} testID="boq-list-error" /> : null}
        {creating ? (
          <FormGrid>
            <TextField label="BOQ Name" value={name} onChangeText={setName} placeholder={first ? 'e.g. Original Tender BOQ' : 'e.g. Additional ducting work'} testID="boq-create-name" />
            <ChoiceChips label="How It Is Priced" value={format} onChange={(v) => setFormat(v as BoqFormat)} options={FORMATS} testID="boq-create-format" />
            <WideField>
              <View style={styles.form}>
                <Text style={styles.muted}>{first ? 'This is the Tender BOQ (BOQ-001) of the project.' : 'BOQ-001 stays the Tender BOQ. A new BOQ has its own number, items, approval and history.'}</Text>
                {!format ? <Text style={styles.muted} testID="boq-create-format-needed">Choose how it is priced to create the BOQ.</Text> : null}
                <View style={styles.row}>
                  <Button title="Cancel" variant="outline" onPress={() => setCreating(false)} testID="boq-create-cancel" />
                  <Button title="Create" onPress={create} loading={saving} disabled={name.trim().length < 2 || !format || saving} testID="boq-create-save" />
                </View>
              </View>
            </WideField>
          </FormGrid>
        ) : null}
        <DataTable columns={cols} rows={created} keyOf={(b) => b.id} testID="boq-list" cardTestID="boq-list-cards" rowTestID={(b) => `boq-list-row-${b.number}`} empty={!boqs ? 'Loading…' : canCreateBoq(user) ? 'No BOQs yet. Create the first BOQ.' : 'No BOQ is open to you in this project yet.'} />
        {opened ? <SetReminder key={`rem-${opened.id}`} module="boq" recordId={opened.id} recordLabel={`${opened.number} ${opened.name}`} onOpenAll={() => navigation.navigate('Reminders')} testID="boq-reminder" /> : null}
        {about}
      </Panel>
    </>
  );
  const chooser = created.length > 1 ? <Tabs label="Which BOQ" value={opened?.id ?? ''} onChange={setOpenId} options={created.map((b) => ({ value: b.id, label: `${b.number.replace('BOQ-', 'BOQ ')}, ${b.name}` }))} testID="boq-choose" /> : null;
  const inner: BoqFrame = (p) => frame({ ...p, children: <View style={styles.wrap}>{p.children}{p.alone ? null : more}</View> });
  const changed = () => { void load(); onChanged(); };
  if (tenderOpen && opened) return <ProjectBoqPanel key={`${opened.id}-${opened.itemCount ? 'items' : 'empty'}`} project={project} format={opened.pricingFormat ?? 'sitc'} boqId={opened.id} byRule={opened.approvalRule === 'creator'} own={own(opened)} assigneeId={opened.assignedTo?.id} frame={inner} chooser={chooser} navigation={navigation} onChanged={changed} />;
  if (opened) return <BoqDetail key={`${opened.id}-${opened.itemCount ? 'items' : 'empty'}`} project={project} boqId={opened.id} frame={inner} chooser={chooser} navigation={navigation} onChanged={changed} />;
  return inner({ links: <BoqLinks project={project} active="items" navigation={navigation} />, children: null });
}

// An addendum BOQ: its own items, totals (discount and tax) and comments.
function BoqDetail({ project, boqId, frame, chooser, navigation, onChanged }: { project: Project; boqId: string; frame: BoqFrame; chooser: ReactNode; navigation: Props['navigation']; onChanged: () => void }) {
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
  // Coming back from Approvals: show the decided status without a page reload.
  useEffect(() => navigation.addListener?.('focus', () => { void load(); }), [navigation, load]);
  const links = <BoqLinks project={project} active="items" navigation={navigation} />;
  if (!d) return frame({ links, children: <>{chooser}{problem ? <ErrorBanner message={problem} /> : null}</> });
  const own = can(user, PERMS.BOQ_CREATE) && d.createdBy?.id === user?.id;
  const editable = (canEditBoq(user) || own) && OPEN.includes(d.status);
  const format = d.pricingFormat ?? 'sitc';
  const split = format === 'supply_installation';
  const canSubmit = (can(user, PERMS.PROJECT_MANAGE) || user?.role === 'owner' || (own && d.approvalRule === 'creator')) && ['draft', 'rejected', 'revision_required'].includes(d.status) && d.itemCount > 0;
  const canRevise = canEditBoq(user) && d.status === 'approved';
  const nextSerial = `${d.number.replace('BOQ-', '')}.${d.items.length + 1}`;
  const cols: Column<BoqHeaderDetail['items'][number]>[] = [
    { key: 'serialNo', label: 'S.No', width: 70, render: (i) => i.serialNo, sort: (i) => i.serialNo },
    { key: 'description', label: 'Description', width: 300, render: (i) => i.description, search: (i) => i.description },
    { key: 'unit', label: 'Unit', width: 70, render: (i) => i.unit },
    { key: 'quantity', label: 'Qty', width: 90, align: 'right', render: (i) => formatNumber(i.quantity) },
    ...(d.finalValue === undefined ? [] : [
      ...(split ? [
        { key: 'supplyRate', label: 'Supply rate', width: 110, align: 'right' as const, render: (i: Item) => formatMoney(i.supplyRate ?? 0) },
        { key: 'installationRate', label: 'Install. rate', width: 110, align: 'right' as const, render: (i: Item) => formatMoney(i.installationRate ?? 0) },
      ] : []),
      { key: 'rate', label: split ? 'Rate (S + I)' : 'SITC rate', width: 110, align: 'right' as const, render: (i: { rate?: number }) => formatMoney(i.rate ?? 0) },
      { key: 'amount', label: 'Amount', width: 130, align: 'right' as const, render: (i: { quantity: number; rate?: number; amount?: number }) => formatMoney(i.amount ?? i.quantity * (i.rate ?? 0)) },
    ]),
  ];
  const right = (
    <>
      {editable ? <Button title="Upload BOQ" icon="upload" variant="outline" onPress={() => navigation.navigate('BoqImport', { id: project.id, boqId })} testID="boq-detail-import" /> : null}
      {editable ? <Button title="Add Row" icon="plus" variant="outline" onPress={() => setAdding(true)} testID="boq-detail-add" /> : null}
      {canSubmit ? <Button title={user?.role === 'owner' ? 'Approve BOQ' : 'Send For Approval'} onPress={() => act(() => projectFinanceApi.submitBoq(project.id, boqId))} testID="boq-detail-submit" /> : null}
    </>
  );
  return frame({ links, right, children: (
    <View style={styles.wrap} testID="boq-detail">
      {chooser}
      <View style={styles.head}>
        <Text style={styles.section}>{d.number}, {d.name}</Text>
        <StatusChip label={STATUS[d.status]} tone={TONE[d.status]} />
        <Text style={styles.muted} testID="boq-detail-format">{BOQ_FORMAT_LABEL[format]}</Text>
      </View>
      {d.finalValue !== undefined ? (
        <Strip testID="boq-detail-totals" items={[
          { label: 'Subtotal', value: formatMoney(d.subtotal ?? 0) }, { label: `Discount ${d.discountPct}%`, value: formatMoney(d.discount ?? 0) },
          { label: `Tax ${d.taxPct}%`, value: formatMoney(d.tax ?? 0) }, { label: 'Final Total', value: formatMoney(d.finalValue) },
        ]} />
      ) : null}
      {d.status !== 'approved' ? <Text style={styles.muted}>This BOQ is not part of the contract value until it is approved.</Text> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      {adding ? (
        <BoqItemForm
          format={format}
          suggestedSerial={nextSerial}
          onCancel={() => setAdding(false)}
          onSave={async (input) => { await projectApi.addItem(project.id, { ...input, boqId }); setAdding(false); await load(); onChanged(); }}
        />
      ) : null}
      {canRevise ? <Text style={styles.muted}>This BOQ is approved. Press an item to ask for a change.</Text> : null}
      {revising ? (
        <View style={styles.form} testID="boq-revise-form">
          <Text style={styles.muted}>Change {revising.serialNo} {revising.description} (now {formatNumber(revising.quantity)} {revising.unit})</Text>
          <TextField label="New Quantity" value={revQty} onChangeText={setRevQty} keyboardType="numeric" testID="boq-revise-qty" />
          <TextField label="Reason" value={revReason} onChangeText={setRevReason} testID="boq-revise-reason" />
          <View style={styles.row}>
            <Button title="Send For Approval" disabled={revReason.trim().length < 5 || !(Number(revQty) >= 0) || revQty === ''} onPress={() => act(() => projectFinanceApi.reviseBoq(project.id, boqId, { reason: revReason.trim(), changes: [{ action: 'update', workOrderItemId: revising.id, quantity: Number(revQty) }] }))} testID="boq-revise-save" />
            <Button title="Cancel" variant="ghost" onPress={() => setRevising(null)} />
          </View>
        </View>
      ) : null}
      <DataTable columns={cols} rows={d.items} keyOf={(i) => i.id} testID="boq-detail-items" empty="No items in this BOQ yet." onRowPress={canRevise ? (i) => { setRevising(i); setRevQty(String(i.quantity)); } : undefined} />
      <Panel title="Comments And History" right={<Button title={history ? 'Hide History' : 'History'} variant="outline" onPress={async () => setHistory(history ? null : await projectFinanceApi.boqHistory(project.id, boqId))} testID="boq-detail-history" />}>
        {history ? (
          <View style={styles.form} testID="boq-history">
            {history.revisions.map((r) => <Text key={r.id} style={styles.muted}>Change {r.revisionNo} ({r.status.replace('_', ' ')}): {r.reason}</Text>)}
            {history.audit.map((a, n) => <Text key={n} style={styles.muted}>{formatDateTime(a.at)}, {a.action.replace('_', ' ')}{a.by ? ` by ${a.by}` : ''}{a.remarks ? `: ${a.remarks}` : ''}</Text>)}
          </View>
        ) : null}
        {d.comments.map((c) => <Text key={c.id} style={styles.muted}>{c.by}: {c.text}</Text>)}
        <TextField label="Comment" value={comment} onChangeText={setComment} testID="boq-comment-text" />
        <View style={styles.row}><Button title="Add Comment" variant="outline" disabled={!comment.trim()} onPress={async () => { setD(await projectFinanceApi.commentBoq(project.id, boqId, comment.trim())); setComment(''); }} testID="boq-comment-add" /></View>
      </Panel>
    </View>
  ) });
}

type Item = BoqHeaderDetail['items'][number];

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  row: { flexDirection: 'row', gap: spacing.sm },
  form: { gap: spacing.sm },
  section: { fontSize: 17, fontWeight: '600', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
