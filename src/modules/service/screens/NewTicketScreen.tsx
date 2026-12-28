import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { FormGrid, Panel, WideField } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, noCode } from '../../inventory/blocks';
import { errText } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { PRIORITY_LABEL, serviceApi, type Asset, type NewTicket } from '../api/serviceApi';

type Props = NativeStackScreenProps<RootStackParamList, 'NewTicket'>;
type Priority = NewTicket['priority'];
const PRIORITIES = (['urgent', 'normal', 'low'] as Priority[]).map((v) => ({ value: v, label: PRIORITY_LABEL[v] }));

// A client's complaint: where, which machine, what is wrong and who will go.
export function NewTicketScreen({ navigation, route }: Props) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [f, setF] = useState({ projectId: route.params?.projectId ?? '', assetId: '', title: '', description: '', priority: 'normal' as Priority, contactName: '', contactPhone: '', person: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    projectApi.list().then((p) => setProjects(p.filter((x) => x.status !== 'closed'))).catch(() => setProjects([]));
    serviceApi.technicians().then(setPeople).catch(() => setPeople([]));
  }, []);
  useEffect(() => {
    setF((x) => ({ ...x, assetId: '' }));
    if (f.projectId) serviceApi.assets(f.projectId).then(setAssets).catch(() => setAssets([]));
  }, [f.projectId]);

  const save = async () => {
    setError('');
    if (!f.projectId) return setError('Choose the project');
    if (f.title.trim().length < 3) return setError('Write what is wrong');
    setBusy(true);
    let made = '';
    try {
      made = (await serviceApi.create({ projectId: f.projectId, assetId: f.assetId || undefined, title: f.title.trim(), description: f.description.trim() || undefined, priority: f.priority, contactName: f.contactName.trim() || undefined, contactPhone: f.contactPhone.trim() || undefined })).id;
      if (f.person) await serviceApi.assign(made, f.person);
      navigation.replace('TicketDetail', { id: made });
    } catch (e) {
      // The call itself is saved: it opens, and the person can be chosen there.
      if (made) return navigation.replace('TicketDetail', { id: made });
      setError(errText(e));
    }
    setBusy(false);
  };

  return (
    <ActionPage title="New Call" onBack={() => navigation.navigate('Service')} testID="new-ticket-screen" actions={[{ title: 'Save Call', primary: true, onPress: save, loading: busy, testID: 'nt-save' }]}>
      {error ? <ErrorBanner message={error} testID="nt-error" /> : null}
      {projects ? (
        <Panel>
          <FormGrid>
            <SelectField label="Project" options={projects.map((p) => ({ value: p.id, label: noCode(p.name) }))} value={f.projectId} onChange={set('projectId')} testID="nt-project" />
            {f.projectId && !assets.length ? <Text style={b.small}>No machine is added for this project yet. The call can still be saved.</Text> : (
              <SelectField label="Machine (If Known)" options={[{ value: '', label: 'Not Known' }, ...assets.map((a) => ({ value: a.id, label: `${[a.name, a.location, a.serialNo].filter(Boolean).join(', ')}${a.underWarranty ? '' : ' (Warranty Ended)'}` }))]} value={f.assetId} onChange={set('assetId')} testID="nt-asset" />
            )}
            <WideField><TextField label="What Is Wrong" value={f.title} onChangeText={set('title')} placeholder="AC not cooling in cabin 2" testID="nt-title" /></WideField>
            <WideField><TextField label="More Details (If Any)" value={f.description} onChangeText={set('description')} multiline testID="nt-desc" /></WideField>
            <ChoiceChips label="How Soon" options={PRIORITIES} value={f.priority} onChange={set('priority')} testID="nt-priority" />
            <SelectField label="Our Engineer (If Known)" options={[{ value: '', label: 'Choose Later' }, ...people.map((p) => ({ value: p.id, label: p.name }))]} value={f.person} onChange={set('person')} testID="nt-person" />
            <TextField label="Client Name" value={f.contactName} onChangeText={set('contactName')} testID="nt-cname" />
            <TextField label="Client Phone" value={f.contactPhone} onChangeText={set('contactPhone')} keyboardType="phone-pad" testID="nt-cphone" />
          </FormGrid>
        </Panel>
      ) : <ActivityIndicator />}
    </ActionPage>
  );
}
