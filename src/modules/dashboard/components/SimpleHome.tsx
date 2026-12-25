import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { cached } from '../../../shared/api/apiClient';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, maxContentWidth, spacing } from '../../../shared/designSystem';
import { can, canSeeApprovals, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { setUiMode } from '../../../shared/uiMode';
import { BigButton, ChoiceCard } from '../../../shared/ui/simple';
import type { IconName } from '../../../shared/ui/Icon';
import { attendanceApi } from '../../attendance/api/attendanceApi';
import type { Today } from '../../attendance/types';
import { IssuesAwaitingMe } from '../../inventory/components/IssuesAwaitingMe';
import { notificationApi } from '../../notification/api/notificationApi';
import { receivingApi, type LotToReceive } from '../../receiving/api/receivingApi';
import { canRecordAtSite } from '../../receiving/canRecord';
import { projectApi } from '../../project/api/projectApi';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Dashboard'>;
type Action = { show: boolean; title: string; detail: string; icon: IconName; onPress: () => void; testID: string };

// Simple Mode home: one large card per task the person may do, nothing else.
export function SimpleHome({ navigation }: { navigation: Nav }) {
  const { user, signOut } = useAuth();
  const [unread, setUnread] = useState(0);
  const [att, setAtt] = useState<Today | null>(null);
  const [toReceive, setToReceive] = useState<LotToReceive[] | null>(null);
  const [siteProjects, setSiteProjects] = useState<string[]>([]); // open projects where this person records site material
  const attendance = can(user, PERMS.ATTENDANCE_SELF);
  const receiving = can(user, PERMS.RECEIVING_RECORD);

  useFocusEffect(
    useCallback(() => {
      cached(() => notificationApi.list(), (r) => setUnread(r.unread)).catch(() => undefined);
      if (attendance) attendanceApi.today().then(setAtt).catch(() => undefined);
      if (receiving) receivingApi.toReceive().then(setToReceive).catch(() => undefined);
      if (receiving) projectApi.list().then((ps) => setSiteProjects(ps.filter((p) => p.status !== 'closed' && canRecordAtSite(user, p.memberIds)).map((p) => p.id))).catch(() => undefined);
    }, [attendance, receiving, user]),
  );

  const go = (name: keyof RootStackParamList) => () => (navigation.navigate as (n: string) => void)(name);
  const deliveries = () => {
    const projects = [...new Set((toReceive ?? []).map((l) => l.projectId))];
    if (projects.length === 1) navigation.navigate('ProjectLots', { id: projects[0] });
    else if (projects.length) navigation.navigate('Projects');
    else navigation.navigate('Requisitions'); // nothing on the way: arrivals are recorded on the request
  };
  const sendBack = () => (siteProjects.length === 1 ? navigation.navigate('NewReturn', { id: siteProjects[0] }) : navigation.navigate('Projects'));

  const actions: Action[] = [
    { show: can(user, PERMS.REQUISITION_CREATE), title: 'Request materials', detail: 'Ask for material for your site', icon: 'clipboard', onPress: go('RequestMaterials'), testID: 'simple-home-request' },
    { show: can(user, PERMS.REQUISITION_CREATE), title: 'My requests', detail: 'See what you asked for and what happened', icon: 'layers', onPress: go('Requisitions'), testID: 'simple-home-requests' },
    {
      show: receiving,
      title: 'Receive a delivery',
      detail: toReceive?.length ? `${toReceive.length} on the way to your site` : 'Record material that arrived at site',
      icon: 'truck', onPress: deliveries, testID: 'simple-home-receive',
    },
    { show: receiving && siteProjects.length > 0, title: 'Send material back', detail: 'Return extra or wrong material', icon: 'undo', onPress: sendBack, testID: 'simple-home-return' },
    {
      show: attendance,
      title: att?.open ? 'Check out' : 'Check in',
      detail: att?.open ? `You checked in at ${att.open.checkIn.time}` : 'You have not checked in today',
      icon: 'clock', onPress: go('Attendance'), testID: 'simple-home-attendance',
    },
    { show: true, title: 'My expenses', detail: 'Claim money you spent for work', icon: 'wallet', onPress: go('MyExpenses'), testID: 'simple-home-expenses' },
    { show: attendance || can(user, PERMS.SERVICE_MANAGE), title: 'My service jobs', detail: 'Complaints given to you', icon: 'tool', onPress: go('Service'), testID: 'simple-home-service' },
    { show: canSeeApprovals(user), title: 'Approvals', detail: 'Requests waiting for you', icon: 'check', onPress: go('Approvals'), testID: 'simple-home-approvals' },
    { show: true, title: unread ? `Messages (${unread} new)` : 'Messages', detail: unread ? 'You have new updates' : 'No new updates', icon: 'bell', onPress: go('Notifications'), testID: 'simple-home-messages' },
  ];

  return (
    <ScrollView contentContainerStyle={styles.page} testID="simple-home">
      <Text style={styles.hello} accessibilityRole="header" testID="simple-home-hello">Hello, {user?.name?.split(' ')[0] ?? ''}</Text>
      <Text style={styles.ask}>What do you want to do?</Text>
      <IssuesAwaitingMe />
      <View style={styles.list}>
        {actions.filter((a) => a.show).map((a) => (
          <ChoiceCard key={a.testID} title={a.title} detail={a.detail} icon={a.icon} onPress={a.onPress} testID={a.testID} />
        ))}
      </View>
      <View style={styles.footer}>
        {user ? <BigButton title="Show full app" variant="secondary" icon="sliders" onPress={() => void setUiMode(user.id, 'advanced')} testID="simple-home-full" /> : null}
        <BigButton title="Sign out" variant="quiet" icon="logout" onPress={() => void signOut()} testID="simple-home-signout" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md, width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
  hello: { fontSize: 28, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  ask: { fontSize: 19, color: colors.textMuted },
  list: { gap: spacing.sm },
  footer: { gap: spacing.sm, marginTop: spacing.lg },
});
