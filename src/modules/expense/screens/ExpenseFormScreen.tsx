import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors } from '../../../shared/designSystem';
import { formatDate, parseNumber, todayLocal } from '../../../shared/format';
import { useIsSimple } from '../../../shared/uiMode';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Lines, Panel, Split, Steps, useWide, WideField, type Step } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { errText } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { rupees } from '../../invoice/money';
import { projectApi } from '../../project/api/projectApi';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { AttachmentList } from '../../requisition/components/Attachments';
import { dateIn } from '../../requisition/simple/simpleLines';
import { BillPhoto } from '../components/BillPhoto';
import { expenseApi, MODE_LABEL, STATUS_LABEL, statusTone, type Expense, type ExpenseCategory } from '../expenseApi';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'NewExpense' | 'ExpenseForm'>;
type Form = { categoryId: string; amount: string; date: string; projectId: string; note: string; billNo: string };
const OFFICE = 'office';
const EDITABLE = ['draft', 'sent_back'];

// Where the expense is: sent, approved, paid.
function stepsOf(v: Expense | null): Step[] {
  const at = !v || EDITABLE.includes(v.status) ? 0 : v.status === 'submitted' || v.status === 'rejected' ? 1 : v.status === 'approved' ? 2 : 3;
  const state = (n: number) => (at > n ? 'done' : at === n ? 'now' : 'later');
  return [
    { state: state(0), label: at > 0 ? 'Sent' : 'You Send', sub: v?.submittedAt ? formatDate(v.submittedAt) : undefined },
    { state: state(1), label: v?.status === 'rejected' ? 'Rejected' : 'Approval', sub: at > 1 ? undefined : 'Goes to all levels above, one of them approves' },
    { state: state(2), label: 'Paid', sub: v?.payment ? `${formatDate(v.payment.paidDate)}, ${MODE_LABEL[v.payment.mode]}${v.payment.reference ? ` ${v.payment.reference}` : ''}` : undefined },
  ];
}

