import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { colors, radius } from '../../shared/designSystem';
import { brandName, formatDate, parseNumber, todayLocal } from '../../shared/format';
import { can, PERMS } from '../../shared/permissions';
import { useAuth } from '../../shared/store/useAuthStore';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { Dialog } from '../../shared/ui/Dialog';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Bar, FormGrid, List, SearchBox, Two, useWide, WideField } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { useAction, useData } from '../inventory/ui';
import { DateField } from '../invoice/components/DateField';
import { invoiceApi, openPrint } from '../invoice/invoiceApi';
import { rupees } from '../invoice/money';
import { procurementApi } from '../procurement/api/procurementApi';
import { projectApi } from '../project/api/projectApi';
import { notesApi, type Note, type NoteIn, type NoteRequest } from './receivablesApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Notes'>;
type LineDraft = { description: string; qty: string; rate: string; gstRate: string; hsnSac: string };
const blankLine = (): LineDraft => ({ description: '', qty: '1', rate: '', gstRate: '18', hsnSac: '' });
const STATUS: Record<Note['status'], { label: string; tone: 'success' | 'info' | 'danger' | 'neutral' | 'warning' }> = {
  issued: { label: 'Sent', tone: 'success' }, pending_approval: { label: 'Waiting For Approval', tone: 'warning' }, sent_back: { label: 'Sent Back', tone: 'warning' }, rejected: { label: 'Rejected', tone: 'danger' }, cancelled: { label: 'Cancelled', tone: 'neutral' },
};
const against = (n: Note) => n.invoice?.number ?? n.supplierInvoice?.number ?? 'No bill';
const kindOf = (n: Note) => (n.kind === 'credit' ? 'Credit Note' : 'Debit Note');
const COLS: Column<Note>[] = [
  { key: 'party', label: 'Note', width: 210, render: (n) => <Two title={`${kindOf(n)} ${n.label}`} sub={brandName(n.party?.name)} />, csv: (n) => `${kindOf(n)} ${n.label}, ${n.party?.name ?? ''}`, sort: (n) => n.label, search: (n) => `${n.label} ${n.party?.name ?? ''}` },
  { key: 'against', label: 'For Bill', width: 140, render: against },
  { key: 'date', label: 'Date', width: 110, render: (n) => formatDate(n.noteDate), sort: (n) => n.noteDate },
  { key: 'reason', label: 'Reason', width: 200, render: (n) => `${n.reason}${n.cancelled ? `. Cancelled: ${n.cancelled.reason}` : ''}` },
  { key: 'gst', label: 'GST', width: 100, align: 'right', render: (n) => rupees(n.cgst + n.sgst + n.igst), csv: (n) => n.cgst + n.sgst + n.igst },
  { key: 'total', label: 'Amount', width: 110, align: 'right', render: (n) => rupees(n.total), csv: (n) => n.total, sort: (n) => n.total, total: (rs) => rupees(rs.filter((n) => n.status === 'issued').reduce((t, n) => t + n.total, 0)) },
  { key: 'status', label: 'Status', width: 170, render: (n) => <StatusChip {...STATUS[n.status]} />, csv: (n) => STATUS[n.status].label, search: (n) => STATUS[n.status].label, sort: (n) => n.status },
];

