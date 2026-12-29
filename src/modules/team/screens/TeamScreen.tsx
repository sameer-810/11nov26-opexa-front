import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, List, SearchBox, Two, useWide } from '../../../shared/ui/page';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { brandName, todayLocal } from '../../../shared/format';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { attendanceApi } from '../../attendance/api/attendanceApi';
import type { AttendanceRecord } from '../../attendance/types';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { teamApi } from '../api/teamApi';
import { seesAll } from '../access';
import { ROLE_LABEL, type TeamMember } from '../types';
import { UserActions } from '../components/UserActions';

type Props = NativeStackScreenProps<RootStackParamList, 'Team'>;
type Where = { label: string; tone: 'success' | 'warning' | 'neutral' };

const work = (m: TeamMember) => m.employee?.designation || ROLE_LABEL[m.role];
const place = (r: AttendanceRecord): Where => (r.status !== 'open' ? { label: 'Left', tone: 'neutral' } : { label: r.place === 'office' ? 'In Office' : 'At Site', tone: 'success' });

export function TeamScreen({ navigation }: Props) {
  const { user } = useAuth();
  // Q28: HR and directors see the team read-only.
  const manage = can(user, PERMS.TEAM_MANAGE);
  const watches = can(user, PERMS.ATTENDANCE_VIEW);
  const phone = !useWide(700);
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [today, setToday] = useState<Map<string, Where> | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setMembers(await teamApi.list());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the team');
      return;
    }
    projectApi.list().then(setProjects).catch(() => undefined);
    if (!watches) return;
    const date = todayLocal();
    Promise.all([attendanceApi.teamDay(date), attendanceApi.leave({ month: date.slice(0, 7) })]).then(([day, leave]) => {
      const m = new Map<string, Where>();
      leave.filter((l) => !l.cancelled && l.from <= date && l.to >= date).forEach((l) => m.set(l.user.id, { label: 'Leave', tone: 'warning' }));
      day.records.forEach((r) => { if (m.get(r.user.id)?.tone !== 'success') m.set(r.user.id, place(r)); });
      setToday(m);
    }).catch(() => undefined);
  }, [watches]);

  // Reload whenever the screen is shown (e.g. after adding or editing someone).
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const edit = useCallback((m: TeamMember) => navigation.navigate('MemberDetail', { id: m.id }), [navigation]);
  const columns = useMemo<Column<TeamMember>[]>(() => {
    const names = (m: TeamMember) => (seesAll(m) ? 'All' : projects.filter((p) => p.memberIds?.includes(m.id)).map((p) => brandName(p.name)).join(', ') || 'None');
    const now = (m: TeamMember): Where => today?.get(m.id) ?? { label: 'Not In', tone: 'neutral' };
    return [
      { key: 'name', label: 'Name', width: 210, render: (m) => <Two title={m.name} />, csv: (m) => m.name, sort: (m) => m.name, search: (m) => `${m.name} ${m.email} ${m.phone ?? ''}` },
      { key: 'work', label: 'Work', width: 190, render: work, sort: work, search: (m) => `${work(m)} ${ROLE_LABEL[m.role]}` },
      { key: 'projects', label: 'Projects', width: 250, render: names, sort: names, search: names },
      { key: 'access', label: 'Access', width: 90, render: (m) => (seesAll(m) ? 'Full' : 'Own'), sort: (m) => (seesAll(m) ? 0 : 1) },
      { key: 'today', label: 'Today', width: 130, hidden: !today && !members?.some((m) => !m.isActive), render: (m) => (m.isActive ? today ? <StatusChip {...now(m)} /> : '' : <StatusChip label="Login Stopped" tone="danger" testID={`inactive-${m.email}`} />), csv: (m) => (m.isActive ? today ? now(m).label : '' : 'Login stopped'), sort: (m) => (m.isActive ? now(m).label : 'z') },
      { key: 'actions', label: 'Edit, Password, Delete', width: 190, align: 'right', hidden: !manage, noExport: true, render: (m) => <UserActions target={m} onEdit={() => edit(m)} onDeleted={load} /> },
    ];
  }, [projects, today, members, manage, edit, load]);

  const add = manage ? <Button title="Add Person" icon="plus" onPress={() => navigation.navigate('AddMember')} style={phone ? styles.grow : undefined} testID="add-member" /> : undefined;
  const find = q.trim().toLowerCase();
  const found = (members ?? []).filter((m) => !find || `${m.name} ${m.email} ${work(m)}`.toLowerCase().includes(find));
  const search = (members?.length ?? 0) > 8 ? <Bar><SearchBox label="Search A Name Or Work" value={q} onChange={setQ} testID="team-search" /></Bar> : null;
  return (
    <AppScreen title="People" help={phone && manage ? 'Pencil edits, key resets, bin deletes' : undefined} onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : add} footer={phone ? add : undefined} testID="team-screen">
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!members && !error ? <Skeleton /> : null}
      {members && members.length <= 1 ? <EmptyState title="Only you so far" body="Add your purchaser, engineers and supervisors so they can use the app." /> : null}
      {search}
      {phone ? (
        <View style={styles.cards} testID="team">
          {found.map((m) => (
            <List key={m.id} items={[{ key: m.id, title: m.name, sub: `${work(m)}, ${m.isActive ? seesAll(m) ? 'Full Access' : 'Own Only' : 'Login Stopped'}`, testID: `member-${m.email}`, right: <UserActions target={m} onEdit={() => edit(m)} onDeleted={load} /> }]} />
          ))}
        </View>
      ) : members?.length ? (
        <DataTable exportName="People" columns={columns} rows={members} keyOf={(m) => m.id} testID="team" search={q} rowTestID={(m) => `member-${m.email}`} onRowPress={manage ? edit : undefined} />
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({ grow: { flex: 1 }, cards: { gap: 10 } });
