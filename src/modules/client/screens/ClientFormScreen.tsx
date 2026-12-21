import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { s, errText } from '../../inventory/ui';
import { clientApi, type ClientInput } from '../clientApi';
const blank: ClientInput = { name: '', companyName: '', gstNumber: '', clientPoNumber: '', address: '' };
export function ClientFormScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'ClientForm'>) {
  const id = route.params.id; const returnToProject = route.params.returnToProject;
  const [form, setForm] = useState<ClientInput>(blank); const [loading, setLoading] = useState(Boolean(id)); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [projects, setProjects] = useState<{ id: string; code: string; name: string; status: string }[]>([]);
  useEffect(() => { if (id) clientApi.get(id).then((c) => setForm({ name: c.name, companyName: c.companyName, gstNumber: c.gstNumber, clientPoNumber: c.clientPoNumber, address: c.address })).catch((e) => setError(errText(e))).finally(() => setLoading(false)); }, [id]);
  useEffect(() => { if (id) clientApi.projects(id).then(setProjects).catch(() => setProjects([])); }, [id]);
  const set = (k: keyof ClientInput) => (v: string) => setForm((x) => ({ ...x, [k]: v }));
  const save = async () => { setError(''); if (form.name.trim().length < 2 || form.companyName.trim().length < 2) return setError('Client name and company name are required'); setBusy(true); try { const c = id ? await clientApi.update(id, form) : await clientApi.create(form); if (returnToProject) navigation.navigate('NewProject', { clientId: c.id }); else navigation.replace('Clients'); } catch (e) { setError(errText(e)); } finally { setBusy(false); } };
  if (loading) return <AppScreen title="Client" onBack={() => navigation.goBack()}><ActivityIndicator /></AppScreen>;
  return <AppScreen title={id ? 'Edit client' : 'New client'} onBack={() => navigation.goBack()}><View style={s.form}>{error ? <ErrorBanner message={error} /> : null}<TextField label="Client name" value={form.name} onChangeText={set('name')} testID="client-name" /><TextField label="Company name" value={form.companyName} onChangeText={set('companyName')} testID="client-company" /><TextField label="GST number" value={form.gstNumber} onChangeText={set('gstNumber')} testID="client-gst" /><TextField label="Client PO number (optional)" value={form.clientPoNumber} onChangeText={set('clientPoNumber')} testID="client-po" /><TextField label="Main branch office address" value={form.address} onChangeText={set('address')} multiline testID="client-address" />{id ? <><Text style={s.title}>Linked projects</Text>{projects.length ? projects.map((p) => <Text key={p.id} style={s.muted}>{p.code} · {p.name} ({p.status})</Text>) : <Text style={s.muted}>No linked projects yet.</Text>}</> : null}<Button title={id ? 'Save changes' : 'Create client'} onPress={save} loading={busy} testID="save-client" /></View></AppScreen>;
}
