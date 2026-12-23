import { useState } from 'react';
import { Text, View } from 'react-native';
import { parseNumber } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../shared/ui/Banner';
import { TextField } from '../../shared/ui/TextField';
import { UnitField } from '../../shared/ui/UnitField';
import { s, useAction } from '../inventory/ui';
import { projectFinanceApi } from './projectFinanceApi';

const EMPTY = { serialNo: '', description: '', unit: '', quantity: '', rate: '', reason: '' };
interface Props { projectId: string; showRate: boolean; changeRequests?: { id: string; number: string }[]; onDone: () => void }

// Work the client asked for outside the tender BOQ. It joins the contract value only after the company owner approves it.
export function AdditionalWorkForm({ projectId, showRate, changeRequests = [], onDone }: Props) {
  const [w, setW] = useState(EMPTY);
  const [crId, setCrId] = useState('');
  const { busy, problem, run } = useAction(onDone);
  const set = (k: keyof typeof EMPTY) => (t: string) => setW((x) => ({ ...x, [k]: t }));
  const save = () => run('aw', async () => {
    await projectFinanceApi.addWork(projectId, { ...w, quantity: parseNumber(w.quantity) ?? 0, rate: showRate ? parseNumber(w.rate) ?? 0 : 0, ...(crId ? { changeRequestId: crId } : {}) });
    setW(EMPTY);
  });
  return (
    <View style={s.form} testID="aw-form">
      <Text style={s.title}>Record additional (non-tendered) work</Text>
      {problem ? <ErrorBanner message={problem} /> : null}
      <View style={s.row}>
        <View style={s.cell}><TextField label="S.No" value={w.serialNo} onChangeText={set('serialNo')} testID="aw-serial" /></View>
        <View style={s.cell}><TextField label="Description" value={w.description} onChangeText={set('description')} testID="aw-desc" /></View>
        <View style={s.cell}><UnitField label="Unit" value={w.unit} onChangeText={set('unit')} testID="aw-unit" /></View>
        <View style={s.cell}><TextField label="Quantity" value={w.quantity} onChangeText={set('quantity')} keyboardType="decimal-pad" testID="aw-qty" /></View>
        {showRate ? <View style={s.cell}><TextField label="Rate ₹" value={w.rate} onChangeText={set('rate')} keyboardType="decimal-pad" testID="aw-rate" /></View> : null}
      </View>
      <TextField label="Why (client instruction)" value={w.reason} onChangeText={set('reason')} testID="aw-reason" />
      {changeRequests.length ? <ChoiceChips label="Change request" options={[{ value: '', label: 'None' }, ...changeRequests.map((c) => ({ value: c.id, label: c.number }))]} value={crId} onChange={setCrId} testID="aw-cr" /> : null}
      <Button title="Add to register" onPress={save} loading={busy === 'aw'} testID="aw-save" />
    </View>
  );
}
