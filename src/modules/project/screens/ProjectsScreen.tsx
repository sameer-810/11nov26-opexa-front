import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError, cached } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { brandName, formatShortMoney } from '../../../shared/format';
import { useUiMode } from '../../../shared/uiMode';
import { AllProjects } from '../../dashboard/screens/DashboardScreen';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable } from '../../../shared/ui/DataTable';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { useWide } from '../../../shared/ui/page';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { projectApi } from '../api/projectApi';
import { STATUS_LABEL, type Project } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Projects'>;

const tone = (p: Project) => (p.status === 'active' ? 'success' : p.status === 'closing' ? 'warning' : 'neutral');
// All Projects is the dashboard; people at site, who see one task at a time, get the plain list of their projects.
export function ProjectsScreen(props: Props) {
  return useUiMode(useAuth().user) === 'simple' ? <MyProjects {...props} /> : <AllProjects navigation={props.navigation} />;
}

function MyProjects({ navigation }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      await cached(() => projectApi.list(), setProjects);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load projects');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const money = (p: Project) => (p.boqValue === undefined ? '' : formatShortMoney(p.boqValue));
  const buttons = manage ? (
    <>
      <Button title="Clients" variant="outline" onPress={() => navigation.navigate('Clients')} style={phone ? styles.fill : undefined} testID="clients" />
      <Button title="New Project" icon="plus" onPress={() => navigation.navigate('NewProject')} style={phone ? styles.fill : undefined} testID="new-project" />
    </>
  ) : undefined;

  return (
    <AppScreen title="My Projects" help="Press a project to open it." onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : buttons} footer={phone ? buttons : undefined} testID="projects-screen">
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!projects && !error ? <Skeleton /> : null}
      {projects?.length === 0 ? <EmptyState title="No Projects Yet" body={manage ? 'Make the first project, then add its BOQ.' : 'You are not added to a project yet.'} /> : null}
      {projects?.length ? (
        <DataTable testID="projects-table" rows={projects} keyOf={(p) => p.id} rowTestID={(p) => `project-${p.code}`} onRowPress={(p) => navigation.navigate('ProjectWorkspace', { id: p.id })} columns={[
          { key: 'name', label: 'Project', width: 220, render: (p) => brandName(p.name), sort: (p) => p.name },
          { key: 'client', label: 'Client', width: 180, render: (p) => brandName(p.clientName), sort: (p) => p.clientName },
          { key: 'site', label: 'Site', width: 220, render: (p) => p.siteAddress },
          { key: 'items', label: 'BOQ Items', width: 100, align: 'right', render: (p) => p.boqItemCount, sort: (p) => p.boqItemCount },
          { key: 'value', label: 'BOQ Value', width: 130, align: 'right', hidden: !projects.some((p) => p.boqValue !== undefined), render: money, sort: (p) => p.boqValue ?? 0 },
          { key: 'status', label: 'Status', width: 130, render: (p) => <StatusChip label={STATUS_LABEL[p.status]} tone={tone(p)} />, csv: (p) => STATUS_LABEL[p.status] },
        ]} />
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
