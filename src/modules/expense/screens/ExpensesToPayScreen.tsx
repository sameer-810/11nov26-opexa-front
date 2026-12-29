import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors } from '../../../shared/designSystem';
import { formatDate, todayLocal } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Panel } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { useAction, useData } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { rupees } from '../../invoice/money';
import { AttachmentList } from '../../requisition/components/Attachments';
import { expenseApi, type PaymentMode } from '../expenseApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ExpensesToPay'>;
type Draft = { mode: PaymentMode; reference: string; paidDate: string };
const MODES = [{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }, { value: 'upi', label: 'UPI' }];

// Approved expenses the office has still to pay back. Once paid, they count in the project cost and go to Tally.
export function ExpensesToPayScreen({ navigation }: Props) {
  const { data, error, reload } = useData(useCallback(() => expenseApi.report({ status: 'approved' }), []));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const draftOf = (id: string): Draft => drafts[id] ?? { mode: 'bank', reference: '', paidDate: todayLocal() };
  const edit = (id: string, patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [id]: { ...draftOf(id), ...patch } }));
  const pay = (id: string) => {
    const d = draftOf(id);
    if (d.mode !== 'cash' && !d.reference.trim()) return setProblem('Enter the payment number');
    return run(`pay-${id}`, () => expenseApi.pay(id, { mode: d.mode, reference: d.reference.trim() || undefined, paidDate: d.paidDate }));
  };
  const back = () => navigation.navigate('MyExpenses');

  if (error) return <AppScreen title="Pay Expenses" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  return (
    <AppScreen title="Pay Expenses" subtitle={data?.rows.length ? `${data.total.count} approved, ${rupees(data.total.amount)}` : undefined} onBack={back} testID="expenses-to-pay-screen">
      {problem ? <ErrorBanner message={problem} testID="pay-problem" /> : null}
      {!data ? <ActivityIndicator /> : null}
      {data?.rows.length === 0 ? <EmptyState title="Nothing waiting for payment" body="Approved expenses will show here for you to pay." /> : null}
      {data?.rows.map((e) => {
        const d = draftOf(e.id);
        return (
          <Panel key={e.id} title={`${e.employee?.name ?? e.payee}, ${e.category}`} right={<Text style={styles.amount}>{rupees(e.amount)}</Text>} testID={`pay-${e.number}`}>
            <Text style={styles.muted}>{e.note}. {formatDate(e.date)}, for {e.projectName ?? 'the office'}{e.billNo ? `, bill ${e.billNo}` : ''}</Text>
            <AttachmentList items={e.attachments} onError={setProblem} fetchFile={(a) => expenseApi.downloadAttachment(e.id, a)} />
            <FormGrid columns={3}>
              <ChoiceChips label="Paid by" value={d.mode} onChange={(v) => edit(e.id, { mode: v as PaymentMode })} options={MODES} testID={`pay-mode-${e.number}`} />
              <TextField label={d.mode === 'cash' ? 'Payment number, if any' : 'Payment number'} value={d.reference} onChangeText={(v) => edit(e.id, { reference: v })} maxLength={80} testID={`pay-ref-${e.number}`} />
              <DateField label="Paid on" value={d.paidDate} onChange={(v) => edit(e.id, { paidDate: v })} testID={`pay-date-${e.number}`} />
            </FormGrid>
            <Button title="Mark Paid" variant="outline" icon="check" onPress={() => void pay(e.id)} loading={busy === `pay-${e.id}`} style={styles.self} testID={`pay-submit-${e.number}`} />
          </Panel>
        );
      })}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 18, fontWeight: '600', color: colors.text },
  muted: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
  self: { alignSelf: 'flex-start' },
});
