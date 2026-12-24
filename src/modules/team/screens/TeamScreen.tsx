import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { TextField } from '../../../shared/ui/TextField';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { teamApi } from '../api/teamApi';
import { ROLE_LABEL, type TeamMember } from '../types';
import { UserActions } from '../components/UserActions';

type Props = NativeStackScreenProps<RootStackParamList, 'Team'>;

const COLS: Column<TeamMember>[] = [
  { key: 'name', label: 'Name', width: 200, render: (m) => m.name, sort: (m) => m.name, search: (m) => m.name },
  { key: 'email', label: 'Email', width: 240, render: (m) => m.email, sort: (m) => m.email, search: (m) => m.email },
  { key: 'phone', label: 'Phone', width: 130, render: (m) => m.phone ?? '—' },
  { key: 'designation', label: 'Designation', width: 150, render: (m) => m.employee?.designation ?? '—', sort: (m) => m.employee?.designation ?? '', search: (m) => m.employee?.designation ?? '' },
  { key: 'role', label: 'Role', width: 150, render: (m) => <StatusChip label={ROLE_LABEL[m.role]} tone={m.role === 'owner' ? 'info' : 'neutral'} />, sort: (m) => m.role, search: (m) => ROLE_LABEL[m.role] },
  { key: 'active', label: 'Status', width: 130, render: (m) => (m.isActive ? 'Active' : <StatusChip label="Deactivated" tone="danger" testID={`inactive-${m.email}`} />), sort: (m) => (m.isActive ? 0 : 1) },
];

export function TeamScreen({ navigation }: Props) {
  // Q28: HR and directors see the team read-only.
  const manage = can(useAuth().user, PERMS.TEAM_MANAGE);
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setMembers(await teamApi.list());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the team');
    }
  }, []);

  // Edit, reset password and (owner only) delete, on every row.
  const columns = useMemo<Column<TeamMember>[]>(
    () => (manage ? [...COLS, { key: 'actions', label: 'Actions', width: 140, noExport: true, render: (m) => <UserActions target={m} onEdit={() => navigation.navigate('MemberDetail', { id: m.id })} onDeleted={load} /> }] : COLS),
    [manage, navigation, load],
  );

  // Reload whenever the screen is shown (e.g. after adding or editing someone).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <AppScreen
      title="Team"
      subtitle="People who can sign in to your company account"
      onBack={() => navigation.navigate('Dashboard')}
      right={manage ? <Button title="+ Create employee" onPress={() => navigation.navigate('AddMember')} testID="add-member" /> : undefined}
      testID="team-screen"
    >
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!members && !error ? <ActivityIndicator /> : null}
      {members && members.length <= 1 ? (
        <EmptyState title="Only you so far" body="Add your purchaser, engineers and supervisors so they can use the app." />
      ) : null}
      {members?.length ? <DataTable exportName="Employees" columns={columns} rows={members} keyOf={(m) => m.id} testID="team" serial search={q} rowTestID={(m) => `member-${m.email}`} onRowPress={manage ? (m) => navigation.navigate('MemberDetail', { id: m.id }) : undefined}
        toolbar={<View><TextField label="Search" value={q} onChangeText={setQ} placeholder="Name, email, designation, role" testID="team-search" /></View>} /> : null}
    </AppScreen>
  );
}

