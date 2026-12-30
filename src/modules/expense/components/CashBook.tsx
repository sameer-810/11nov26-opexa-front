import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { brandFile } from '../../../shared/brand';
import { colors } from '../../../shared/designSystem';
import { saveBlob } from '../../../shared/download';
import { formatDate, parseNumber, todayLocal } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Bar, FormGrid, Lines, Panel, SearchBox, Two, useWide, WideField } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { useAction, useData } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { Fill } from '../../invoice/components/Fill';
import { openPrint } from '../../invoice/invoiceApi';
import { rupees } from '../../invoice/money';
import { canEnterVouchers, ENTRY_LABEL, expenseApi, MODE_LABEL, STATUS_LABEL, statusTone, type EntryInput, type EntryType, type ExpenseCategory, type LedgerLine, type PaymentMode } from '../expenseApi';

type Option = { value: string; label: string };
type Props = { scope: string; projects: Option[]; cats: ExpenseCategory[]; oneProject: boolean; onClose: () => void };
export const OFFICE = 'office';
export const ALL_PROJECTS = 'projects';
const MODES: Option[] = [{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }, { value: 'upi', label: 'UPI' }];
const TYPES: EntryInput['entryType'][] = ['expense', 'advance', 'recovery'];
const blank = () => ({ entryType: 'expense' as EntryInput['entryType'], date: todayLocal(), amount: '', categoryId: '', payee: '', note: '', billNo: '', mode: 'cash' as PaymentMode, reference: '' });
const money = (n: number | null) => (n == null ? '' : rupees(n));
const DAY = /^\d{4}-\d{2}-\d{2}$/;

