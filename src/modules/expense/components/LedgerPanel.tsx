import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useAuth } from '../../../shared/store/useAuthStore';
import { brandFile } from '../../../shared/brand';
import { saveBlob } from '../../../shared/download';
import { formatDate, formatMoney, parseNumber, todayLocal } from '../../../shared/format';
import { colors } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { TextField } from '../../../shared/ui/TextField';
import { openPrint } from '../../invoice/invoiceApi';
import { s, useAction, useData } from '../../inventory/ui';
import { canEnterVouchers, ENTRY_LABEL, expenseApi, STATUS_LABEL, type EntryInput, type EntryType, type ExpenseCategory, type LedgerLine, type PaymentMode } from '../expenseApi';

type Option = { value: string; label: string };
type Props = { scope: string; siteId?: string; projects: Option[]; cats: ExpenseCategory[]; adding: boolean; onAdding: (open: boolean) => void };
export const OFFICE = 'office';
export const ALL_PROJECTS = 'projects';
const MODES: PaymentMode[] = ['cash', 'bank', 'upi'];
const TYPES: EntryInput['entryType'][] = ['expense', 'advance', 'recovery'];
const blank = { entryType: 'expense' as EntryInput['entryType'], date: todayLocal(), amount: '', categoryId: '', payee: '', note: '', billNo: '', mode: 'cash' as PaymentMode, reference: '' };

