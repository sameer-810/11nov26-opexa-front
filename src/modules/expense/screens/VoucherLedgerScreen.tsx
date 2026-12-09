import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { brandFile } from '../../../shared/brand';
import { saveBlob } from '../../../shared/download';
import { formatDate, formatMoney, parseNumber, todayLocal } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { TextField } from '../../../shared/ui/TextField';
import { openPrint } from '../../invoice/invoiceApi';
import { projectApi } from '../../project/api/projectApi';
import { errText, s, useAction, useData } from '../../inventory/ui';
import { canEnterVouchers, ENTRY_LABEL, expenseApi, type EntryInput, type EntryType, type ExpenseCategory, type LedgerLine, type PaymentMode } from '../expenseApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Vouchers'>;
type Option = { value: string; label: string };
const OFFICE = 'office';
const MODES: PaymentMode[] = ['cash', 'bank', 'upi'];
const TYPES: EntryInput['entryType'][] = ['expense', 'advance', 'recovery'];
const blank = { entryType: 'expense' as EntryInput['entryType'], date: todayLocal(), amount: '', categoryId: '', payee: '', note: '', billNo: '', mode: 'cash' as PaymentMode, reference: '' };

// P5: the voucher ledger of the office or of one project - SR / Date / Particular / Dr / Cr / Balance - with
// accounts entries (paid vouchers, advances, recoveries) and allocation of a general voucher to a project.
export function VoucherLedgerScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const mayEnter = canEnterVouchers(user);
  const [scope, setScope] = useState(route.params?.scope ?? OFFICE);
  const [f, setF] = useState({ from: '', to: '', q: '', entryType: '' });
  const [applied, setApplied] = useState(f);
  const [projects, setProjects] = useState<Option[]>([]);
  const [cats, setCats] = useState<ExpenseCategory[]>([]);
  const [adding, setAdding] = useState(false);
  const [entry, setEntry] = useState(blank);
  const [alloc, setAlloc] = useState<{ row: LedgerLine; projectId: string; amount: string } | null>(null);
  const filters = useCallback(() => ({ scope, from: applied.from || undefined, to: applied.to || undefined, q: applied.q.trim() || undefined, entryType: (applied.entryType || undefined) as EntryType | undefined }), [scope, applied]);
  const fetcher = useCallback(() => expenseApi.ledger(filters()), [filters]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => { reload(); setAdding(false); setEntry(blank); setAlloc(null); });
  useEffect(() => {
    void Promise.all([projectApi.list(), expenseApi.categories()]).then(([p, c]) => { setProjects(p.map((x) => ({ value: x.id, label: x.code }))); setCats(c); }).catch((e: unknown) => setProblem(errText(e)));
  }, [setProblem]);

  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const setE = (k: keyof typeof entry) => (v: string) => setEntry((x) => ({ ...x, [k]: v }));
  const excel = () => run('excel', async () => { if (!saveBlob(await expenseApi.ledgerExcel(filters()), brandFile(`vouchers-${data?.scope.code ?? OFFICE}.xlsx`))) throw new Error('Open this on the web to download the Excel file.'); });
  const print = () => run('print', async () => openPrint((await expenseApi.ledgerPrintLink(filters())).url));
  const save = () => {
    const amount = parseNumber(entry.amount);
    if (!amount || amount <= 0) return setProblem('Enter the amount');
    void run('save', () => expenseApi.addEntry({ entryType: entry.entryType, date: entry.date, amount, categoryId: entry.categoryId || undefined, payee: entry.payee.trim(), note: entry.note.trim() || undefined, billNo: entry.billNo.trim() || undefined, projectId: scope === OFFICE ? null : scope, mode: entry.mode, reference: entry.reference.trim() || undefined }));
  };
  const allocate = () => {
    if (!alloc) return;
    const amount = parseNumber(alloc.amount);
    if (!alloc.projectId) return setProblem('Choose the project');
    if (!amount || amount <= 0) return setProblem('Enter the amount to allocate');
    void run('allocate', () => expenseApi.allocate(alloc.row.id, { projectId: alloc.projectId, amount }));
  };
  const T = data?.totals;
  const back = () => navigation.navigate('MyExpenses');

  return (
    <AppScreen title="Vouchers" subtitle={data?.scope.label} onBack={back} testID="voucher-ledger" crumbs={[{ label: 'Expenses', onPress: back }, { label: 'Vouchers' }]}>
      <View style={s.form}>
        <ChoiceChips label="Ledger of" value={scope} onChange={(v) => { setScope(v); setAlloc(null); }} options={[{ value: OFFICE, label: 'Office / general' }, ...projects]} testID="vl-scope" />
        <ChoiceChips label="Type" value={f.entryType} onChange={set('entryType')} options={[{ value: '', label: 'All' }, ...Object.entries(ENTRY_LABEL).map(([value, label]) => ({ value, label }))]} testID="vl-type" />
        <View style={s.row}>
          <View style={s.cell}><TextField label="From (YYYY-MM-DD)" value={f.from} onChangeText={set('from')} testID="vl-from" /></View>
          <View style={s.cell}><TextField label="To (YYYY-MM-DD)" value={f.to} onChangeText={set('to')} testID="vl-to" /></View>
          <View style={s.cell}><TextField label="Search voucher, payee, note" value={f.q} onChangeText={set('q')} testID="vl-search" /></View>
        </View>
        <View style={s.row}>
          <Button title="Show" onPress={() => setApplied(f)} testID="vl-show" />
          <Button title="Excel" variant="outline" onPress={excel} loading={busy === 'excel'} testID="vl-excel" />
          <Button title="Print / PDF" variant="outline" onPress={print} loading={busy === 'print'} testID="vl-print" />
          {mayEnter ? <Button title="Add voucher" onPress={() => setAdding(true)} testID="vl-add" /> : null}
        </View>
      </View>
      {problem ? <ErrorBanner message={problem} testID="vl-problem" /> : null}
      {adding ? (
        <View style={s.form} testID="vl-entry-form">
          <ChoiceChips label="Kind" value={entry.entryType} onChange={(v) => setEntry((x) => ({ ...x, entryType: v as EntryInput['entryType'] }))} options={TYPES.map((t) => ({ value: t, label: ENTRY_LABEL[t] }))} testID="vl-entry-type" />
          {entry.entryType === 'expense' ? <ChoiceChips label="Category" value={entry.categoryId} onChange={setE('categoryId')} options={cats.map((c) => ({ value: c.id, label: c.name }))} testID="vl-entry-cat" /> : null}
          <View style={s.row}>
            <View style={s.cell}><TextField label="Date (YYYY-MM-DD)" value={entry.date} onChangeText={setE('date')} testID="vl-entry-date" /></View>
            <View style={s.cell}><TextField label="Amount (₹)" value={entry.amount} onChangeText={setE('amount')} keyboardType="decimal-pad" testID="vl-entry-amount" /></View>
          </View>
          <TextField label={entry.entryType === 'recovery' ? 'Received from' : 'Paid to (payee)'} value={entry.payee} onChangeText={setE('payee')} testID="vl-entry-payee" />
          <TextField label="Remarks" value={entry.note} onChangeText={setE('note')} testID="vl-entry-note" />
          <TextField label="Bill no. (optional)" value={entry.billNo} onChangeText={setE('billNo')} testID="vl-entry-bill" />
          <ChoiceChips label="Mode" value={entry.mode} onChange={(v) => setEntry((x) => ({ ...x, mode: v as PaymentMode }))} options={MODES.map((m) => ({ value: m, label: m.toUpperCase() }))} testID="vl-entry-mode" />
          {entry.mode !== 'cash' ? <TextField label="Reference (UTR / cheque no.)" value={entry.reference} onChangeText={setE('reference')} testID="vl-entry-ref" /> : null}
          <View style={s.row}>
            <Button title={`Save to ${scope === OFFICE ? 'office' : 'project'} ledger`} onPress={save} loading={busy === 'save'} testID="vl-entry-save" />
            <Button title="Cancel" variant="ghost" onPress={() => setAdding(false)} />
          </View>
        </View>
      ) : null}
      {alloc ? (
        <View style={s.form} testID="vl-alloc-form">
          <Text style={s.title}>Allocate {alloc.row.number} to a project</Text>
          <ChoiceChips label="Project" value={alloc.projectId} onChange={(v) => setAlloc({ ...alloc, projectId: v })} options={projects} testID="vl-alloc-project" />
          <TextField label="Amount (₹)" value={alloc.amount} onChangeText={(v) => setAlloc({ ...alloc, amount: v })} keyboardType="decimal-pad" testID="vl-alloc-amount" />
          <View style={s.row}>
            <Button title="Allocate" onPress={allocate} loading={busy === 'allocate'} testID="vl-alloc-save" />
            <Button title="Cancel" variant="ghost" onPress={() => setAlloc(null)} />
          </View>
        </View>
      ) : null}
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {data && T ? (
        <View style={s.list}>
          <View style={s.row}>
            {[['Debit', T.dr, 'vl-dr'], ['Credit', T.cr, 'vl-cr'], ['Balance', T.balance, 'vl-balance'], ['Advances outstanding', T.advancesOutstanding, 'vl-advances']].map(([l, v, t]) => (
              <View key={String(l)} style={[s.card, s.cell]} testID={String(t)}><Text style={s.number}>{formatMoney(Number(v))}</Text><Text style={s.muted}>{l}</Text></View>
            ))}
          </View>
          {T.unpaid ? <Text style={s.warn}>{formatMoney(T.unpaid)} approved but not yet paid (not in the balance).</Text> : null}
          <View style={[s.row, head]}><Text style={[col, w.sr]}>SR</Text><Text style={[col, w.date]}>Date</Text><Text style={[col, w.part]}>Particular</Text><Text style={[col, w.amt, right]}>Dr</Text><Text style={[col, w.amt, right]}>Cr</Text><Text style={[col, w.amt, right]}>Balance</Text></View>
          {data.rows.map((r) => (
            <View key={r.id} style={[s.row, line]} testID={`vl-row-${r.number ?? r.id}`}>
              <Text style={[cell, w.sr]}>{r.sr}</Text>
              <Text style={[cell, w.date]}>{formatDate(r.date)}</Text>
              <View style={w.part}>
                <Text style={cell}>{r.number ?? 'Direct'} · {r.particular}</Text>
                <Text style={s.muted}>{r.mode ? r.mode.toUpperCase() : ''}{r.reference ? ` ${r.reference}` : ''}{r.paymentStatus === 'unpaid' ? ` · ${r.status}` : ''}
                  {mayEnter && scope === OFFICE && r.entryType === 'expense' && r.paymentStatus === 'paid' ? <Text style={link} onPress={() => setAlloc({ row: r, projectId: '', amount: '' })} testID={`vl-allocate-${r.number ?? r.id}`}>  Allocate to project</Text> : null}
                </Text>
              </View>
              <Text style={[cell, w.amt, right]}>{r.dr != null ? formatMoney(r.dr) : ''}</Text>
              <Text style={[cell, w.amt, right]}>{r.cr != null ? formatMoney(r.cr) : ''}</Text>
              <Text style={[cell, w.amt, right]}>{r.balance != null ? formatMoney(r.balance) : '—'}</Text>
            </View>
          ))}
          {data.rows.length === 0 ? <Text style={s.muted}>No vouchers match.</Text> : null}
          <View style={[s.row, head]} testID="vl-totals"><Text style={[col, w.sr]} /><Text style={[col, w.date]} /><Text style={[col, w.part]}>Totals</Text><Text style={[col, w.amt, right]}>{formatMoney(T.dr)}</Text><Text style={[col, w.amt, right]}>{formatMoney(T.cr)}</Text><Text style={[col, w.amt, right]}>{formatMoney(T.balance)}</Text></View>
          <Text style={s.muted}>Expenses, advances and allocations are debits; recoveries are credits. On the office ledger a voucher allocated to a project shows as a credit, and the project ledger carries it as a cost.</Text>
        </View>
      ) : null}
    </AppScreen>
  );
}
const head = { backgroundColor: '#EEF2FF', paddingVertical: 6, paddingHorizontal: 8, borderRadius: 6 };
const line = { paddingVertical: 6, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: '#E5E7EB' };
const col = { fontSize: 12, fontWeight: '700' as const, color: '#374151' };
const cell = { fontSize: 13, color: '#111827' };
const right = { textAlign: 'right' as const };
const link = { color: '#1E40AF', fontWeight: '600' as const };
const w = { sr: { width: 36 }, date: { width: 90 }, part: { flex: 1 }, amt: { width: 110 } };
