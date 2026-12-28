import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { notificationApi } from '../../notification/api/notificationApi';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import { receivingApi, type LotToReceive } from '../../receiving/api/receivingApi';
import { materialApi } from '../../material/api/materialApi';
import { attendanceApi } from '../../attendance/api/attendanceApi';
import type { Today } from '../../attendance/types';
import type { RootStackParamList } from '../../../navigation/types';
import { routeForLink } from '../../../navigation/routeForLink';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { lit } from '../../../shared/ui/Glass';
import { Icon } from '../../../shared/ui/Icon';
import { brandName, formatShortMoney as short } from '../../../shared/format';
import { glass, palette } from '../../../shared/designSystem';
import { ROLE_LABEL } from '../../team/types';
import { overviewApi, type Overview } from '../api/overviewApi';
import { BarList, Donut, Funnel } from '../components/charts';
import { PayChip, Panel, StatCard } from '../components/widgets';
import { ActivityList, SectionTitle } from '../components/mobile';
import type { AppNotification } from '../../notification/api/notificationApi';
import { IssuesAwaitingMe } from '../../inventory/components/IssuesAwaitingMe';
import { RoleDashboard } from '../components/RoleDashboard';
import { ProjectProgress } from '../components/ProjectProgress';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { QuickActions } from '../components/QuickActions';
import { SimpleHome } from '../components/SimpleHome';
import { useUiMode } from '../../../shared/uiMode';
import { cached } from '../../../shared/api/apiClient';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;
type Nav = Props['navigation'];

// Home: the Simple Mode home for site staff, the full dashboard for everyone else (each person can switch).
export function DashboardScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const mode = useUiMode(user);
  return mode === 'simple' ? <SimpleHome navigation={navigation} /> : <FullDashboard navigation={navigation} route={route} />;
}

