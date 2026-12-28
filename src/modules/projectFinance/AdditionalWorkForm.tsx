import { useState } from 'react';
import { parseNumber } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { FormGrid, Panel } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { ErrorBanner } from '../../shared/ui/Banner';
import { TextField } from '../../shared/ui/TextField';
import { UnitField } from '../../shared/ui/UnitField';
import { useAction } from '../inventory/ui';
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
    <Panel title="Add Work The Client Asked For" testID="aw-form">
      {problem ? <ErrorBanner message={problem} /> : null}
      <FormGrid columns={3}>
        <TextField label="Number" value={w.serialNo} onChangeText={set('serialNo')} testID="aw-serial" />
        <TextField label="Work" value={w.description} onChangeText={set('description')} testID="aw-desc" />
        <UnitField label="Unit" value={w.unit} onChangeText={set('unit')} testID="aw-unit" />
        <TextField label="Quantity" value={w.quantity} onChangeText={set('quantity')} keyboardType="decimal-pad" testID="aw-qty" />
        {showRate ? <TextField label="Unit Price (₹)" value={w.rate} onChangeText={set('rate')} keyboardType="decimal-pad" testID="aw-rate" /> : null}
        <TextField label="Reason" value={w.reason} onChangeText={set('reason')} testID="aw-reason" />
        {changeRequests.length ? <SelectField label="Client Change" options={[{ value: '', label: 'None' }, ...changeRequests.map((c) => ({ value: c.id, label: c.number }))]} value={crId} onChange={setCrId} testID="aw-cr" /> : null}
      </FormGrid>
      <Button title="Add Work" variant="outline" onPress={save} loading={busy === 'aw'} style={{ alignSelf: 'flex-start' }} testID="aw-save" />
    </Panel>
  );
}