// The debit and credit book of the office or of a project, with a running balance: money the office paid straight away,
// advances, and vouchers. The accountant writes entries here and moves an office expense to a project.
export function CashBook({ scope: first, projects, cats, oneProject, onClose }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const mayEnter = canEnterVouchers(user);
  const [scope, setScope] = useState(first);
  const [f, setF] = useState({ from: '', to: '', entryType: '' });
  const [q, setQ] = useState('');
  const [entry, setEntry] = useState<ReturnType<typeof blank> | null>(null);
  const [move, setMove] = useState<{ row: LedgerLine; projectId: string; amount: string } | null>(null);
  const from = DAY.test(f.from) ? f.from : undefined;
  const to = DAY.test(f.to) ? f.to : undefined;
  const filters = useCallback(() => ({ scope, from, to, entryType: (f.entryType || undefined) as EntryType | undefined }), [scope, from, to, f.entryType]);
  const { data, error, reload } = useData(useCallback(() => expenseApi.ledger(filters()), [filters]));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const office = scope === OFFICE;
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const setE = (patch: Partial<ReturnType<typeof blank>>) => setEntry((x) => x && { ...x, ...patch });
  const excel = () => run('excel', async () => { if (!saveBlob(await expenseApi.ledgerExcel({ ...filters(), q: q.trim() || undefined }), brandFile(`vouchers-${data?.scope.code ?? OFFICE}.xlsx`))) throw new Error('Open this on the web to download the Excel file.'); });
  const print = () => run('print', async () => openPrint((await expenseApi.ledgerPrintLink({ ...filters(), q: q.trim() || undefined })).url));
  const save = async () => {
    if (!entry) return;
    const amount = parseNumber(entry.amount);
    if (!amount || amount <= 0) return setProblem('Enter the amount');
    if (await run('save', () => expenseApi.addEntry({ entryType: entry.entryType, date: entry.date, amount, categoryId: entry.categoryId || undefined, payee: entry.payee.trim(), note: entry.note.trim() || undefined, billNo: entry.billNo.trim() || undefined, projectId: office ? null : scope, mode: entry.mode, reference: entry.reference.trim() || undefined }))) setEntry(null);
  };
  const moveIt = async () => {
    if (!move) return;
    const amount = parseNumber(move.amount);
    if (!move.projectId) return setProblem('Choose the project');
    if (!amount || amount <= 0) return setProblem('Enter the amount');
    if (await run('allocate', () => expenseApi.allocate(move.row.id, { projectId: move.projectId, amount }))) setMove(null);
  };
  const status = (r: LedgerLine) => <StatusChip label={STATUS_LABEL[r.status] ?? r.status} tone={statusTone(r.status)} />;
  const act = (r: LedgerLine) => (mayEnter && office && r.entryType === 'expense' && r.paymentStatus === 'paid' ? <Button title="Move" variant="ghost" onPress={() => { setProblem(''); setMove({ row: r, projectId: '', amount: String(r.dr ?? '') }); }} testID={`vl-allocate-${r.number ?? r.id}`} /> : null);
  const sub = (r: LedgerLine) => [ENTRY_LABEL[r.entryType], r.payee, !office && !oneProject && (r.projectName ?? r.projectCode), r.mode && `${MODE_LABEL[r.mode as PaymentMode] ?? r.mode} ${r.reference}`.trim()].filter(Boolean).join(', ');
  const T = data?.totals;
  const cols: Column<LedgerLine>[] = [
    { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.date), sort: (r) => r.date },
    { key: 'text', label: 'Details', width: 230, render: (r) => <Fill><Two title={r.note || r.particular} sub={sub(r)} /></Fill>, search: (r) => `${r.number} ${r.particular} ${r.payee} ${r.projectName ?? ''}` },
    { key: 'dr', label: 'Paid', width: 85, align: 'right', render: (r) => money(r.dr), sort: (r) => r.dr, total: () => money(T?.dr ?? 0) },
    { key: 'cr', label: 'Got', width: 85, align: 'right', render: (r) => money(r.cr), sort: (r) => r.cr, total: () => money(T?.cr ?? 0) },
    { key: 'balance', label: 'Balance', width: 85, align: 'right', render: (r) => money(r.balance) || '—', total: () => money(T?.balance ?? 0) },
    { key: 'status', label: 'Status', width: 90, render: status },
    ...(office && mayEnter ? [{ key: 'act', label: '', width: 80, render: act } as Column<LedgerLine>] : []),
  ];
  const mayAdd = mayEnter && scope !== ALL_PROJECTS;
  const add = mayAdd ? <Button title="Add Entry" icon="plus" onPress={() => { setProblem(''); setEntry(blank()); }} testID="vl-add" style={phone ? styles.flex : undefined} /> : null;
  const files = <><Button title="Excel" icon="download" variant="outline" onPress={excel} loading={busy === 'excel'} testID="vl-excel" /><Button title="PDF" icon="download" variant="outline" onPress={print} loading={busy === 'print'} testID="vl-print" /></>;

  return (
    <AppScreen title={oneProject ? 'Project Cash Book' : 'Cash Book'} help="Money the office paid straight away, advances, and vouchers, with the balance after each." onBack={onClose} right={phone ? files : <><Button title="Back To Vouchers" variant="outline" onPress={onClose} testID="vl-book-close" />{files}{add}</>} footer={phone ? add : undefined} testID="cash-book">
      {problem && !entry && !move ? <ErrorBanner message={problem} testID="vl-problem" /> : null}
        <Panel>
          <FormGrid columns={4}>
          {oneProject ? null : <SelectField label="Book of" value={scope} onChange={setScope} options={[{ value: OFFICE, label: 'Office' }, { value: ALL_PROJECTS, label: 'All Projects' }, ...projects]} testID="vl-scope" />}
          <SelectField label="Type" value={f.entryType} onChange={set('entryType')} options={[{ value: '', label: 'All' }, ...Object.entries(ENTRY_LABEL).map(([value, label]) => ({ value, label }))]} testID="vl-type" />
          <DateField label="From" value={f.from} onChange={set('from')} testID="vl-from" />
          <DateField label="To" value={f.to} onChange={set('to')} testID="vl-to" />
          </FormGrid>
          {T ? <Lines items={[{ label: 'Paid', value: rupees(T.dr), testID: 'vl-dr' }, { label: 'Got', value: rupees(T.cr), testID: 'vl-cr' }, { label: 'Balance', value: rupees(T.balance), testID: 'vl-balance' }, { label: 'Advance not taken back', value: rupees(T.advancesOutstanding), testID: 'vl-advances' }, ...(T.unpaid ? [{ label: 'Not paid yet', sub: 'Not in the balance', value: rupees(T.unpaid) }] : [])]} /> : null}
          <Text style={styles.muted}>Only money already paid is counted in the project cost. Money got back is not counted.</Text>
        </Panel>
      {error ? <ErrorState message={error} onRetry={reload} /> : data ? (
        <DataTable columns={cols} rows={data.rows} keyOf={(r) => r.id} testID="vl-book" empty={mayAdd ? 'Money paid or taken back will show here. Press Add Entry to write it.' : 'Money paid or taken back will show here.'} rowTestID={(r) => `vl-row-${r.number ?? r.id}`} search={q} toolbar={data.rows.length > 8 ? <Bar><SearchBox value={q} onChange={setQ} placeholder="Particulars, person or number" testID="vl-search" /></Bar> : undefined} footLabel="Total"
          phoneRow={(r) => ({ title: r.note || r.particular, sub: `${formatDate(r.date)}, ${sub(r)}`, right: <Text style={[styles.b, r.cr != null && styles.credit]}>{money(r.dr ?? r.cr)}</Text>, extra: act(r) ?? undefined })} />
      ) : <ActivityIndicator />}
      {entry ? (
        <Dialog title="Add Entry" help={office ? 'Money the office has already paid or taken back. It needs no approval.' : 'Money already paid or taken back for this project. It needs no approval.'} onClose={() => setEntry(null)} width={680} testID="vl-entry-form"
          footer={<><Button title="Close" variant="outline" onPress={() => setEntry(null)} /><Button title="Save" onPress={() => void save()} loading={busy === 'save'} testID="vl-entry-save" /></>}>
          <FormGrid>
            <WideField><ChoiceChips label="Kind" value={entry.entryType} onChange={(v) => setE({ entryType: v as EntryInput['entryType'] })} options={TYPES.map((t) => ({ value: t, label: ENTRY_LABEL[t] }))} testID="vl-entry-type" /></WideField>
            {entry.entryType === 'expense' ? <SelectField label="What was it" value={entry.categoryId} onChange={(categoryId) => setE({ categoryId })} options={cats.map((c) => ({ value: c.id, label: c.name }))} testID="vl-entry-cat" /> : null}
            <TextField label={entry.entryType === 'recovery' ? 'Received from' : 'Paid to'} value={entry.payee} onChangeText={(payee) => setE({ payee })} testID="vl-entry-payee" />
            <TextField label="Amount" value={entry.amount} onChangeText={(amount) => setE({ amount })} keyboardType="decimal-pad" inputMode="decimal" testID="vl-entry-amount" />
            <DateField label="Date" value={entry.date} onChange={(date) => setE({ date })} testID="vl-entry-date" />
            <TextField label="Bill number" value={entry.billNo} onChangeText={(billNo) => setE({ billNo })} testID="vl-entry-bill" />
            <ChoiceChips label="Paid by" value={entry.mode} onChange={(v) => setE({ mode: v as PaymentMode })} options={MODES} testID="vl-entry-mode" />
            {entry.mode !== 'cash' ? <TextField label="Payment number" value={entry.reference} onChangeText={(reference) => setE({ reference })} testID="vl-entry-ref" /> : null}
            <WideField><TextField label="Note" value={entry.note} onChangeText={(note) => setE({ note })} testID="vl-entry-note" /></WideField>
          </FormGrid>
          {problem ? <ErrorBanner message={problem} testID="vl-problem" /> : null}
        </Dialog>
      ) : null}
      {move ? (
        <Dialog title="Move To A Project" help={`${move.row.note || move.row.particular}. The amount becomes cost of that project.`} onClose={() => setMove(null)} testID="vl-alloc-form"
          footer={<><Button title="Close" variant="outline" onPress={() => setMove(null)} /><Button title="Move" onPress={() => void moveIt()} loading={busy === 'allocate'} testID="vl-alloc-save" /></>}>
          <SelectField label="Project" value={move.projectId} onChange={(projectId) => setMove({ ...move, projectId })} options={projects} placeholder="Choose the project" testID="vl-alloc-project" />
          <TextField label="Amount" value={move.amount} onChangeText={(amount) => setMove({ ...move, amount })} keyboardType="decimal-pad" inputMode="decimal" testID="vl-alloc-amount" />
          {problem ? <ErrorBanner message={problem} testID="vl-problem" /> : null}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  b: { fontSize: 15, fontWeight: '600', color: colors.text },
  credit: { color: colors.success },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
