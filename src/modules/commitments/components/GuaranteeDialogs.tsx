import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatDate, parseNumber } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { Dialog } from '../../../shared/ui/Dialog';
import { FormGrid, Lines, Row, WideField } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { useAction } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { rupees } from '../../invoice/money';
import { commitmentsApi, type Guarantee } from '../commitmentsApi';

export const TYPES = [{ value: 'performance', label: 'Performance' }, { value: 'advance_payment', label: 'Advance' }, { value: 'retention', label: 'Money Kept Back' }, { value: 'bid', label: 'Tender' }];

export function AddGuarantee({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { busy, problem, run } = useAction(onDone);
  const [f, setF] = useState({ number: '', bank: '', beneficiary: '', amount: '', issueDate: '', expiryDate: '', type: 'performance' });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => { if (await run('bg', () => commitmentsApi.addGuarantee({ ...f, amount: parseNumber(f.amount) ?? 0 }))) onClose(); };
  return (
    <Dialog title="Add Bank Guarantee" help="A promise from the bank that the client holds. You get a message before it ends." onClose={onClose} width={680} testID="bg-dialog"
      footer={<><Button title="Close" variant="outline" onPress={onClose} /><Button title="Save" onPress={() => void save()} loading={busy === 'bg'} testID="bg-save" /></>}>
      <FormGrid>
        <TextField label="Given to" value={f.beneficiary} onChangeText={set('beneficiary')} testID="bg-beneficiary" />
        <TextField label="Bank" value={f.bank} onChangeText={set('bank')} testID="bg-bank" />
        <TextField label="Guarantee number" value={f.number} onChangeText={set('number')} testID="bg-number" />
        <TextField label="Amount" value={f.amount} onChangeText={set('amount')} keyboardType="decimal-pad" inputMode="decimal" testID="bg-amount" />
        <DateField label="Start date" value={f.issueDate} onChange={set('issueDate')} testID="bg-issueDate" />
        <DateField label="End date" value={f.expiryDate} onChange={set('expiryDate')} testID="bg-expiryDate" />
        <WideField><ChoiceChips label="Type" options={TYPES} value={f.type} onChange={set('type')} testID="bg-type" /></WideField>
      </FormGrid>
      {problem ? <ErrorBanner message={problem} testID="bg-problem" /> : null}
    </Dialog>
  );
}

// One guarantee: renew it, mark it given back, or change when the message comes.
export function GuaranteeDialog({ row: b, onClose, onDone }: { row: Guarantee; onClose: () => void; onDone: () => void }) {
  const { busy, problem, run } = useAction(onDone);
  const [f, setF] = useState({ expiry: '', reference: '', days: '' });
  const act = async (key: string, fn: () => Promise<unknown>) => { if (await run(key, fn)) onClose(); };
  return (
    <Dialog title={b.beneficiary} help={`${b.bank}, ${b.number}`} onClose={onClose} width={620} testID="bg-one" footer={<Button title="Close" variant="outline" onPress={onClose} />}>
      <Lines items={[{ label: 'Amount', value: rupees(b.amount) }, { label: 'Ends', value: formatDate(b.expiryDate) }, { label: 'Type', value: TYPES.find((t) => t.value === b.type)?.label ?? b.type }, { label: 'Renewed', value: `${b.renewals.length} times` }]} />
      {b.status === 'active' ? (
        <>
          <Text style={styles.h2}>Renew</Text>
          <FormGrid>
            <DateField label="New end date" value={f.expiry} onChange={(expiry) => setF({ ...f, expiry })} testID="bg-new-expiry" />
            <TextField label="Letter number" value={f.reference} onChangeText={(reference) => setF({ ...f, reference })} testID="bg-reference" />
          </FormGrid>
          <Row style={styles.gap}>
            <Button title="Renew" onPress={() => void act('renew', () => commitmentsApi.renew(b.id, f.expiry, f.reference))} loading={busy === 'renew'} testID="bg-renew" />
            <Button title="Client Gave It Back" variant="outline" onPress={() => void act('close', () => commitmentsApi.close(b.id, f.reference))} loading={busy === 'close'} testID="bg-released" />
          </Row>
          <FormGrid>
            <TextField label="Message this many days before" value={f.days} placeholder={String(b.leadDays)} onChangeText={(days) => setF({ ...f, days })} keyboardType="number-pad" testID={`bg-alert-${b.number}`} />
            <Button title="Save Days" variant="outline" onPress={() => void act('days', () => commitmentsApi.setAlert(b.id, parseNumber(f.days)))} loading={busy === 'days'} style={styles.low} testID="bg-alert-save" />
          </FormGrid>
        </>
      ) : null}
      {problem ? <ErrorBanner message={problem} testID="bg-problem" /> : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text },
  gap: { gap: 10 },
  low: { alignSelf: 'flex-start', marginTop: 26 },
});