// Dr / Cr voucher ledger of the office, one project (optionally one site) or all projects, with a running balance,
// the accounts' paid-entry form and allocation of a general voucher to a project. Credits never count as project cost.
export function LedgerPanel({ scope, siteId, projects, cats, adding, onAdding }: Props) {
  const { user } = useAuth();
  const mayEnter = canEnterVouchers(user);
  const office = scope === OFFICE;
  const [f, setF] = useState({ from: '', to: '', q: '', entryType: '' });
  const [applied, setApplied] = useState(f);
  const [entry, setEntry] = useState(blank);
  const [alloc, setAlloc] = useState<{ row: LedgerLine; projectId: string; amount: string } | null>(null);
  const filters = useCallback(() => ({ scope, siteId: siteId || undefined, from: applied.from || undefined, to: applied.to || undefined, q: applied.q.trim() || undefined, entryType: (applied.entryType || undefined) as EntryType | undefined }), [scope, siteId, applied]);
  const fetcher = useCallback(() => expenseApi.ledger(filters()), [filters]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => { reload(); onAdding(false); setEntry(blank); setAlloc(null); });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const setE = (k: keyof typeof entry) => (v: string) => setEntry((x) => ({ ...x, [k]: v }));
  const excel = () => run('excel', async () => { if (!saveBlob(await expenseApi.ledgerExcel(filters()), brandFile(`vouchers-${data?.scope.code ?? OFFICE}.xlsx`))) throw new Error('Open this on the web to download the Excel file.'); });
  const print = () => run('print', async () => openPrint((await expenseApi.ledgerPrintLink(filters())).url));
  const save = () => {
    const amount = parseNumber(entry.amount);
    if (!amount || amount <= 0) return setProblem('Enter the amount');
    void run('save', () => expenseApi.addEntry({ entryType: entry.entryType, date: entry.date, amount, categoryId: entry.categoryId || undefined, payee: entry.payee.trim(), note: entry.note.trim() || undefined, billNo: entry.billNo.trim() || undefined, projectId: office ? null : scope, siteId: office ? null : siteId || null, mode: entry.mode, reference: entry.reference.trim() || undefined }));
  };
  const allocate = () => {
    if (!alloc) return;
    const amount = parseNumber(alloc.amount);
    if (!alloc.projectId) return setProblem('Choose the project');
    if (!amount || amount <= 0) return setProblem('Enter the amount to allocate');
    void run('allocate', () => expenseApi.allocate(alloc.row.id, { projectId: alloc.projectId, amount }));
  };
  const T = data?.totals;
  const showProject = !office;

  return (
    <>
      <View style={s.form}>
        <ChoiceChips label="Type" value={f.entryType} onChange={set('entryType')} options={[{ value: '', label: 'All' }, ...Object.entries(ENTRY_LABEL).map(([value, label]) => ({ value, label }))]} testID="vl-type" />
        <View style={s.row}>
          <View style={s.cell}><TextField label="From (YYYY-MM-DD)" value={f.from} onChangeText={set('from')} testID="vl-from" /></View>
          <View style={s.cell}><TextField label="To (YYYY-MM-DD)" value={f.to} onChangeText={set('to')} testID="vl-to" /></View>
          <View style={s.cell}><TextField label="Search voucher, employee / payee, note" value={f.q} onChangeText={set('q')} testID="vl-search" /></View>
        </View>
        <View style={s.row}>
          <Button title="Show" onPress={() => setApplied(f)} testID="vl-show" />
          <Button title="Excel" variant="outline" onPress={excel} loading={busy === 'excel'} testID="vl-excel" />
          <Button title="Print / PDF" variant="outline" onPress={print} loading={busy === 'print'} testID="vl-print" />
        </View>
      </View>
      {problem ? <ErrorBanner message={problem} testID="vl-problem" /> : null}
      {adding && mayEnter && scope !== ALL_PROJECTS ? (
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
            <Button title={`Save to ${office ? 'office' : 'project'} ledger`} onPress={save} loading={busy === 'save'} testID="vl-entry-save" />
            <Button title="Cancel" variant="ghost" onPress={() => onAdding(false)} />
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
          <ScrollView horizontal>
            <View style={[{ minWidth: 980 }, frame]}>
              <View style={[s.row, head]}>
                <Text style={[col, w.sr]}>SR</Text><Text style={[col, w.date]}>Date</Text><Text style={[col, w.no]}>Voucher no.</Text><Text style={[col, w.part]}>Particular</Text>
                {showProject ? <Text style={[col, w.proj]}>Project / site</Text> : null}
                <Text style={[col, w.payee]}>Payee</Text><Text style={[col, w.amt, right]}>Debit</Text><Text style={[col, w.amt, right]}>Credit</Text><Text style={[col, w.amt, right]}>Balance</Text><Text style={[col, w.st]}>Payment</Text>
              </View>
              {data.rows.map((r) => (
                <View key={r.id} style={[s.row, line]} testID={`vl-row-${r.number ?? r.id}`}>
                  <Text style={[cell, w.sr]}>{r.sr}</Text>
                  <Text style={[cell, w.date]}>{formatDate(r.date)}</Text>
                  <Text style={[cell, w.no]}>{r.number ?? 'Direct'}</Text>
                  <View style={[box, w.part]}>
                    <Text style={{ fontSize: 13, color: colors.text }}>{r.particular}</Text>
                    <Text style={s.muted}>{r.mode ? r.mode.toUpperCase() : ''}{r.reference ? ` ${r.reference}` : ''}
                      {mayEnter && office && r.entryType === 'expense' && r.paymentStatus === 'paid' ? <Text style={link} onPress={() => setAlloc({ row: r, projectId: '', amount: '' })} testID={`vl-allocate-${r.number ?? r.id}`}>  Allocate to project</Text> : null}
                    </Text>
                  </View>
                  {showProject ? <Text style={[cell, w.proj]}>{[r.projectCode, r.siteName].filter(Boolean).join(' · ') || '—'}</Text> : null}
                  <Text style={[cell, w.payee]}>{r.payee || '—'}</Text>
                  <Text style={[cell, w.amt, right]}>{r.dr != null ? formatMoney(r.dr) : ''}</Text>
                  <Text style={[cell, w.amt, right]}>{r.cr != null ? formatMoney(r.cr) : ''}</Text>
                  <Text style={[cell, w.amt, right]}>{r.balance != null ? formatMoney(r.balance) : '—'}</Text>
                  <Text style={[cell, w.st]}>{r.paymentStatus === 'paid' ? 'Paid' : STATUS_LABEL[r.status] ?? r.status}</Text>
                </View>
              ))}
              {data.rows.length === 0 ? <Text style={s.muted}>No vouchers match.</Text> : null}
              <View style={[s.row, head]} testID="vl-totals">
                <Text style={[col, w.sr]} /><Text style={[col, w.date]} /><Text style={[col, w.no]} /><Text style={[col, w.part]}>Totals</Text>
                {showProject ? <Text style={[col, w.proj]} /> : null}
                <Text style={[col, w.payee]} /><Text style={[col, w.amt, right]}>{formatMoney(T.dr)}</Text><Text style={[col, w.amt, right]}>{formatMoney(T.cr)}</Text><Text style={[col, w.amt, right]}>{formatMoney(T.balance)}</Text><Text style={[col, w.st]} />
              </View>
            </View>
          </ScrollView>
          <Text style={s.muted}>Expenses, advances and allocations are debits; recoveries are credits. On the office ledger a voucher allocated to a project shows as a credit, and the project ledger carries it as a cost. Only paid expense debits count in Project Costing; credits never do.</Text>
        </View>
      ) : null}
    </>
  );
}
// Ledger grid: every cell boxed (left border per cell, outer border on the frame), grey header and totals rows.
const box = { paddingVertical: 6, paddingHorizontal: 8, borderLeftWidth: 1, borderColor: colors.border };
const frame = { borderTopWidth: 1, borderRightWidth: 1, borderColor: colors.border, backgroundColor: colors.surface };
const head = { backgroundColor: colors.surfaceAlt, gap: 0, flexWrap: 'nowrap' as const, borderBottomWidth: 1, borderColor: colors.border, alignItems: 'stretch' as const };
const line = { gap: 0, borderBottomWidth: 1, borderColor: colors.border, flexWrap: 'nowrap' as const, alignItems: 'stretch' as const };
const col = { ...box, fontSize: 12, fontWeight: '700' as const, color: colors.text };
const cell = { ...box, fontSize: 13, color: colors.text };
const right = { textAlign: 'right' as const };
const link = { color: colors.primaryDark, fontWeight: '600' as const };
const w = { sr: { width: 44 }, date: { width: 90 }, no: { width: 90 }, part: { flex: 1, minWidth: 220 }, proj: { width: 140 }, payee: { width: 130 }, amt: { width: 110 }, st: { width: 120 } };
