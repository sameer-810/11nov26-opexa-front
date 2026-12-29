import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Icon } from '../../../shared/ui/Icon';
import { SearchBox, Two, useWide } from '../../../shared/ui/page';
import { colors, radius } from '../../../shared/designSystem';
import { brandName } from '../../../shared/format';
import { ROLE_LABEL } from '../../team/types';
import { UserActions } from '../../team/components/UserActions';
import type { Role } from '../../auth/types';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { projectApi } from '../api/projectApi';
import type { AssignableUser } from '../types';
import { PeopleTree } from '../components/PeopleTree';
import { DataTable } from '../../../shared/ui/DataTable';

const roleOf = (u: AssignableUser) => ROLE_LABEL[u.role as Role] ?? u.role;

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectTeam'>;

export function ProjectTeamScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const [users, setUsers] = useState<AssignableUser[] | null>(null);
  const [owners, setOwners] = useState<AssignableUser[]>([]);
  const [view, setView] = useState<'tree' | 'list' | 'add'>('tree');
  const [q, setQ] = useState('');
  const canAdd = can(user, PERMS.PROJECT_MANAGE);
  const [selected, setSelected] = useState<string[]>([]);
  const [projectName, setProjectName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      Promise.all([projectApi.assignableUsers(), projectApi.get(id)])
        .then(([u, p]) => {
          setUsers(u.filter((x) => x.role !== 'owner'));
          setOwners(u.filter((x) => x.role === 'owner'));
          setSelected(p.memberIds);
          setProjectName(p.name);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load')),
    [id],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (uid: string) => setSelected((s) => (s.includes(uid) ? s.filter((x) => x !== uid) : [...s, uid]));

  const saveMembers = async () => {
    setBusy(true);
    setError('');
    try {
      await projectApi.setMembers(id, selected);
      setView('tree');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const phone = !useWide(600);
  const manageUsers = can(user, PERMS.TEAM_MANAGE);
  const openPerson = (uid: string) => navigation.navigate('MemberDetail', { id: uid });
  const onProject = [...owners, ...(users ?? []).filter((u) => selected.includes(u.id))];
  const wide = phone ? styles.fill : undefined;
  const add = canAdd ? <Button title="Add Person" icon="plus" onPress={() => setView('add')} style={wide} testID="team-add" /> : null;
  const seeAs = <Button title={view === 'tree' ? 'See As List' : 'See As Tree'} variant="outline" onPress={() => setView(view === 'tree' ? 'list' : 'tree')} testID="team-view" />;
  const save = <Button title={`Save People (${selected.length})`} onPress={saveMembers} loading={busy} style={wide} testID="save-project-team" />;
  const cancel = <Button title="Cancel" variant="outline" onPress={() => { setView('tree'); void load(); }} style={wide} testID="team-cancel" />;
  const adding = view === 'add';
  return (
    <AppScreen title={phone || !projectName ? 'People' : `People On ${brandName(projectName)}`} onBack={() => navigation.navigate('ProjectWorkspace', { id })} testID="project-team-screen"
      right={phone ? (adding ? undefined : seeAs) : adding ? <>{cancel}{save}</> : <>{seeAs}{add}</>}
      footer={phone && (adding || add) ? (adding ? <>{cancel}{save}</> : add) : undefined}>
      {error ? <ErrorBanner message={error} /> : null}
      {!users && !error ? <ActivityIndicator /> : null}
      {users && view === 'tree' ? <PeopleTree people={onProject} onOpen={manageUsers ? openPerson : undefined} onAdd={canAdd ? () => setView('add') : undefined} /> : null}
      {users && view === 'list' ? (
        <DataTable testID="people-list" rows={onProject} keyOf={(u) => u.id} rowTestID={(u) => `person-${u.email}`} onRowPress={manageUsers ? (u) => openPerson(u.id) : undefined} columns={[
          { key: 'name', label: 'Name', width: 200, render: (u) => u.name, sort: (u) => u.name },
          { key: 'work', label: 'Work', width: 180, render: roleOf, sort: roleOf },
          { key: 'email', label: 'Email', width: 240, render: (u) => u.email },
          { key: 'act', label: '', width: 190, align: 'right', noExport: true, render: (u) => <UserActions target={u} onEdit={() => openPerson(u.id)} onDeleted={load} /> },
        ]} />
      ) : null}
      {users && adding ? (
        <>
          <Text style={styles.text}>Tick the people who work on this project, then save. The owner sees every project.</Text>
          {users.length > 8 ? <SearchBox label="Search people" value={q} onChange={setQ} testID="team-search" /> : null}
          {users.length ? (
            <View style={styles.card}>
              {users.filter((u) => `${u.name} ${u.email} ${roleOf(u)}`.toLowerCase().includes(q.trim().toLowerCase())).map((u, i) => {
                const on = selected.includes(u.id);
                return (
                  <View key={u.id} style={[styles.row, i > 0 && styles.line, on && styles.on]}>
                    <Pressable onPress={() => toggle(u.id)} style={styles.pick} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} testID={`assign-${u.email}`}>
                      <View style={[styles.box, on && styles.boxOn]}>{on ? <Icon name="check" size={16} color="#FFFFFF" /> : null}</View>
                      <Two title={u.name} sub={`${roleOf(u)}, ${u.email}`} />
                    </Pressable>
                    {/* Same account as on the People page; a deleted person leaves this list and the project. */}
                    <UserActions target={u} onEdit={() => openPerson(u.id)} onDeleted={load} />
                  </View>
                );
              })}
            </View>
          ) : <Text style={styles.text}>Nobody to choose yet. Add people to the app first, on the People page.</Text>}
        </>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8 },
  line: { borderTopWidth: 1, borderColor: colors.border },
  on: { backgroundColor: colors.primarySoft },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minHeight: 48 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