function FullDashboard({ navigation }: Props) {
  const { user, organization, signOut } = useAuth();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 1024; // the web shell shows sign-out in the top bar
  const [recent, setRecent] = useState<AppNotification[]>([]);
  const [openRequests, setOpenRequests] = useState<number | null>(null);
  const [att, setAtt] = useState<Today | null>(null);
  const [toReceive, setToReceive] = useState<LotToReceive[] | null>(null);
  const [returnsWaiting, setReturnsWaiting] = useState<number | null>(null);
  const [ov, setOv] = useState<Overview | null | undefined>(undefined); // undefined: still loading, null: not available
  const buyer = can(user, PERMS.PURCHASE_MANAGE);
  const manager = can(user, PERMS.PROJECT_MANAGE);
  // The company overview is commercial: only for managers the owner allows to see BOQ values.
  const commercial = manager && can(user, PERMS.COMMERCIAL_VIEW);
  const site = can(user, PERMS.RECEIVING_RECORD);
  const invoices = can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT);

  // Refresh counts each time the dashboard is shown.
  useFocusEffect(
    useCallback(() => {
      cached(() => notificationApi.list(), (r) => setRecent((r.items ?? []).slice(0, 4))).catch(() => undefined);
      if (buyer) requisitionApi.list().then((r) => setOpenRequests(r.filter((x) => x.status === 'open').length)).catch(() => undefined);
      if (site) receivingApi.toReceive().then(setToReceive).catch(() => undefined);
      if (can(user, PERMS.ATTENDANCE_SELF)) attendanceApi.today().then(setAtt).catch(() => undefined);
      if (manager || buyer || can(user, PERMS.STORE_MANAGE)) materialApi.returns(undefined, 'open').then((r) => setReturnsWaiting(r.length)).catch(() => undefined);
      if (commercial) cached(() => overviewApi.get(), (o) => setOv(o?.billing && o.totals ? o : null)).catch(() => setOv((seen) => seen ?? null));
    }, [buyer, manager, commercial, site]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  const openLink = (link: string | null) => {
    const t = routeForLink(link, user);
    if (t) (navigation.navigate as (n: string, p?: object) => void)(t.name, t.params);
    else navigation.navigate('Notifications');
  };
  const go = (r: string, params?: object) => (navigation.navigate as (n: string, p?: object) => void)(r, params);
  const late = ov?.material.lotsLate;

  return (
    <AppScreen title="Dashboard" testID="dashboard-screen"
      right={manager ? <Button title="New Project" icon="plus" variant="outline" onPress={() => navigation.navigate('NewProject')} testID="dashboard-new-project" /> : undefined}>
      <Text style={styles.muted} testID="dashboard-user">{user?.name}, {user ? ROLE_LABEL[user.role] ?? user.role : ''}</Text>
      <QuickActions user={user} organization={organization} go={go} />
      <ProjectProgress onOpen={(id) => navigation.navigate('ProjectWorkspace', { id })} />
      <View style={styles.row} testID="hero-card">
        {ov ? <StatCard label="To Receive From Clients" value={short(ov.billing.outstanding)} sub={`${short(ov.billing.months[5]?.billed ?? 0)} billed this month`} onPress={invoices ? () => navigation.navigate('Invoices') : undefined} testID="stat-outstanding" /> : null}
        {late !== undefined ? <StatCard label="Late Material" value={String(late)} sub={`${ov?.material.lotsInTransit ?? 0} deliveries on the way`} onPress={buyer ? () => navigation.navigate('FollowUps') : undefined} testID="stat-late" /> : null}
        {!ov && site ? <StatCard label="On The Way" value={String(toReceive?.length ?? '—')} sub="Deliveries to count when they come" testID="stat-receive" /> : null}
        {!ov && buyer ? <StatCard label="Open Requests" value={String(openRequests ?? '—')} sub="Material requests still open" onPress={() => navigation.navigate('Requisitions')} testID="stat-requests" /> : null}
        {returnsWaiting !== null ? <StatCard label="Returns" value={String(returnsWaiting)} sub="Coming back to the store" onPress={() => navigation.navigate('Returns')} testID="stat-returns" /> : null}
        {!wide && can(user, PERMS.ATTENDANCE_SELF) ? <StatCard label="Attendance" value={att?.open ? 'Checked in' : 'Not in'} onPress={() => navigation.navigate('Attendance')} testID="stat-attendance" /> : null}
      </View>
      <IssuesAwaitingMe />
      {recent.length ? <View><SectionTitle action="See All" onAction={() => navigation.navigate('Notifications')}>Messages</SectionTitle><ActivityList items={recent} onOpen={(n) => openLink(n.link)} testID="activity-list" /></View> : null}
      {ov ? <ManagerPanels ov={ov} navigation={navigation} invoices={invoices} user={user} /> : null}
      <RoleDashboard onDrill={(t) => { if (navigation.getState()?.routeNames.includes(t.screen as keyof RootStackParamList)) go(t.screen, t.params); }} />
      {wide ? null : <Button title="Sign Out" icon="logout" variant="ghost" onPress={() => void signOut()} testID="signout" />}
    </AppScreen>
  );
}

function ManagerPanels({ ov, navigation, invoices, user }: { ov: Overview; navigation: Nav; invoices: boolean; user: ReturnType<typeof useAuth>['user'] }) {
  const topProjects = [...ov.projectRows].sort((a, b) => b.boqValue - a.boqValue).slice(0, 5);
  const open = (link: string) => {
    const t = routeForLink(link, user);
    if (t) (navigation.navigate as (n: string, p?: object) => void)(t.name, t.params);
  };
  return (
    <>
      <View style={styles.row}>
        <Panel icon="pie" title="Projects overview" action="Projects" onAction={() => navigation.navigate('Projects')} testID="panel-projects">
          <Donut
            centerLabel="Projects"
            slices={[
              { label: 'Active', value: ov.projects.active, color: glass.indigo },
              { label: 'Closing', value: ov.projects.closing, color: glass.sky },
              { label: 'Closed', value: ov.projects.closed, color: glass.violet },
            ]}
            testID="chart-projects"
          />
        </Panel>
      </View>

      <View style={styles.row}>
        <Panel icon="truck" title="Material pipeline" action="Details" onAction={() => navigation.navigate('Overview')} testID="panel-pipeline">
          <BarList
            rows={[
              { label: 'Waiting for PO', value: ov.material.requestsAwaitingPo, icon: 'clipboard', color: glass.indigo },
              { label: 'Over BOQ', value: ov.material.requestsOverBoq, icon: 'alert', color: glass.amber },
              { label: 'On the way', value: ov.material.lotsInTransit, icon: 'truck', color: glass.sky },
              { label: 'Late (2+ days)', value: ov.material.lotsLate, icon: 'clock', color: glass.pink },
              { label: 'Returns to confirm', value: ov.material.returnsPending, icon: 'undo', color: glass.violet },
            ]}
          />
          {ov.material.stockShortValue30d > 0 ? <Text style={styles.warn}>Stock short in the last 30 days: {short(ov.material.stockShortValue30d)}</Text> : null}
        </Panel>
        <Panel icon="funnel" title="Material progress" testID="panel-funnel">
          <Funnel
            format={short}
            stages={[
              { label: 'BOQ value', value: ov.totals.boqValue, colors: [palette.navy, palette.navy] },
              { label: 'Supplied to site', value: ov.totals.suppliedValue, colors: [palette.blue, palette.blue] },
              { label: 'Installed', value: ov.totals.installedValue, colors: [palette.sky, palette.sky] },
            ]}
          />
        </Panel>
      </View>

      <View style={styles.row}>
        <Panel icon="folder" title="Largest projects" action="View all" onAction={() => navigation.navigate('Overview')} testID="panel-top-projects">
          <View style={[styles.tr, styles.thead]}>
            <Text style={[styles.th, { width: 28 }]}>#</Text>
            <Text style={[styles.th, styles.flex]}>Project</Text>
            <Text style={[styles.th, { width: 110 }]}>Installed</Text>
            <Text style={[styles.th, styles.num, { width: 90 }]}>BOQ</Text>
          </View>
          {topProjects.length === 0 ? <Text style={styles.muted}>No open projects yet.</Text> : null}
          {topProjects.map((p, i) => (
            <Pressable key={p.id} style={(s) => [styles.tr, lit(s) && styles.hover]} onPress={() => navigation.navigate('ProjectDetail', { id: p.id })} testID={`dash-project-${p.code}`}>
              <Text style={[styles.td, { width: 28 }]}>{i + 1}</Text>
              <View style={styles.flex}>
                <Text style={styles.td} numberOfLines={1}>{brandName(p.name)}</Text>
                <Text style={styles.small} numberOfLines={1}>{p.code} · {brandName(p.clientName)}</Text>
              </View>
              <View style={{ width: 110, gap: 4 }}>
                <Text style={styles.small}>{p.installedPct}%</Text>
                <View style={styles.track}><View style={[styles.fill, { width: `${Math.min(100, p.installedPct)}%` }]} /></View>
              </View>
              <Text style={[styles.td, styles.num, { width: 90 }]}>{short(p.boqValue)}</Text>
            </Pressable>
          ))}
        </Panel>
        <Panel icon="file" title="Recent invoices" action={invoices ? 'View all' : undefined} onAction={() => navigation.navigate('Invoices')} testID="panel-invoices">
          <View style={[styles.tr, styles.thead]}>
            <Text style={[styles.th, { width: 96 }]}>Invoice</Text>
            <Text style={[styles.th, styles.flex]}>Client / project</Text>
            <Text style={[styles.th, styles.num, { width: 90 }]}>Amount</Text>
            <Text style={[styles.th, { width: 88, paddingLeft: 12 }]}>Status</Text>
          </View>
          {ov.billing.recent.length === 0 ? <Text style={styles.muted}>No invoices issued yet.</Text> : null}
          {ov.billing.recent.map((r) => (
            <Pressable key={r.id} disabled={!invoices} style={(s) => [styles.tr, lit(s) && styles.hover]} onPress={() => navigation.navigate('InvoiceDetail', { id: r.id })} testID={`dash-invoice-${r.number}`}>
              <Text style={[styles.td, { width: 96 }]} numberOfLines={1}>{r.number}</Text>
              <View style={styles.flex}>
                <Text style={styles.td} numberOfLines={1}>{brandName(r.client)}</Text>
                <Text style={styles.small} numberOfLines={1}>{brandName(r.project)}</Text>
              </View>
              <Text style={[styles.td, styles.num, { width: 90 }]}>{short(r.total)}</Text>
              <View style={{ width: 88, paddingLeft: 12 }}><PayChip status={r.status} /></View>
            </Pressable>
          ))}
        </Panel>
      </View>

      {ov.attention.length ? (
        <Panel icon="alert" title="Needs your attention" action="Overview" onAction={() => navigation.navigate('Overview')} testID="panel-attention">
          {ov.attention.slice(0, 6).map((a, i) => (
            <Pressable key={i} onPress={() => open(a.link)} style={(s) => [styles.alert, lit(s) && styles.hover]} testID={`dash-attention-${i}`}>
              <Icon name="alert" size={16} color={glass.amber} />
              <Text style={[styles.td, styles.flex]}>{a.title}</Text>
              <Icon name="chevronRight" size={16} color={glass.inkMuted} />
            </Pressable>
          ))}
        </Panel>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  muted: { fontSize: 13, color: glass.inkMuted },
  small: { fontSize: 12, color: glass.inkMuted },
  warn: { fontSize: 13, color: '#B45309', fontWeight: '600' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 6, borderBottomWidth: 1, borderColor: glass.line, borderRadius: 8 },
  thead: { paddingVertical: 6 },
  th: { fontSize: 12, fontWeight: '600', color: glass.inkMuted },
  td: { fontSize: 14, color: glass.ink },
  num: { textAlign: 'right' },
  hover: { backgroundColor: '#EDF4FE' },
  track: { height: 6, borderRadius: 3, backgroundColor: glass.line, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: glass.indigo },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 10 },
});
