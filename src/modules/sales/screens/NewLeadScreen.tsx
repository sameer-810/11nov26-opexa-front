import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { parseNumber } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { FormGrid, Panel, useWide, WideField } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { DateField } from '../../invoice/components/DateField';
import { salesApi, SOURCES } from '../salesApi';

type Props = NativeStackScreenProps<RootStackParamList, 'NewLead'>;

export function NewLeadScreen({ navigation }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [f, setF] = useState({ clientName: '', contactName: '', phone: '', email: '', siteAddress: '', source: 'call', requirement: '', estValue: '', nextFollowUp: '', ownerId: user?.id ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { salesApi.people().then(setPeople).catch(() => undefined); }, []);
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  const save = async () => {
    setError('');
    setErrors({});
    const estValue = f.estValue.trim() ? parseNumber(f.estValue) : 0;
    if (estValue === null) return setErrors({ estValue: 'Enter a number' });
    setBusy(true);
    try {
      const l = await salesApi.create({ ...f, estValue, ownerId: f.ownerId || undefined });
      navigation.replace('LeadDetail', { id: l.id });
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
        setError(e.message);
      } else setError('Could not save');
    }
    setBusy(false);
  };

  const button = <Button title="Save Enquiry" onPress={save} loading={busy} testID="nl-save" style={phone ? { flex: 1 } : undefined} />;
  return (
    <AppScreen title="New Enquiry" onBack={() => navigation.navigate('Sales')} right={phone ? undefined : button} footer={phone ? button : undefined} testID="new-lead-screen">
      {error ? <ErrorBanner message={error} testID="nl-error" /> : null}
      <Panel>
        <FormGrid>
          <TextField label="Client or company" value={f.clientName} onChangeText={set('clientName')} error={errors.clientName} testID="nl-client" />
          <TextField label="Contact person" value={f.contactName} onChangeText={set('contactName')} testID="nl-contact" />
          <TextField label="Phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" error={errors.phone} testID="nl-phone" />
          <TextField label="Email" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" error={errors.email} testID="nl-email" />
          <WideField><TextField label="Site address" value={f.siteAddress} onChangeText={set('siteAddress')} testID="nl-site" /></WideField>
          <WideField><TextField label="What they need" value={f.requirement} onChangeText={set('requirement')} multiline placeholder="VRF for 3 floors, about 60 TR" testID="nl-req" /></WideField>
          <SelectField label="How it came" options={SOURCES} value={f.source} onChange={set('source')} testID="nl-source" />
          <TextField label="Value, about" value={f.estValue} onChangeText={set('estValue')} keyboardType="decimal-pad" error={errors.estValue} testID="nl-value" />
          <DateField label="Call again on" value={f.nextFollowUp} onChange={set('nextFollowUp')} testID="nl-follow" />
          {people.length > 1 ? <SelectField label="Handled by" options={people.map((p) => ({ value: p.id, label: p.name }))} value={f.ownerId} onChange={set('ownerId')} testID="nl-owner" /> : null}
        </FormGrid>
        {errors.nextFollowUp ? <ErrorBanner message={errors.nextFollowUp} /> : null}
      </Panel>
    </AppScreen>
  );
}
