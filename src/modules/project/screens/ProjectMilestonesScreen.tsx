import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { brandName, todayLocal } from '../../../shared/format';
import { colors } from '../../../shared/designSystem';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Progress, Two, useWide } from '../../../shared/ui/page';
import { RemindMe } from '../../reminder/RemindMe';
import { dayText } from '../../reminder/when';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { useData } from '../../inventory/ui';
import { projectApi } from '../api/projectApi';
import { MilestoneForm } from '../components/MilestoneForm';
import type { AssignableUser, Milestone, MilestoneList, Project } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectMilestones'>;
type Tone = 'neutral' | 'info' | 'success' | 'danger';
const statusOf = (m: Milestone): [label: string, tone: Tone] => {
  if (m.status === 'done') return ['Done', 'success'];
  if (m.status !== 'delayed') return m.status === 'in_progress' ? ['Going On', 'info'] : ['Not Started', 'neutral'];
  const days = Math.round((Date.parse(todayLocal()) - Date.parse(m.plannedDate)) / 86400000);
  return [days > 0 ? `${days} ${days === 1 ? 'Day' : 'Days'} Late` : 'Late', 'danger'];
};

// The main steps of the job with their planned and real dates. Project managers edit.
export function ProjectMilestonesScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const phone = !useWide(600);
  const fetchAll = useCallback(async (): Promise<{ project: Project; list: MilestoneList }> => {
    const [project, list] = await Promise.all([projectApi.get(id), projectApi.milestones(id)]);
    return { project, list };
  }, [id]);
  const { data, error, reload } = useData(fetchAll);
  const [list, setList] = useState<MilestoneList | null>(null);
  const [people, setPeople] = useState<AssignableUser[]>([]);
  const [editing, setEditing] = useState<Milestone | 'new' | null>(null);
  const canEdit = Boolean(data && (can(user, PERMS.PROJECT_MANAGE) || (user && data.project.projectManagerId === user.id)));

  useEffect(() => { if (data) setList(data.list); }, [data]);
  useEffect(() => {
    if (!canEdit || !data) return;
    // Owners: the project team (names come from the assignable-users list managers can read).
    void projectApi.assignableUsers().then((all) => setPeople(all.filter((u) => data.project.memberIds.includes(u.id)))).catch(() => setPeople([]));
  }, [canEdit, data]);

  const back = () => navigation.navigate('ProjectWorkspace', { id });
  if (error) return <AppScreen title="Plan" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data || !list) return <AppScreen title="Plan" onBack={back}><ActivityIndicator /></AppScreen>;

  const saved = (next: MilestoneList) => { setList(next); setEditing(null); };
  const { progress } = list;
  const name = brandName(data.project.name);
  const chip = (m: Milestone) => { const [label, tone] = statusOf(m); return <StatusChip label={label} tone={tone} testID={`ms-status-${m.id}`} />; };
  const columns: Column<Milestone>[] = [
    { key: 'name', label: 'Step', width: 280, render: (m) => <Two title={m.name} sub={[m.ownerName, m.remarks].filter(Boolean).join(', ')} />, csv: (m) => m.name },
    { key: 'plan', label: 'Plan', width: 150, render: (m) => dayText(m.plannedDate), csv: (m) => m.plannedDate },
    { key: 'done', label: 'Done', width: 150, render: (m) => (m.actualDate ? dayText(m.actualDate) : 'Not yet'), csv: (m) => m.actualDate ?? '' },
    { key: 'progress', label: 'Progress', width: 200, noExport: true, render: (m) => (m.startedAt && !m.actualDate ? 'Started' : <Progress value={m.actualDate ? 100 : 0} />) },
    { key: 'status', label: '', width: 140, align: 'right', render: chip, csv: (m) => statusOf(m)[0] },
  ];
  const add = canEdit ? <Button title="Add Step" icon="plus" onPress={() => setEditing('new')} style={phone ? { flex: 1 } : undefined} testID="ms-add" /> : null;

  return (
    <AppScreen title={phone ? 'Plan' : `Plan For ${name}`} onBack={back} testID="milestones-screen"
      right={<><RemindMe about={`the plan of ${name}`} projectId={id} />{phone ? null : add}</>} footer={phone && add ? add : undefined}>
      {progress.total ? (
        <Text style={styles.text} testID="ms-progress">{progress.done} of {progress.total} done{progress.delayed ? `, ${progress.delayed} late` : ''}</Text>
      ) : null}
      {editing ? (
        <MilestoneForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? undefined : editing}
          people={people}
          onCancel={() => setEditing(null)}
          onSave={async (input) => saved(editing === 'new' ? await projectApi.addMilestone(id, input) : await projectApi.updateMilestone(id, editing.id, input))}
          onRemove={editing === 'new' ? undefined : async () => saved(await projectApi.removeMilestone(id, editing.id))}
        />
      ) : null}
      {list.milestones.length === 0 ? (
        <EmptyState title="No steps yet" body={canEdit ? 'Add the main dates of the job: material, fixing, testing, handover.' : 'The project manager has not made the plan yet.'} />
      ) : (
        <DataTable columns={columns} rows={list.milestones} keyOf={(m) => m.id} testID="plan" rowTestID={(m) => `ms-row-${m.id}`} onRowPress={canEdit ? setEditing : undefined} exportName={`Plan ${name}`}
          phoneRow={(m) => ({ title: m.name, sub: m.actualDate ? `Done ${dayText(m.actualDate)}` : `Plan ${dayText(m.plannedDate)}`, right: chip(m) })} />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({ text: { fontSize: 15, color: colors.text } });
