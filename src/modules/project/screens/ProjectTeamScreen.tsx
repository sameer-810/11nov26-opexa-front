import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { ROLE_LABEL } from '../../team/types';
import { UserActions } from '../../team/components/UserActions';
import type { Role } from '../../auth/types';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { projectApi } from '../api/projectApi';
import type { AssignableUser } from '../types';
import { PeopleTree } from '../components/PeopleTree';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectTeam'>;

export function ProjectTeamScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const [users, setUsers] = useState<AssignableUser[] | null>(null);
  const [owners, setOwners] = useState<AssignableUser[]>([]);
  const [tree, setTree] = useState(true);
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

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await projectApi.setMembers(id, selected);
      navigation.navigate('ProjectDetail', { id });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
      setBusy(false);
    }
  };

  return (
    <AppScreen title={projectName ? `People On ${projectName}` : 'People'} onBack={() => navigation.navigate('ProjectDetail', { id })} testID="project-team-screen"
      right={<Button title={tree ? 'Add Or Remove People' : 'See As Tree'} variant={tree ? 'primary' : 'outline'} onPress={() => setTree((t) => !t)} testID="team-view" />}>
      {error ? <ErrorBanner message={error} /> : null}
      {!users ? <ActivityIndicator /> : null}
      {users && users.length === 0 ? <Text style={styles.muted}>Add team members first (Dashboard → Team).</Text> : null}
      {tree && users ? <PeopleTree people={[...owners, ...users.filter((u) => selected.includes(u.id))]} onOpen={can(user, PERMS.TEAM_MANAGE) ? (uid) => navigation.navigate('MemberDetail', { id: uid }) : undefined} /> : null}
      {tree ? null : <>
      <Text style={styles.muted}>Assigned people see this project and its BOQ. The owner and project managers see all projects.</Text>
      <View style={styles.list}>
        {users?.map((u) => {
          const on = selected.includes(u.id);
          return (
            <View key={u.id} style={[styles.row, on && styles.on]}>
              <Pressable onPress={() => toggle(u.id)} style={styles.pick} accessibilityRole="checkbox" accessibilityState={{ checked: on }} testID={`assign-${u.email}`}>
                <View style={[styles.box, on && styles.boxOn]}>{on ? <Text style={styles.tick}>✓</Text> : null}</View>
                <View style={styles.flex}>
                  <Text style={styles.name}>{u.name}</Text>
                  <Text style={styles.muted}>{ROLE_LABEL[u.role as Role] ?? u.role} · {u.email}</Text>
                </View>
              </Pressable>
              {/* Same account as on the Team page; a deleted person leaves this list and the project. */}
              <UserActions target={u} onEdit={() => navigation.navigate('MemberDetail', { id: u.id })} onDeleted={load} />
            </View>
          );
        })}
      </View>
      <Button title={`Save team (${selected.length})`} onPress={save} loading={busy} testID="save-project-team" style={styles.self} />
      </>}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  on: { borderColor: colors.primary, backgroundColor: '#F8FAFC' },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { color: '#fff', fontWeight: '800', fontSize: 14 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
  flex: { flexShrink: 1 },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted },
  self: { alignSelf: 'flex-start' },
});
