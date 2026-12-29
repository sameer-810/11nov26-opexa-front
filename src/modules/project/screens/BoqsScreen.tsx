import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { brandName } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { useAuth } from '../../../shared/store/useAuthStore';
import { canEditBoq } from '../../../shared/permissions';
import { Button } from '../../../shared/ui/Button';
import { DataTable } from '../../../shared/ui/DataTable';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Bar, SearchBox, useWide } from '../../../shared/ui/page';
import { pageHelp } from '../../../shared/pageHelp';
import { rupees } from '../../approval/words';
import { useData, errText } from '../../inventory/ui';
import { projectApi } from '../api/projectApi';
import { CreateNew } from '../components/CreateNew';
import type { BoqFrame } from '../components/BoqFrame';
import { BoqListPanel } from '../components/BoqListPanel';
import type { Project } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Boqs'>;

// BOQ from All Projects: choose a project, then its BOQ opens as on the project's own page.
export function BoqsScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const { data, error, reload } = useData(useCallback(() => projectApi.list(), []));
  const [projectId, setProjectId] = useState(route.params?.projectId ?? '');
  const [project, setProject] = useState<Project | null>(null);
  const [problem, setProblem] = useState('');
  const [search, setSearch] = useState('');
  // "+ Create BOQ": once the project is chosen, its BOQ list opens with the create form (name and pricing format).
  const [creatingFor, setCreatingFor] = useState('');

  const refresh = useCallback(async (id: string) => {
    setProblem('');
    try { setProject(await projectApi.get(id)); } catch (e) { setProject(null); setProblem(errText(e)); }
  }, []);
  useEffect(() => { if (route.params?.projectId) setProjectId(route.params.projectId); }, [route.params?.projectId]);
  useEffect(() => { setProject(null); if (projectId) void refresh(projectId); }, [projectId, refresh]);

  if (project) {
    const change = () => { setProjectId(''); setCreatingFor(''); };
    const frame: BoqFrame = ({ title, help, links, right, footer, onBack, children }) => (
      <AppScreen key={title ?? 'BOQ'} title={title ?? 'BOQ'} help={help ?? pageHelp('ProjectDetail')} links={links} right={right} footer={footer} onBack={onBack ?? change} testID="boqs-screen">{children}</AppScreen>
    );
    return (
      <BoqListPanel key={`${project.id}-${creatingFor === project.id ? 'new' : 'list'}`} project={project} startCreating={creatingFor === project.id} navigation={navigation} onChanged={() => void refresh(project.id)} frame={frame}
        about={<Bar style={styles.left}><Button title="Another Project" variant="outline" onPress={change} testID="boqs-change" /><Button title="Open Project" variant="outline" onPress={() => navigation.navigate('ProjectWorkspace', { id: project.id })} testID="boqs-open-project" /></Bar>} />
    );
  }

  const create = canEditBoq(user) ? <CreateNew title="Create BOQ" testID="create-boq" onGo={({ project: p }) => { setCreatingFor(p.id); setProjectId(p.id); }} /> : undefined;
  const q = search.trim().toLowerCase();
  const shown = (data ?? []).filter((p) => !q || `${p.code} ${p.name} ${p.clientName}`.toLowerCase().includes(q));
  return (
    <AppScreen title="BOQ" onBack={() => navigation.navigate('Dashboard')} testID="boqs-screen"
      right={phone ? undefined : create} footer={phone ? create : undefined}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      {(data?.length ?? 0) > 8 ? <SearchBox label="Search a project" value={search} onChange={setSearch} testID="boqs-search" /> : null}
      {data && !data.length ? <EmptyState title="No Projects Yet" body="Make a project first, then add its BOQ." /> : null}
      {data?.length ? (
        <DataTable testID="boqs-projects" empty="No project with this name." rows={shown} keyOf={(p) => p.id} rowTestID={(p) => `boqs-project-${p.code}`} onRowPress={(p) => setProjectId(p.id)} columns={[
          { key: 'name', label: 'Project', width: 240, render: (p) => brandName(p.name), sort: (p) => p.name },
          { key: 'client', label: 'Client', width: 200, render: (p) => brandName(p.clientName), sort: (p) => p.clientName },
          { key: 'items', label: 'BOQ Items', width: 110, align: 'right', render: (p) => p.boqItemCount, sort: (p) => p.boqItemCount },
          { key: 'value', label: 'BOQ Value', width: 140, align: 'right', hidden: !shown.some((p) => p.boqValue !== undefined), render: (p) => (p.boqValue !== undefined ? rupees(p.boqValue) : ''), sort: (p) => p.boqValue ?? 0 },
        ]} />
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({ left: { justifyContent: 'flex-start' } });
