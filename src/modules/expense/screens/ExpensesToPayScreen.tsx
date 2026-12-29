import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors } from '../../../shared/designSystem';
import { formatDate, todayLocal } from '../../../shared/format';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Panel } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { useAction, useData } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { rupees } from '../../invoice/money';
import { AttachmentList } from '../../requisition/components/Attachments';
import { expenseApi, type Expense, type PaymentMode } from '../expenseApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ExpensesToPay'>;
type Draft = { mode: PaymentMode; reference: string; paidDate: string };
const MODES = [{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }, { value: 'upi', label: 'UPI' }];
const who = (e: Expense) => e.employee?.name ?? e.payee;

// Approved expenses the office has still to pay back. Once paid, they count in the project cost and go to Tally.
export function ExpensesToPayScreen({ navigation, route }: Props) {
  const page = useRowPage(navigation, route); // one expense and its payment are a page of their own
  const { data, error, reload } = useData(useCallback(() => expenseApi.report({ status: 'approved' }), []));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const draftOf = (id: string): Draft => drafts[id] ?? { mode: 'bank', reference: '', paidDate: todayLocal() };
  const edit = (id: string, patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [id]: { ...draftOf(id), ...patch } }));
  const pay = (id: string) => {
    const d = draftOf(id);
    if (d.mode !== 'cash' && !d.reference.trim()) return setProblem('Enter the payment number');
    return run(`pay-${id}`, () => expenseApi.pay(id, { mode: d.mode, reference: d.reference.trim() || undefined, paidDate: d.paidDate })).then((done) => { if (done) page.hide(); });
  };
  useEffect(() => navigation.addListener?.('focus', () => { void reload(); }), [navigation, reload]);
  const back = () => navigation.navigate('MyExpenses');

  if (error) return <AppScreen title="Pay Expenses" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  const e = data?.rows.find((x) => x.id === page.open);
  if (e) {
    const d = draftOf(e.id);
    return (
      <AppScreen title={who(e)} onBack={page.hide} testID="expense-pay-page">
        {problem ? <ErrorBanner message={problem} testID="pay-problem" /> : null}
        <Panel title={`${who(e)}, ${e.category}`} right={<Text style={styles.amount}>{rupees(e.amount)}</Text>} testID="pay-detail">
          <Text style={styles.muted}>{e.note}. {formatDate(e.date)}, for {e.projectName ?? 'the office'}{e.billNo ? `, bill ${e.billNo}` : ''}</Text>
          <AttachmentList items={e.attachments} onError={setProblem} fetchFile={(a) => expenseApi.downloadAttachment(e.id, a)} />
          <FormGrid columns={3}>
            <ChoiceChips label="Paid by" value={d.mode} onChange={(v) => edit(e.id, { mode: v as PaymentMode })} options={MODES} testID={`pay-mode-${e.number}`} />
            <TextField label={d.mode === 'cash' ? 'Payment number, if any' : 'Payment number'} value={d.reference} onChangeText={(v) => edit(e.id, { reference: v })} maxLength={80} testID={`pay-ref-${e.number}`} />
            <DateField label="Paid on" value={d.paidDate} onChange={(v) => edit(e.id, { paidDate: v })} testID={`pay-date-${e.number}`} />
          </FormGrid>
          <Button title="Mark Paid" variant="outline" icon="check" onPress={() => void pay(e.id)} loading={busy === `pay-${e.id}`} style={styles.self} testID={`pay-submit-${e.number}`} />
        </Panel>
      </AppScreen>
    );
  }
  const columns: Column<Expense>[] = [
    { key: 'who', label: 'Pay To', width: 180, render: who, sort: who },
    { key: 'type', label: 'Type', width: 130, render: (x) => x.category },
    { key: 'note', label: 'Note', width: 220, render: (x) => [x.note, x.billNo ? `bill ${x.billNo}` : ''].filter(Boolean).join(', ') },
    { key: 'for', label: 'For', width: 160, render: (x) => x.projectName ?? 'Office', sort: (x) => x.projectName ?? 'Office' },
    { key: 'date', label: 'Date', width: 120, render: (x) => formatDate(x.date), sort: (x) => x.date },
    { key: 'amount', label: 'Amount', width: 120, align: 'right', render: (x) => rupees(x.amount), sort: (x) => x.amount },
    { key: 'act', label: '', width: 100, align: 'right', noExport: true, render: (x) => <Button title="Pay" variant="outline" onPress={() => page.show(x.id)} testID={`pay-open-${x.number}`} /> },
  ];
  return (
    <AppScreen title="Pay Expenses" subtitle={data?.rows.length ? `${data.total.count} approved, ${rupees(data.total.amount)}` : undefined} onBack={back} testID="expenses-to-pay-screen">
      {!data ? <ActivityIndicator /> : null}
      {data?.rows.length === 0 ? <EmptyState title="Nothing waiting for payment" body="Approved expenses will show here for you to pay." /> : null}
      {data?.rows.length ? <DataTable columns={columns} rows={data.rows} keyOf={(x) => x.id} rowTestID={(x) => `pay-${x.number}`} onRowPress={(x) => page.show(x.id)} testID="pay-table" /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 18, fontWeight: '600', color: colors.text },
  muted: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
  self: { alignSelf: 'flex-start' },
});
