import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canSeeCosting, PERMS } from '../../../shared/permissions';
import { brandName, formatMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { Bar, Lines, Tabs } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { projectApi } from '../api/projectApi';
import { BoqListPanel } from '../components/BoqListPanel';
import type { BoqFrame } from '../components/BoqFrame';
import { ProjectCostingTab } from '../../costing/ProjectCostingTab';
import { STATUS_LABEL, type Project } from '../types';

const fact = (value: string, testID: string) => <Text style={styles.fact} testID={testID}>{value}</Text>;

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectDetail'>;

// The BOQ of one project: the sheet is the page. Its cost, for people who may see it, is the other half.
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

  const back = () => navigation.navigate('ProjectWorkspace', { id });
  if (error) return <AppScreen title="BOQ" onBack={back}><ErrorState message={error} onRetry={load} /></AppScreen>;
  if (!project) return <AppScreen title="BOQ" onBack={back}><Skeleton kind="record" /></AppScreen>;

  const costing = canSeeCosting(user);
  const part = costing ? <Tabs label="BOQ or project cost" value={tab} onChange={setTab} options={[{ value: 'overview', label: 'BOQ' }, { value: 'costing', label: 'Project Costing' }]} testID="project-tab" /> : null;
  if (tab === 'costing' && costing) {
    return (
      <AppScreen title="Project Costing" help="What this project was planned to cost and what it has cost so far." onBack={back} links={part} testID="project-detail-screen">
        <ProjectCostingTab projectId={id} onOpenStatement={() => navigation.navigate('ProjectCostLedger', { id })} />
      </AppScreen>
    );
  }
  const frame: BoqFrame = ({ title, help, links, right, footer, onBack, children }) => (
    <AppScreen key={title ?? 'BOQ'} title={title ?? 'BOQ'} help={help} links={links} right={right} footer={footer} onBack={onBack ?? back} testID="project-detail-screen">{children}</AppScreen>
  );
  const about = (
    <>
      <Lines items={[
        { label: 'Client', value: brandName(project.clientName) || '—' },
        { label: 'Project Manager', value: fact(project.projectManager?.name ?? 'Not set', 'fact-pm') },
        { label: 'Project', value: STATUS_LABEL[project.status] },
        ...(project.boqValue !== undefined ? [{ label: 'BOQ Value', value: fact(formatMoney(project.boqValue), 'fact-boq-value') }] : []),
        { label: 'Tender BOQ', value: fact(project.boqLocked ? 'Approved and locked' : 'Open', 'fact-boq-lock') },
      ]} />
      <Bar>
        {part}
        <Button title="Material Requests" variant="outline" onPress={() => navigation.navigate('Requisitions', { projectId: id })} testID="project-requisitions" />
        {manage ? <Button title="Edit Project" variant="outline" onPress={() => navigation.navigate('EditProject', { id })} testID="edit-project" /> : null}
      </Bar>
    </>
  );
  return <BoqListPanel project={project} navigation={navigation} onChanged={() => void load()} frame={frame} about={about} />;
}

const styles = StyleSheet.create({ fact: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text } });
