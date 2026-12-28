import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { FormGrid, List, Panel, Split, useWide, WideField } from '../../../shared/ui/page';
import { errText } from '../../inventory/ui';
import { clientApi, type ClientInput } from '../clientApi';
import { blankClient, clientProblem } from '../NewClientPanel';

type LinkedProject = { id: string; code: string; name: string; status: string };

export function ClientFormScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'ClientForm'>) {
  const id = route.params?.id;
  const phone = !useWide(600);
  const [form, setForm] = useState<ClientInput>(blankClient);
  const [projects, setProjects] = useState<LinkedProject[]>([]);
  const [loading, setLoading] = useState(Boolean(id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!id) return;
    clientApi.get(id).then((c) => setForm({ name: c.name, companyName: c.companyName, gstNumber: c.gstNumber, clientPoNumber: c.clientPoNumber, address: c.address })).catch((e) => setError(errText(e))).finally(() => setLoading(false));
    clientApi.projects(id).then(setProjects).catch(() => setProjects([]));
  }, [id]);
  const set = (k: keyof ClientInput) => (v: string) => setForm((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const wrong = clientProblem(form);
    setError(wrong);
    if (wrong) return;
    setBusy(true);
    try { await (id ? clientApi.update(id, form) : clientApi.create(form)); navigation.replace('Clients'); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  };

  const title = id ? 'Edit Client' : 'New Client';
  if (loading) return <AppScreen title={title} onBack={() => navigation.goBack()}><ActivityIndicator /></AppScreen>;
  const wide = phone ? { flex: 1 } : undefined;
  const buttons = <><Button title="Cancel" variant="outline" onPress={() => navigation.goBack()} style={wide} /><Button title="Save Client" onPress={save} loading={busy} style={wide} testID="save-client" /></>;
  return (
    <AppScreen title={title} onBack={() => navigation.goBack()} right={phone ? undefined : buttons} footer={phone ? buttons : undefined} testID="client-form-screen">
      {error ? <ErrorBanner message={error} /> : null}
      <Split
        main={(
          <Panel>
            <FormGrid>
              <TextField label="Name" value={form.name} onChangeText={set('name')} testID="client-name" />
              <TextField label="Company Name" value={form.companyName} onChangeText={set('companyName')} testID="client-company" />
              <TextField label="GST Number" value={form.gstNumber} onChangeText={set('gstNumber')} placeholder="Optional" testID="client-gst" />
              <TextField label="Client PO Number" value={form.clientPoNumber} onChangeText={set('clientPoNumber')} placeholder="Optional" testID="client-po" />
              <WideField><TextField label="Office Address" value={form.address} onChangeText={set('address')} multiline placeholder="Optional" testID="client-address" /></WideField>
            </FormGrid>
          </Panel>
        )}
        side={id ? <List title="Projects Of This Client" empty="No projects yet." items={projects.map((p) => ({ key: p.id, title: p.name, right: <StatusChip label={p.status} tone={p.status === 'active' ? 'success' : 'neutral'} />, onPress: () => navigation.navigate('ProjectWorkspace', { id: p.id }) }))} /> : undefined}
      />
    </AppScreen>
  );
}
