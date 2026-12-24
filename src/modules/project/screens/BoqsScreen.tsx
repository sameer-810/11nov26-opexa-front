import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { useAuth } from '../../../shared/store/useAuthStore';
import { canEditBoq } from '../../../shared/permissions';
import { Button } from '../../../shared/ui/Button';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { SelectField } from '../../../shared/ui/SelectField';
import { useData, errText } from '../../inventory/ui';
import { projectApi } from '../api/projectApi';
import { CreateNew } from '../components/CreateNew';
import { BoqListPanel } from '../components/BoqListPanel';
import type { Project } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Boqs'>;

// BOQ: choose one project from a searchable list, then work on its BOQ (same panel as on the project page).
export function BoqsScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const { data, error, reload } = useData(useCallback(() => projectApi.list(), []));
  const [projectId, setProjectId] = useState(route.params?.projectId ?? '');
  const [project, setProject] = useState<Project | null>(null);
  const [problem, setProblem] = useState('');
  // "+ Create BOQ": once the project is chosen, its BOQ list opens with the create form (name and pricing format).
  const [creatingFor, setCreatingFor] = useState('');

  const refresh = useCallback(async (id: string) => {
    setProblem('');
    try { setProject(await projectApi.get(id)); } catch (e) { setProject(null); setProblem(errText(e)); }
  }, []);
  useEffect(() => { if (route.params?.projectId) setProjectId(route.params.projectId); }, [route.params?.projectId]);
  useEffect(() => { setProject(null); if (projectId) void refresh(projectId); }, [projectId, refresh]);

  const options = (data ?? []).map((p) => ({
    value: p.id,
    label: `${p.code} · ${p.name}`,
    hint: `${p.clientName} · ${p.boqItemCount} item${p.boqItemCount === 1 ? '' : 's'}${p.boqValue !== undefined ? ` · ${formatMoney(p.boqValue)}` : ''}`,
  }));

  return (
    <AppScreen title="BOQ" subtitle="Choose a project to see its BOQ, or create a new BOQ." onBack={() => navigation.navigate('Dashboard')} testID="boqs-screen">
      {canEditBoq(user) ? <CreateNew title="+ Create BOQ" testID="create-boq" onGo={({ project: p }) => { setCreatingFor(p.id); setProjectId(p.id); }} /> : null}
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {data ? <SelectField label="Select Project" value={projectId} onChange={setProjectId} options={options} placeholder="Search by project code, name or client" testID="boqs-project" /> : null}
      {data && !data.length ? <EmptyState title="No projects yet" body="Create a project first, then add its BOQ." /> : null}
      {data?.length && !projectId ? <EmptyState title="Select a project" body="Its BOQ items, rates and totals will show here." /> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      {project ? (
        <>
          <View style={styles.head} testID="boqs-selected">
            <View style={styles.flex}>
              <Text style={styles.title}><Text style={styles.code}>{project.code}</Text>  {project.name}</Text>
              <Text style={styles.muted}>{project.clientName}{project.boqLocked ? ' · tender BOQ locked' : ''}</Text>
            </View>
            <Button title="Change project" variant="outline" onPress={() => setProjectId('')} testID="boqs-change" />
            <Button title="Open project" variant="ghost" onPress={() => navigation.navigate('ProjectDetail', { id: project.id })} testID="boqs-open-project" />
          </View>
          <BoqListPanel key={`${project.id}-${creatingFor === project.id ? 'new' : 'list'}`} project={project} startCreating={creatingFor === project.id} navigation={navigation} onChanged={() => void refresh(project.id)} />
        </>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, backgroundColor: colors.surface },
  flex: { flex: 1, minWidth: 220, gap: 2 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  code: { color: colors.primary, fontWeight: '800' },
  muted: { fontSize: 13, color: colors.textMuted },
});