// Corrections to bills already sent (credit and debit notes), and goods sent back to a supplier.
export function NotesScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const client = can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT);
  const supplier = can(user, PERMS.SUPPLIER_INVOICE_VERIFY);
  const { data, error, reload } = useData(useCallback(async () => ({
    notes: await notesApi.list(),
    requests: client ? await notesApi.requests() : [],
    invoices: client ? (await invoiceApi.list()).filter((i) => i.status === 'issued') : [],
    projects: client ? await projectApi.list() : [],
    supplierInvoices: supplier ? await procurementApi.invoices({ status: 'approved' }) : [],
  }), [client, supplier]));
  const { busy, problem, run } = useAction(() => void reload());
  const [adding, setAdding] = useState(Boolean(route.params?.invoiceId));
  const [side, setSide] = useState<'client' | 'supplier'>(client ? 'client' : 'supplier');
  const [kind, setKind] = useState<'credit' | 'debit'>('credit');
  const [target, setTarget] = useState(route.params?.invoiceId ?? '');
  const [requestId, setRequestId] = useState('');
  const [reason, setReason] = useState('');
  const [noteDate, setNoteDate] = useState(todayLocal());
  const [lines, setLines] = useState<LineDraft[]>([blankLine()]);
  const [cancelling, setCancelling] = useState<Note | null>(null);
  const [why, setWhy] = useState('');
  const [q, setQ] = useState('');
  const back = () => navigation.navigate('ClientReceipts');
  const title = 'Credit And Debit Notes';
  if (error) return <AppScreen title={title} onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;

  const fromRequest = (r: NoteRequest) => {
    setSide('client'); setKind('credit'); setTarget(r.prefill.invoiceId ?? ''); setRequestId(r.id); setReason(r.prefill.reason);
    setLines(r.prefill.lines.map((l) => ({ description: l.description, qty: String(l.qty), rate: String(l.rate), gstRate: String(l.gstRate ?? 18), hsnSac: l.hsnSac ?? '' })));
    setAdding(true);
  };
  const setLine = (i: number, k: keyof LineDraft) => (v: string) => setLines((x) => x.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const project = target.startsWith('project:') ? target.slice(8) : '';
  const body = (): NoteIn => ({
    side, kind: side === 'supplier' ? 'debit' : kind, noteDate, reason: reason.trim(), ...(requestId ? { requestId } : {}),
    ...(side === 'supplier' ? { supplierInvoiceId: target } : project ? { projectId: project } : { invoiceId: target }),
    lines: lines.map((l) => ({ description: l.description.trim(), qty: parseNumber(l.qty) ?? 1, rate: parseNumber(l.rate) ?? 0, gstRate: parseNumber(l.gstRate) ?? 18, hsnSac: l.hsnSac.trim() || undefined })),
  });
  const save = () => run('save', async () => { await notesApi.create(body()); setLines([blankLine()]); setReason(''); setRequestId(''); setAdding(false); });
  const targets = side === 'supplier'
    ? (data?.supplierInvoices ?? []).map((i) => ({ value: i.id, label: i.number, hint: `${i.vendor?.name ?? ''}, ${rupees(i.total)}` }))
    : [...(data?.invoices ?? []).map((i) => ({ value: i.id, label: i.raLabel ? `${i.raLabel}, ${i.label}` : i.label, hint: `${i.project.name}, ${rupees(i.total)}` })), ...(data?.projects ?? []).map((p) => ({ value: `project:${p.id}`, label: `No bill, ${p.name}`, hint: 'Kept in the account of the client' }))];
  const sum = lines.reduce((t, l) => t + (parseNumber(l.qty) ?? 1) * (parseNumber(l.rate) ?? 0) * (1 + (parseNumber(l.gstRate) ?? 18) / 100), 0);
  const actions = (n: Note) => (
    <View style={styles.row}>
      <Button title="Print" variant="outline" onPress={() => run(`p-${n.id}`, async () => openPrint((await notesApi.printLink(n.id)).url))} testID={`note-print-${n.label}`} />
      {['issued', 'rejected', 'sent_back'].includes(n.status) ? <Button title="Cancel" variant="ghost" onPress={() => { setWhy(''); setCancelling(n); }} testID={`note-cancel-${n.label}`} /> : null}
    </View>
  );
  const add = client || supplier ? <Button title="Make A Note" icon="plus" onPress={() => setAdding(true)} testID="note-new" style={phone ? styles.flex : undefined} /> : null;

  return (
    <AppScreen title={title} onBack={back} right={phone ? undefined : add} footer={phone ? add : undefined} testID="notes-screen">
      {problem && !adding && !cancelling ? <ErrorBanner message={problem} testID="notes-problem" /> : null}
      {data?.requests.length ? (
        <List title="Credit Notes To Make" testID="note-requests" items={data.requests.map((r) => ({
          key: r.id, title: r.invoice?.client ?? r.sourceNumber, sub: `Yearly service stopped, bill ${r.invoice?.number}, ${rupees(r.suggestedAmount)} and GST. ${r.reason}`, testID: `note-request-${r.sourceNumber}`,
          right: <Button title="Make Note" variant="outline" onPress={() => fromRequest(r)} testID={`note-request-raise-${r.sourceNumber}`} />,
        }))} />
      ) : null}
      {data ? (
        <DataTable columns={[...COLS, { key: 'act', label: '', width: 180, noExport: true, render: actions }]} rows={data.notes} keyOf={(n) => n.id} testID="notes-table" rowTestID={(n) => `note-${n.label}`}
          search={q} toolbar={data.notes.length > 8 ? <Bar><SearchBox value={q} onChange={setQ} placeholder="Note, client or supplier" testID="notes-search" /></Bar> : undefined}
          phoneRow={(n) => ({ title: `${kindOf(n)}, ${rupees(n.total)}`, sub: `${brandName(n.party?.name)}, for ${against(n)}`, right: <StatusChip {...STATUS[n.status]} />, extra: actions(n) })}
          empty={add ? 'No credit or debit notes yet. Use Make A Note to add one.' : 'Credit and debit notes will appear here.'} exportName="Credit and debit notes" footLabel="Total Sent" />
      ) : <ActivityIndicator />}
      {adding ? (
        <Dialog title="Make A Note" help="It goes for approval. All levels above get the message, and one of them approves." onClose={() => { setAdding(false); setRequestId(''); }} width={760} testID="note-form"
          footer={<><Button title="Close" variant="outline" onPress={() => { setAdding(false); setRequestId(''); }} /><Button title="Send For Approval" onPress={save} loading={busy === 'save'} testID="note-save" /></>}>
          <FormGrid>
            {client && supplier ? <ChoiceChips label="Note for" value={side} onChange={(v) => { setSide(v as 'client' | 'supplier'); setTarget(''); }} options={[{ value: 'client', label: 'Client' }, { value: 'supplier', label: 'Supplier' }]} testID="note-side" /> : null}
            {side === 'client' ? <ChoiceChips label="What it does" value={kind} onChange={(v) => setKind(v as 'credit' | 'debit')} options={[{ value: 'credit', label: 'Reduce Bill' }, { value: 'debit', label: 'Increase Bill' }]} testID="note-kind" /> : <Text style={styles.note}>For goods returned or short. We pay the supplier less by this amount.</Text>}
            <SelectField label={side === 'supplier' ? 'Supplier bill' : 'For bill'} value={target} onChange={setTarget} options={targets} placeholder="Choose the bill" testID="note-against" />
            <DateField label="Date" value={noteDate} onChange={setNoteDate} testID="note-date" />
            <WideField><TextField label="Reason" value={reason} onChangeText={setReason} testID="note-reason" /></WideField>
          </FormGrid>
          {lines.map((l, i) => (
            <View key={i} style={styles.line}>
              <FormGrid>
                <WideField><TextField label="Item" value={l.description} onChangeText={setLine(i, 'description')} testID={`note-line-${i}`} /></WideField>
                <TextField label="Quantity" value={l.qty} onChangeText={setLine(i, 'qty')} keyboardType="decimal-pad" testID={`note-qty-${i}`} />
                <TextField label="Rate" value={l.rate} onChangeText={setLine(i, 'rate')} keyboardType="decimal-pad" testID={`note-rate-${i}`} />
                <TextField label="GST %" value={l.gstRate} onChangeText={setLine(i, 'gstRate')} keyboardType="decimal-pad" testID={`note-gst-${i}`} />
                <TextField label="HSN / SAC" value={l.hsnSac} onChangeText={setLine(i, 'hsnSac')} keyboardType="number-pad" testID={`note-hsn-${i}`} />
              </FormGrid>
            </View>
          ))}
          <View style={styles.between}><Button title="Add Item" icon="plus" variant="ghost" onPress={() => setLines((x) => [...x, blankLine()])} testID="note-add-line" /><Text style={styles.b}>{rupees(sum)} with GST</Text></View>
          {problem ? <ErrorBanner message={problem} testID="notes-problem" /> : null}
        </Dialog>
      ) : null}
      {cancelling ? (
        <Dialog title={`Cancel ${cancelling.label}`} help={`${rupees(cancelling.total)}. It stays on record as cancelled.`} onClose={() => setCancelling(null)} testID="note-cancel"
          footer={<><Button title="Close" variant="outline" onPress={() => setCancelling(null)} /><Button title="Cancel Note" onPress={() => run('cancel', async () => { await notesApi.cancel(cancelling.id, why.trim()); setCancelling(null); })} loading={busy === 'cancel'} testID="note-cancel-save" /></>}>
          <TextField label="Why?" value={why} onChangeText={setWhy} testID="note-cancel-reason" />
          {problem ? <ErrorBanner message={problem} /> : null}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  line: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 14 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  b: { fontSize: 15, fontWeight: '600', color: colors.text },
  note: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