// A new expense, one saved for later or sent back to correct and send again, or any expense to read.
export function ExpenseFormScreen({ navigation, route }: Props) {
  const owner = useIsOwner();
  const params = route.params as { id?: string; projectId?: string } | undefined;
  const id = params?.id;
  const small = !useWide(600);
  const guided = useIsSimple() || small; // photo first, then one question after another
  const [voucher, setVoucher] = useState<Expense | null>(null);
  const [cats, setCats] = useState<ExpenseCategory[] | null>(null);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState<Form>({ categoryId: '', amount: '', date: todayLocal(), projectId: params?.projectId ?? OFFICE, note: '', billNo: '' });
  const [otherDay, setOtherDay] = useState(false);
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [c, p, v] = await Promise.all([expenseApi.categories(), projectApi.list(), id ? expenseApi.get(id) : Promise.resolve(null)]);
      setCats(c); setProjects(p);
      if (v) {
        setVoucher(v);
        setForm({ categoryId: v.categoryId ?? '', amount: String(v.amount), date: v.date, projectId: v.projectId ?? OFFICE, note: v.note, billNo: v.billNo });
      }
    } catch (e) { setLoadError(errText(e)); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const set = (k: keyof Form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const category = cats?.find((c) => c.id === form.categoryId);
  const done = () => navigation.navigate('MyExpenses');

  // Saves the expense and uploads new photos; with `send` it also goes for approval.
  const save = async (send: boolean) => {
    const amount = parseNumber(form.amount);
    if (!form.categoryId) return setError('Choose what it was');
    if (!amount || amount <= 0) return setError('Enter the amount');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) return setError('Choose the date');
    if (form.note.trim().length < 3) return setError('Write a short note');
    if (send && category?.receiptRequired && !(voucher?.attachments.length ?? 0) && !picked.length) return setError('Add the photo of the bill');
    setError(''); setBusy(send ? 'submit' : 'save');
    try {
      const body = { categoryId: form.categoryId, amount, date: form.date, projectId: form.projectId === OFFICE ? null : form.projectId, note: form.note.trim(), billNo: form.billNo.trim() || undefined };
      let v = voucher ? await expenseApi.update(voucher.id, body) : await expenseApi.create(body);
      setVoucher(v);
      for (const f of picked) v = await expenseApi.addAttachment(v.id, f);
      setPicked([]);
      if (send) v = await expenseApi.submit(v.id);
      setVoucher(v);
      done();
    } catch (e) { setError(errText(e)); } finally { setBusy(''); }
  };
  const discard = async () => {
    if (!voucher) return navigation.goBack();
    setBusy('discard');
    try { await expenseApi.discard(voucher.id); done(); } catch (e) { setError(errText(e)); setBusy(''); }
  };
  const removeSaved = async (docId: string) => {
    if (!voucher) return;
    try { setVoucher(await expenseApi.removeAttachment(voucher.id, docId)); } catch (e) { setError(errText(e)); }
  };

  const editable = !voucher || EDITABLE.includes(voucher.status);
  const title = !id && !voucher ? 'Add Expense' : editable ? 'Change Expense' : voucher?.note || 'Expense';
  if (loadError) return <AppScreen title={title} onBack={() => navigation.goBack()}><ErrorState message={loadError} onRetry={load} /></AppScreen>;
  if (!cats) return <AppScreen title={title} onBack={() => navigation.goBack()}><ActivityIndicator /></AppScreen>;

  const flex = small ? styles.flex : undefined;
  const send = <Button title={owner ? 'Approve' : voucher?.status === 'sent_back' ? 'Send Again' : 'Send For Approval'} onPress={() => void save(true)} loading={busy === 'submit'} disabled={Boolean(busy)} testID="exp-submit" style={flex} />;
  const later = <Button title="Save For Later" variant="outline" onPress={() => void save(false)} loading={busy === 'save'} disabled={Boolean(busy)} testID="exp-save" style={flex} />;
  const drop = !voucher || voucher.status === 'draft' ? <Button title={voucher ? 'Delete' : 'Do Not Save'} variant="ghost" onPress={() => void discard()} loading={busy === 'discard'} disabled={Boolean(busy)} style={styles.self} testID="exp-discard" /> : null;
  const what = cats.length > 9
    ? <SelectField label="What was it" value={form.categoryId} onChange={set('categoryId')} options={cats.map((c) => ({ value: c.id, label: c.name, hint: c.receiptRequired ? undefined : 'No bill needed' }))} placeholder="Choose" testID="exp-category" />
    : <ChoiceChips label="What was it" value={form.categoryId} onChange={set('categoryId')} options={cats.map((c) => ({ value: c.id, label: c.name }))} testID="exp-category" />;
  const amount = <TextField label="Amount" value={form.amount} onChangeText={set('amount')} keyboardType="decimal-pad" inputMode="decimal" testID="exp-amount" />;
  const forWhom = <SelectField label="For" value={form.projectId} onChange={set('projectId')} options={[{ value: OFFICE, label: 'Office, No Project' }, ...projects.map((p) => ({ value: p.id, label: p.name }))]} testID="exp-project" />;
  const date = <DateField label="Date" value={form.date} onChange={set('date')} testID="exp-date" />;
  const billNo = <TextField label="Bill number" value={form.billNo} onChangeText={set('billNo')} maxLength={60} testID="exp-bill" />;
  const note = <TextField label="Note" value={form.note} onChangeText={set('note')} maxLength={500} multiline={!guided} testID="exp-note" />;
  const noBill = category && !category.receiptRequired ? <Text style={styles.muted}>No bill photo needed for {category.name}.</Text> : null;
  const photo = (tall: boolean) => <BillPhoto title={tall ? 'Take Or Choose A Photo' : 'Photo Of The Bill'} tall={tall} picked={picked} onPick={setPicked} saved={voucher?.attachments} onRemoveSaved={(x) => void removeSaved(x)} onProblem={setError} />;
  const day = otherDay ? 'other' : form.date === dateIn(0) ? 'today' : form.date === dateIn(-1) ? 'yesterday' : 'other';
  const alerts = (
    <>
      {voucher?.reviewComment ? <Text style={styles.warn} testID="exp-review-comment">Approver: {voucher.reviewComment}</Text> : null}
      {error ? <ErrorBanner message={error} testID="exp-error" /> : null}
    </>
  );

  return (
    <AppScreen title={title} help={small && editable ? 'Add one expense with its bill' : undefined} onBack={done} right={editable && !small ? <>{later}{send}</> : undefined} footer={editable && small ? <>{later}{send}</> : undefined} testID="expense-form-screen">
      {editable && guided ? (
        <>
          {alerts}{photo(false)}{noBill}{amount}{what}{forWhom}
          <ChoiceChips label="Date" value={day} onChange={(v) => { setOtherDay(v === 'other'); if (v !== 'other') set('date')(dateIn(v === 'today' ? 0 : -1)); }}
            options={[{ value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' }, { value: 'other', label: 'Other' }]} testID="exp-when" />
          {day === 'other' ? date : null}
          {note}{billNo}{drop}
        </>
      ) : editable ? (
        <Split width={300} side={<Panel title="Bill Photo">{photo(true)}{noBill}<Steps items={stepsOf(voucher)} testID="exp-steps" /></Panel>} main={(
          <>
            {alerts}
            <Panel><FormGrid><WideField>{what}</WideField>{amount}{date}{forWhom}{billNo}<WideField>{note}</WideField></FormGrid>{drop}</Panel>
          </>
        )} />
      ) : voucher ? (
        <Split width={300} side={<Panel title="Where It Is"><Steps items={stepsOf(voucher)} testID="exp-steps" /></Panel>} main={(
          <>
            {alerts}
            <Panel testID="exp-readonly" title={rupees(voucher.amount)} right={<StatusChip label={STATUS_LABEL[voucher.status]} tone={statusTone(voucher.status)} testID="exp-status" />}>
              <Lines items={[
                { label: 'What was it', value: voucher.category }, { label: 'Date', value: formatDate(voucher.date) }, { label: 'For', value: voucher.projectName ?? 'Office' },
                ...(voucher.employee?.name ? [{ label: 'By', value: voucher.employee.name }] : []), ...(voucher.payee ? [{ label: 'Paid to', value: voucher.payee }] : []), ...(voucher.billNo ? [{ label: 'Bill number', value: voucher.billNo }] : []), ...(voucher.number ? [{ label: 'Voucher number', value: voucher.number }] : []),
              ]} />
              {voucher.voided ? <Text style={styles.bad}>Cancelled: {voucher.voided.reason}</Text> : null}
              <AttachmentList items={voucher.attachments} onError={setError} fetchFile={(a) => expenseApi.downloadAttachment(voucher.id, a)} />
            </Panel>
          </>
        )} />
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  self: { alignSelf: 'flex-start' },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  warn: { fontSize: 15, lineHeight: 21, color: '#8A3F0C' },
  bad: { fontSize: 15, lineHeight: 21, color: colors.danger },
});
