import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canSeeCosting, PERMS } from '../../../shared/permissions';
import { formatMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import { ProjectSitesPanel } from '../components/ProjectSitesPanel';
import { ProjectQuickLinks } from '../components/ProjectQuickLinks';
import { FinanceSummary } from '../components/FinanceSummary';
import { ProjectBoqPanel } from '../components/ProjectBoqPanel';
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
  const [siteCount, setSiteCount] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError('');
    projectApi.sites(id).then((list) => setSiteCount(list.length)).catch(() => setSiteCount(null));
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
      title={project.name}
      subtitle={`${project.code} · ${project.clientName}`}
      onBack={back}
      crumbs={[{ label: 'Projects', onPress: back }, { label: project.name }]}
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
        <Fact label="Site" value={project.siteAddress || '—'} />
        <Fact label="Client PO" value={project.clientPoNumber || '—'} />
        <Fact label="Site location" value={project.location ? `${project.location.lat.toFixed(5)}, ${project.location.lng.toFixed(5)} (${project.geofenceRadiusM} m)` : 'Not set'} testID="fact-location" />
        <Fact label="Project manager" value={project.projectManager?.name ?? 'Not set'} testID="fact-pm" />
        <Fact label="Sites" value={siteCount == null ? '—' : `${siteCount} site${siteCount === 1 ? '' : 's'} · open`} onPress={() => navigation.navigate('ProjectSites', { id })} testID="fact-sites" />
        <Fact label="Team" value={`${project.memberIds.length} member${project.memberIds.length === 1 ? '' : 's'}`} />
        <Fact label="Schedule" value={project.milestones?.total ? `${project.milestones.progressPct}% (${project.milestones.done} of ${project.milestones.total} milestones)${project.milestones.delayed ? `, ${project.milestones.delayed} delayed` : ''}` : 'No milestones'} testID="fact-schedule" />
        {project.boqValue !== undefined ? <Fact label="BOQ value" value={formatMoney(project.boqValue)} testID="fact-boq-value" /> : null}
        <Fact label="BOQ format" value={`${BOQ_FORMAT_LABEL[format]}${project.boqLocked ? ' · locked' : ''}`} testID="fact-boq-format" />
        {format === 'supply_installation' && project.boqSupplyValue !== undefined ? (
          <Fact label="Supply / Installation" value={`${formatMoney(project.boqSupplyValue ?? 0)} / ${formatMoney(project.boqInstallationValue ?? 0)}`} testID="fact-boq-split" />
        ) : null}
      </View>
      <ProjectSitesPanel projectId={id} canCreate={manage && project.status !== 'closed'} onCreate={() => navigation.navigate('ProjectSites', { id })} onOpen={(siteId) => navigation.navigate('SiteDetail', { projectId: id, siteId })} />
      <FinanceSummary navigation={navigation} user={user} projectId={id} />
      <ProjectQuickLinks navigation={navigation} user={user} projectId={id} canRequest={can(user, PERMS.REQUISITION_CREATE) && project.status !== 'closed' && project.boqItemCount > 0} />

      <ProjectBoqPanel project={project} navigation={navigation} onChanged={() => void load()} />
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
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  fact: { flexGrow: 1, flexBasis: 180, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: 2 },
  factLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  factValue: { fontSize: 15, color: colors.text, fontWeight: '600' },
});
