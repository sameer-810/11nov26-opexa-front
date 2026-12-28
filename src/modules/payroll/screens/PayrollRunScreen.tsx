import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { brandName, formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { saveBlob } from '../../../shared/download';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { FormGrid, Lines, Panel, Two, useWide } from '../../../shared/ui/page';
import { colors, radius } from '../../../shared/designSystem';
import { errText } from '../../inventory/ui';
import { hours, monthLabel, payrollApi, payslipLines, type Allocation, type Line, type PayFigures, type Run, rupees } from '../payrollApi';
import { BRAND } from '../../../shared/brand';

type Props = NativeStackScreenProps<RootStackParamList, 'PayrollRun'>;
type FigureKey = keyof PayFigures;
type BoxKey = FigureKey | 'advance' | 'other';
const LABEL: Record<BoxKey, string> = { days: 'Days', rate: 'Month Pay', basePay: 'Earned', otPay: 'Extra Hours', advance: 'Advance Cut', other: 'Other' };
const BOXES = Object.keys(LABEL) as BoxKey[];
const isFigure = (k: BoxKey): k is FigureKey => k !== 'advance' && k !== 'other';
// Each box shows its amount with its sign: a cut is minus, something added is plus.
const boxValue = (l: Line, k: BoxKey) => (k === 'days' ? l.daysPresent + (l.leaveDays ?? 0) : k === 'advance' ? 0 - l.advanceDeduction : k === 'other' ? l.adjustment - l.otherDeduction : l[k]);
// What the app filled in by itself: attendance, the whole advance as far as the pay allows, and nothing under Other.
const filledIn = (l: Line, k: BoxKey) => (isFigure(k) ? l.auto?.[k] ?? boxValue(l, k) : k === 'advance' ? -Math.max(0, Math.min(l.advanceOutstanding, l.gross)) : 0);
const byHand = (l: Line, k: BoxKey) => (isFigure(k) ? l.manual?.[k] !== undefined : l.edited && Math.abs(boxValue(l, k) - filledIn(l, k)) > 0.009);
const words = (k: BoxKey, v: number) => (k === 'days' ? formatNumber(v) : k === 'other' ? signed(v) : rupees(v));
const signed = (n: number) => `${n > 0 ? '+' : ''}${rupees(n)}`;

// The Excel file comes from the server, so noExport only keeps the table from offering a choice of columns.
const money = (key: string, label: string, f: (l: Line) => number, width = 80): Column<Line> => ({ key, noExport: true, label, width, align: 'right', render: (l) => rupees(f(l)), csv: f, sort: f });

// One box of the pay table. It is saved when the person leaves it or presses Enter.
function AmountBox({ line, field, onSave }: { line: Line; field: BoxKey; onSave: (value: number | null) => Promise<boolean> }) {
  const shown = boxValue(line, field);
  const [text, setText] = useState<string | null>(null);
  const leave = async () => {
    if (text === null) return;
    // An emptied box goes back to the figure from attendance.
    if (!text.trim() && isFigure(field)) { if (byHand(line, field)) await onSave(null); setText(null); return; }
    const v = text.trim() ? parseNumber(text) : 0;
    // An advance cut is always taken off, with or without the minus.
    const next = v === null ? null : field === 'advance' ? -Math.abs(v) : isFigure(field) && v < 0 ? null : v;
    if (next !== null && next !== shown) await onSave(next);
    setText(null);
  };
  return (
    <TextInput
      value={text ?? words(field, shown)} onFocus={() => setText(shown ? String(shown) : '')} onChangeText={setText} onBlur={() => void leave()} onSubmitEditing={() => void leave()} selectTextOnFocus
      accessibilityLabel={`${LABEL[field]} of ${line.name}${byHand(line, field) ? ', changed by hand' : ''}`} testID={`pl-${field}-${line.name}`}
      style={[styles.box, byHand(line, field) && styles.changed, text !== null && styles.editing]}
    />
  );
}

export function PayrollRunScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const phone = !useWide(700);
  const [run, setRun] = useState<Run | null>(null);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [open, setOpen] = useState<Line | null>(null);
  const [form, setForm] = useState({ adjustment: '0', advanceDeduction: '0', otherDeduction: '0', note: '' });
  const [asking, setAsking] = useState<'' | 'finish' | 'reopen'>('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');

  const show = async (r: Run) => { setRun(r); setAllocations(r.status === 'finalized' ? await payrollApi.allocations(id) : []); };
  const load = useCallback(async () => {
    setLoadError('');
    try {
      const r = await payrollApi.run(id);
      setRun(r);
      setAllocations(r.status === 'finalized' ? await payrollApi.allocations(id) : []);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const act = async (key: string, fn: () => Promise<Run | void>) => {
    setError('');
    setBusy(key);
    try {
      const r = await fn();
      if (r) await show(r);
      setBusy('');
      return true;
    } catch (e) {
      setError(errText(e));
      setBusy('');
      return false;
    }
  };

  const saveBox = (l: Line, k: BoxKey) => (v: number | null) => act('edit', () => payrollApi.editLine(id, l.id, isFigure(k) ? { [k]: v } : k === 'advance' ? { advanceDeduction: -(v ?? 0) } : { adjustment: Math.max(0, v ?? 0), otherDeduction: Math.max(0, -(v ?? 0)) }));
  const openLine = (l: Line) => {
    setOpen(l);
    setForm({ adjustment: String(l.adjustment), advanceDeduction: String(l.advanceDeduction), otherDeduction: String(l.otherDeduction), note: l.note });
    setError('');
  };
  const saveLine = async () => {
    const [adjustment, advanceDeduction, otherDeduction] = [form.adjustment, form.advanceDeduction, form.otherDeduction].map(parseNumber);
    if (adjustment === null || advanceDeduction === null || otherDeduction === null) return setError('Enter numbers (0 if none)');
    if (await act('line', () => payrollApi.editLine(id, open!.id, { adjustment, advanceDeduction, otherDeduction, note: form.note.trim() }))) setOpen(null);
  };
  const download = (kind: 'excel' | 'tally') => act(kind, async () => {
    const blob = kind === 'excel' ? await payrollApi.excel(id) : await payrollApi.tally(id);
    saveBlob(blob, kind === 'excel' ? `${BRAND.filePrefix}-payroll-${run!.month}.xlsx` : `${BRAND.filePrefix}-tally-salary-${run!.month}.xml`);
  });

  if (!run) return <AppScreen title="Payroll" onBack={() => navigation.navigate('Payroll')}>{loadError ? <ErrorState message={loadError} onRetry={load} /> : <ActivityIndicator />}</AppScreen>;
  const draft = run.status === 'draft';
  const flagged = run.lines.filter((l) => l.flaggedDays > 0);
  const changes = run.lines.flatMap((l) => BOXES.filter((k) => byHand(l, k)).map((k) => { const say = (v: number) => (k === 'days' ? formatNumber(v) : rupees(k === 'advance' ? Math.abs(v) : v)); return `${l.name}, ${LABEL[k]}, ${say(filledIn(l, k))} to ${say(boxValue(l, k))}.`; }));
  const box = (key: BoxKey, width = 88): Column<Line> => ({ ...money(key, LABEL[key], (l) => boxValue(l, key), width), render: (l) => (draft ? <AmountBox line={l} field={key} onSave={saveBox(l, key)} /> : words(key, boxValue(l, key))) });
  const some = (f: (l: Line) => number) => run.lines.some((l) => f(l) !== 0);
  const extra = (l: Line) => l.allowance + (l.headEarnings ?? 0);
  const columns: Column<Line>[] = [
    { key: 'name', label: 'Name', width: 120, render: (l) => <Two title={l.name} sub={l.note} />, csv: (l) => l.name, sort: (l) => l.name },
    box('days', 60), box('rate'), box('basePay'), box('otPay'),
    ...(some(extra) ? [money('allowance', 'Allowance', extra)] : []),
    ...(some((l) => l.headDeductions ?? 0) ? [money('fixed', 'Fixed Cuts', (l) => -(l.headDeductions ?? 0))] : []),
    box('advance'), box('other'),
    { ...money('net', 'To Pay', (l) => l.net), textStyle: () => styles.bold, total: () => rupees(run.totals.net) },
  ];
  const excel = <Button title="Excel" icon="download" variant="outline" onPress={() => void download('excel')} loading={busy === 'excel'} style={phone ? styles.grow : undefined} testID="payroll-excel" />;
  const buttons = draft ? (
    <>
      {phone ? null : <Button title="Calculate Again" variant="outline" onPress={() => void act('recalc', () => payrollApi.recalculate(id))} loading={busy === 'recalc'} testID="payroll-recalc" />}
      {excel}
      <Button title="Finish This Month" onPress={() => setAsking('finish')} style={phone ? styles.grow : undefined} testID="payroll-finalize" />
    </>
  ) : (
    <>
      <Button title="File For Tally" icon="download" variant="outline" onPress={() => void download('tally')} loading={busy === 'tally'} style={phone ? styles.grow : undefined} testID="payroll-tally" />
      {excel}
    </>
  );

  return (
    <AppScreen title={`Pay For ${monthLabel(run.month, run.month.slice(0, 4) !== String(new Date().getFullYear()))}`} onBack={() => navigation.navigate('Payroll')} right={phone ? undefined : buttons} footer={phone ? buttons : undefined} testID="payroll-run-screen">
      <Panel testID="payroll-status">
        {draft ? (
          <Text style={styles.text}><Text style={styles.bold}>The app fills this from attendance.</Text> It is only a start. Press any box and type your own number. Empty a box to get the attendance figure back. Changed boxes turn yellow, and the total is worked out again.</Text>
        ) : <Text style={styles.text}><Text style={styles.bold}>This month is finished{run.finalizedAt ? `, ${formatDate(run.finalizedAt)}` : ''}.</Text> The numbers are locked, and each person can see their payslip.</Text>}
        {run.reopenReason && draft ? <Text style={styles.warn}>Opened again: {run.reopenReason}</Text> : null}
        {flagged.length ? <Text style={styles.warn} testID="payroll-flagged">Check attendance first: {flagged.map((l) => `${l.name} (${l.flaggedDays} day${l.flaggedDays === 1 ? '' : 's'})`).join(', ')} had missed check outs or corrections.</Text> : null}
        {phone && draft ? <Button title="Calculate Again" variant="outline" onPress={() => void act('recalc', () => payrollApi.recalculate(id))} loading={busy === 'recalc'} testID="payroll-recalc" /> : null}
      </Panel>
      {error && !open && !asking ? <ErrorBanner message={error} testID="payroll-run-error" /> : null}
      <DataTable columns={columns} rows={run.lines} keyOf={(l) => l.id} testID="payroll-lines" rowTestID={(l) => `payroll-line-${l.name}`} onRowPress={openLine} footLabel="Total"
        phoneRow={(l) => ({ title: l.name, sub: `${l.daysPresent + (l.leaveDays ?? 0)} days, earned ${rupees(l.basePay)}${BOXES.some((k) => byHand(l, k)) ? ', changed by hand' : ''}`, right: <Text style={styles.bold}>{rupees(l.net)}</Text> })} />
      {phone ? <Panel><Lines items={[{ label: 'Total to pay', value: rupees(run.totals.net), testID: 'payroll-net' }]} /></Panel> : null}
      {changes.length ? <Panel testID="payroll-changes"><Text style={styles.text}><Text style={styles.bold}>Changed by hand:</Text> {changes.join(' ')}</Text></Panel> : null}
      {draft ? null : (
        <Panel title="Which Projects Pay This" testID="payroll-allocations">
          {allocations.length ? <Lines items={allocations.map((a) => ({ label: a.project ? brandName(a.project.name) : 'Company', sub: a.description, value: rupees(a.amount), testID: `payroll-alloc-${a.project?.code ?? 'none'}` }))} />
            : <Text style={styles.muted}>Nothing is charged to a project this month.</Text>}
          <Button title="Open This Month Again" variant="outline" onPress={() => setAsking('reopen')} style={styles.self} testID="payroll-reopen-open" />
        </Panel>
      )}

      {open ? (
        <Dialog title={`Pay Of ${open.name}`} help={monthLabel(run.month)} onClose={() => setOpen(null)} testID="payroll-edit"
          footer={draft ? <><Button title="Cancel" variant="outline" onPress={() => setOpen(null)} /><Button title="Save" onPress={() => void saveLine()} loading={busy === 'line'} testID="pl-save" /></> : <Button title="Close" variant="outline" onPress={() => setOpen(null)} />}>
          <Lines items={[
            ...payslipLines(open), { label: 'Hours worked', value: formatNumber(hours(open.netMinutes ?? open.workedMinutes)) },
            ...(open.heads ?? []).map((h) => ({ label: h.name, value: rupees(h.kind === 'deduction' ? -h.amount : h.amount) })),
            { label: 'Advance left before this', value: rupees(open.advanceOutstanding) }, { label: 'To pay', value: rupees(open.net) },
          ]} />
          {draft ? (
            <FormGrid>
              <TextField label="Add To The Pay (₹)" value={form.adjustment} onChangeText={(v) => setForm({ ...form, adjustment: v })} testID="pl-adjustment" />
              <TextField label="Advance Cut (₹)" value={form.advanceDeduction} onChangeText={(v) => setForm({ ...form, advanceDeduction: v })} testID="pl-advance" />
              <TextField label="Other Cut (₹)" value={form.otherDeduction} onChangeText={(v) => setForm({ ...form, otherDeduction: v })} testID="pl-other" />
              <TextField label="Note On The Payslip" value={form.note} onChangeText={(v) => setForm({ ...form, note: v })} testID="pl-note" />
            </FormGrid>
          ) : null}
          {error ? <ErrorBanner message={error} testID="payroll-run-error" /> : null}
        </Dialog>
      ) : null}
      {asking ? (
        <Dialog title={asking === 'finish' ? `Finish ${monthLabel(run.month)}?` : `Open ${monthLabel(run.month)} Again?`} onClose={() => setAsking('')} testID="payroll-ask"
          help={asking === 'finish' ? `${run.lines.length} people, ${rupees(run.totals.net)} to pay. The numbers are locked, each person gets their payslip, and the pay goes to the cost of the projects.` : 'The payslips are taken back until you finish the month again.'}
          footer={(
            <>
              <Button title="Cancel" variant="outline" onPress={() => setAsking('')} />
              {asking === 'finish' ? <Button title="Finish" onPress={() => void act('finalize', () => payrollApi.finalize(id)).then((ok) => { if (ok) setAsking(''); })} loading={busy === 'finalize'} testID="payroll-finalize-yes" />
                : <Button title="Open Again" onPress={() => void act('reopen', () => payrollApi.reopen(id, reason.trim())).then((ok) => { if (ok) { setAsking(''); setReason(''); } })} disabled={reason.trim().length < 3} loading={busy === 'reopen'} testID="payroll-reopen" />}
            </>
          )}>
          {asking === 'reopen' ? <TextField label="Reason" value={reason} onChangeText={setReason} testID="payroll-reopen-reason" /> : null}
          {error ? <ErrorBanner message={error} testID="payroll-run-error" /> : null}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  self: { alignSelf: 'flex-start' },
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  bold: { fontSize: 15, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  warn: { fontSize: 14, lineHeight: 20, color: colors.warning },
  box: { width: 0, minWidth: '100%', minHeight: 38, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: 8, textAlign: 'right', fontSize: 15, color: colors.text },
  changed: { backgroundColor: '#FFF7C2', borderColor: '#D9C452' },
  editing: { borderColor: colors.action, borderWidth: 2 },
});
