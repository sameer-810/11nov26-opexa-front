import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canSeeCosting, PERMS } from '../../../shared/permissions';
import { brandName, formatMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import { BoqListPanel } from '../components/BoqListPanel';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ProjectCostingTab } from '../../costing/ProjectCostingTab';
import { BOQ_FORMAT_LABEL, STATUS_LABEL, type Project } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectDetail'>;

export function ProjectDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const [tab, setTab] = useState(route.params.tab === 'costing' ? 'costing' : 'overview');
  useEffect(() => { if (route.params.tab) setTab(route.params.tab); }, [route.params.tab]);
  const { user } = useAuth();
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setProject(await projectApi.get(id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the project');
    }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const back = () => navigation.navigate('Projects');
  if (error) return <AppScreen title="Project" onBack={back}><ErrorState message={error} onRetry={load} /></AppScreen>;
  if (!project) return <AppScreen title="Project" onBack={back}><ActivityIndicator /></AppScreen>;

  const format = project.boqFormat ?? 'sitc';

  return (
    <AppScreen
      title={brandName(project.name)}
      subtitle={`${project.code} · ${brandName(project.clientName)}`}
      onBack={back}
      crumbs={[{ label: 'Projects', onPress: back }, { label: brandName(project.name) }]}
      right={
        <View style={styles.row}>
          <StatusChip label={STATUS_LABEL[project.status]} tone={project.status === 'active' ? 'success' : 'warning'} />
          {manage ? <Button title="Edit" variant="outline" onPress={() => navigation.navigate('EditProject', { id })} testID="edit-project" /> : null}
        </View>
      }
      testID="project-detail-screen"
    >
      {canSeeCosting(user) ? <ChoiceChips label="Project" value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Overview & BOQ' }, { value: 'costing', label: 'Project Costing' }]} testID="project-tab" /> : null}
      {tab === 'costing' && canSeeCosting(user) ? <ProjectCostingTab projectId={id} onOpenStatement={() => navigation.navigate('ProjectCostLedger', { id })} /> : (<>
      <View style={styles.facts}>
        <Fact label="Client" value={brandName(project.clientName) || '—'} />
        <Fact label="Project manager" value={project.projectManager?.name ?? 'Not set'} testID="fact-pm" />
        <Fact label="Team" value={`${project.memberIds.length} member${project.memberIds.length === 1 ? '' : 's'}`} />
        {project.boqValue !== undefined ? <Fact label="BOQ value" value={formatMoney(project.boqValue)} testID="fact-boq-value" /> : null}
        <Fact label="BOQ format" value={`${BOQ_FORMAT_LABEL[format]}${project.boqLocked ? ' · locked' : ''}`} testID="fact-boq-format" />
      </View>
      <Button title="MR" variant="outline" onPress={() => navigation.navigate('Requisitions', { projectId: id })} testID="project-requisitions" />

      <BoqListPanel project={project} navigation={navigation} onChanged={() => void load()} />
      </>)}
    </AppScreen>
  );
}

function Fact({ label, value, testID, onPress }: { label: string; value: string; testID?: string; onPress?: () => void }) {
  const body = (
    <>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.factValue, onPress && { color: colors.primary }]} testID={testID}>{value}</Text>
    </>
  );
  return onPress ? <Pressable style={styles.fact} onPress={onPress} accessibilityRole="link">{body}</Pressable> : <View style={styles.fact}>{body}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fact: { flexGrow: 1, flexBasis: 140, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  factLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  factValue: { fontSize: 15, color: colors.text, fontWeight: '600' },
});
