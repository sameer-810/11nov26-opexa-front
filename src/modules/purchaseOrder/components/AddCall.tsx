import { useState } from 'react';
import { View } from 'react-native';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { FormGrid, Panel } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { todayLocal } from '../../../shared/format';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { procurementApi } from '../../procurement/api/procurementApi';
import { errorText, styles } from '../../procurement/ui';

// A short note of a phone call: what the supplier said and the new date.
export function AddCall({ purchaseOrderId, onSaved }: { purchaseOrderId: string; onSaved: () => void }) {
  const [said, setSaid] = useState('');
  const [date, setDate] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (said.trim().length < 2) return setProblem('Write what they said');
    if (date && !isDate(date)) return setProblem('Choose the new date');
    setBusy(true); setProblem('');
    try {
      await procurementApi.addFollowUp({ purchaseOrderId, method: 'call', remarks: said.trim(), ...(date ? { promisedDate: date, status: 'promised' } : {}) });
      setSaid(''); setDate('');
      onSaved();
    } catch (e) { setProblem(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Panel title="Add A Call" testID="add-call">
      {problem ? <ErrorBanner message={problem} testID="call-problem" /> : null}
      <FormGrid>
        <TextField label="What They Said" value={said} onChangeText={setSaid} placeholder="Type here" maxLength={1000} testID="call-said" />
        <DateBox label="New Date" value={date} onChange={setDate} minDate={todayLocal()} testID="call-date" />
      </FormGrid>
      <View style={styles.end}><Button title="Save Call" variant="outline" onPress={save} loading={busy} testID="call-save" /></View>
    </Panel>
  );
}
