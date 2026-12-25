import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError, cached } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { brandName, formatMoney } from '../../../shared/format';
import { useUiMode } from '../../../shared/uiMode';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { TextField } from '../../../shared/ui/TextField';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import { STATUS_LABEL, type Project } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Projects'>;

const tone = (p: Project) => (p.status === 'active' ? 'success' : p.status === 'closing' ? 'warning' : 'neutral');
const COLS: Column<Project>[] = [
  { key: 'code', label: 'Code', width: 90, render: (p) => p.code, sort: (p) => p.code, search: (p) => p.code },
  { key: 'name', label: 'Project', width: 240, render: (p) => brandName(p.name), sort: (p) => p.name, search: (p) => p.name },
  { key: 'client', label: 'Client', width: 180, render: (p) => brandName(p.clientName), sort: (p) => p.clientName, search: (p) => `${p.clientName} ${p.siteAddress ?? ''}` },
  { key: 'site', label: 'Site', width: 220, render: (p) => p.siteAddress ?? '—' },
  { key: 'boq', label: 'BOQ items', width: 90, align: 'right', render: (p) => String(p.boqItemCount), sort: (p) => p.boqItemCount },
  { key: 'value', label: 'BOQ value', width: 130, align: 'right', render: (p) => (p.boqValue !== undefined ? formatMoney(p.boqValue) : '—'), sort: (p) => p.boqValue ?? 0, total: (rows) => formatMoney(rows.reduce((s, p) => s + (p.boqValue ?? 0), 0)) },
  { key: 'team', label: 'Team', width: 70, align: 'right', render: (p) => String(p.memberIds.length), sort: (p) => p.memberIds.length },
  { key: 'status', label: 'Status', width: 110, render: (p) => <StatusChip label={STATUS_LABEL[p.status]} tone={tone(p)} />, sort: (p) => p.status },
];

export function ProjectsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const simple = useUiMode(user) === 'simple';
  const [q, setQ] = useState('');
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

  return (
    <AppScreen
      title="Projects"
      subtitle={manage ? 'All company projects' : 'Projects you are assigned to'}
      onBack={() => navigation.navigate('Dashboard')}
      right={manage ? <View style={styles.actions}><Button title="Clients" variant="outline" onPress={() => navigation.navigate('Clients')} testID="clients" /><Button title="+ Create project" onPress={() => navigation.navigate('NewProject')} testID="new-project" /></View> : null}
      testID="projects-screen"
    >
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!projects && !error ? <ActivityIndicator /> : null}
      {projects && projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          body={manage ? 'Create a project and load its client work order (BOQ).' : 'You have not been assigned to a project yet.'}
        />
      ) : null}
      {!simple && projects?.length ? <DataTable exportName="Projects" columns={COLS} rows={projects} keyOf={(p) => p.id} testID="projects" serial search={q} rowTestID={(p) => `project-${p.code}`} onRowPress={(p) => navigation.navigate('ProjectWorkspace', { id: p.id })}
        toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="Code, name, client" testID="projects-search" />} /> : null}
      <View style={styles.list}>
        {simple ? projects?.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => navigation.navigate('ProjectWorkspace', { id: p.id })}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            accessibilityRole="button"
            testID={`project-${p.code}`}
          >
            <View style={styles.top}>
              <Text style={styles.code}>{p.code}</Text>
              <StatusChip label={STATUS_LABEL[p.status]} tone={tone(p)} />
            </View>
            <Text style={styles.name}>{brandName(p.name)}</Text>
            <Text style={styles.muted}>{brandName(p.clientName)}{p.siteAddress ? ` · ${p.siteAddress}` : ''}</Text>
            <Text style={styles.meta}>
              {p.boqItemCount} BOQ item{p.boqItemCount === 1 ? '' : 's'}{p.boqValue !== undefined ? ` · ${formatMoney(p.boqValue)}` : ''} · {p.memberIds.length} in team
            </Text>
          </Pressable>
        )) : null}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  card: { flexGrow: 1, flexBasis: 320, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 4, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.surfaceAlt },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 13, fontWeight: '700', color: colors.primary },
  name: { fontSize: 17, fontWeight: '700', color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted },
  meta: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
});
