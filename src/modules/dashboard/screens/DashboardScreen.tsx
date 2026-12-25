import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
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
import { lit, Backdrop } from '../../../shared/ui/Glass';
import { Icon } from '../../../shared/ui/Icon';
import { brandName, formatShortMoney as short } from '../../../shared/format';
import { glass, maxDashboardWidth, palette, spacing } from '../../../shared/designSystem';
import { ROLE_LABEL } from '../../team/types';
import { overviewApi, type Overview } from '../api/overviewApi';
import { BarList, Donut, Funnel } from '../components/charts';
import { PayChip, Panel, StatCard } from '../components/widgets';
import { ActivityList, HeroCard, MobileHeader, SectionTitle, type HeroChip } from '../components/mobile';
import type { AppNotification } from '../../notification/api/notificationApi';
import { IssuesAwaitingMe } from '../../inventory/components/IssuesAwaitingMe';
import { RoleDashboard } from '../components/RoleDashboard';
import { QuickActions } from '../components/QuickActions';
import { SimpleHome } from '../components/SimpleHome';
import { useUiMode } from '../../../shared/uiMode';
import { cached } from '../../../shared/api/apiClient';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;
type Nav = Props['navigation'];

const pctChange = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);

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
  const [unread, setUnread] = useState(0);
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
      cached(() => notificationApi.list(), (r) => { setUnread(r.unread); setRecent((r.items ?? []).slice(0, 4)); }).catch(() => undefined);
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
  const userLine = `${user?.name ?? ''} · ${user ? ROLE_LABEL[user.role] ?? user.role : ''}`;

  return (
    <View style={styles.root}>
      {wide ? null : <Backdrop />}
      <ScrollView contentContainerStyle={styles.page} testID="dashboard-screen">
{wide ? (
          <>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.hello} testID="dashboard-welcome">Welcome, {user?.name?.split(' ')[0]}</Text>
            <Text style={styles.title} accessibilityRole="header" testID="dashboard-company">{brandName(organization?.name)}</Text>
            <Text style={styles.subtitle} testID="dashboard-user">
              {user?.name} · {user ? ROLE_LABEL[user.role] ?? user.role : ''}
            </Text>
          </View>
        </View>

        <View style={styles.row}>
          {ov ? (
            <>
              <StatCard icon="folder" tint={glass.indigo} label="Active projects" value={String(ov.projects.active)} sub={`${ov.projects.closing} closing · ${ov.projects.closed} closed`} onPress={() => navigation.navigate('Projects')} testID="stat-projects" />
              <StatCard icon="receipt" tint={glass.violet} label="Billed this month" value={short(ov.billing.months[5]?.billed ?? 0)} delta={pctChange(ov.billing.months[5]?.billed ?? 0, ov.billing.months[4]?.billed ?? 0)} sub="vs. previous month" onPress={invoices ? () => navigation.navigate('Invoices') : undefined} testID="stat-billed" />
              <StatCard icon="wallet" tint={glass.pink} label="Outstanding from clients" value={short(ov.billing.outstanding)} sub="Issued invoices not yet received" testID="stat-outstanding" />
            </>
          ) : commercial && ov === undefined ? null : (
            <>
              <StatCard icon="bell" tint={glass.indigo} label="Unread notifications" value={String(unread)} onPress={() => navigation.navigate('Notifications')} testID="stat-unread" />
              {site ? <StatCard icon="truck" tint={glass.sky} label="Deliveries on the way" value={String(toReceive?.length ?? '—')} testID="stat-receive" /> : null}
              {buyer ? <StatCard icon="clipboard" tint={glass.violet} label="Open material requests" value={String(openRequests ?? '—')} testID="stat-requests" /> : null}
              {returnsWaiting !== null ? <StatCard icon="undo" tint={glass.pink} label="Returns to confirm" value={String(returnsWaiting)} testID="stat-returns" /> : null}
            </>
          )}
        </View>

          </>
        ) : (
          <>
        <MobileHeader name={user?.name} welcome={`Welcome, ${user?.name?.split(' ')[0] ?? ''}`} company={brandName(organization?.name)} userLine={userLine}
          unread={unread} onBell={() => navigation.navigate('Notifications')} onSignOut={() => void signOut()} />
        {ov ? (
          <HeroCard
            label="Outstanding from clients"
            value={short(ov.billing.outstanding)}
            sub="Issued invoices not yet received"
            trend={ov.billing.months.map((m) => m.billed)}
            chips={[
              { label: 'This month', value: short(ov.billing.months[5]?.billed ?? 0), tone: (pctChange(ov.billing.months[5]?.billed ?? 0, ov.billing.months[4]?.billed ?? 0) ?? 0) >= 0 ? 'up' : 'down' },
              { label: 'Projects', value: String(ov.projects.active) },
            ]}
            testID="hero-card"
          />
        ) : (
          <HeroCard
            label="Unread alerts"
            value={String(unread)}
            sub={brandName(organization?.name)}
            chips={([
              site ? { label: 'On the way', value: String(toReceive?.length ?? '—') } : null,
              buyer ? { label: 'Requests', value: String(openRequests ?? '—') } : null,
              returnsWaiting !== null ? { label: 'Returns', value: String(returnsWaiting) } : null,
              can(user, PERMS.ATTENDANCE_SELF) ? { label: 'Attendance', value: att?.open ? 'Checked in' : 'Not in' } : null,
            ].filter(Boolean) as HeroChip[]).slice(0, 3)}
            testID="hero-card"
          />
        )}
        <SectionTitle action="See all" onAction={() => navigation.navigate('Notifications')}>Recent activity</SectionTitle>
        <ActivityList items={recent} onOpen={(n) => openLink(n.link)} testID="activity-list" />
          </>
        )}

        <QuickActions user={user} organization={organization} go={(r) => (navigation.navigate as (n: string) => void)(r)} />
        <IssuesAwaitingMe />
        {ov ? <ManagerPanels ov={ov} navigation={navigation} invoices={invoices} user={user} /> : null}

        <RoleDashboard onDrill={(t) => { if (navigation.getState()?.routeNames.includes(t.screen as keyof RootStackParamList)) (navigation.navigate as (n: string, p?: object) => void)(t.screen, t.params); }} />
      </ScrollView>
    </View>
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
              { label: 'Supplied to site', value: ov.totals.suppliedValue, colors: [palette.teal, palette.teal] },
              { label: 'Installed', value: ov.totals.installedValue, colors: [palette.cyan, palette.cyan] },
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
  root: { flex: 1 },
  flex: { flex: 1 },
  page: { width: '100%', maxWidth: maxDashboardWidth, alignSelf: 'center', padding: spacing.lg, gap: 20, paddingBottom: spacing.xxl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  hello: { fontSize: 15, color: glass.inkMuted },
  title: { fontSize: 32, fontWeight: '800', color: glass.ink, marginTop: 2 },
  subtitle: { fontSize: 15, color: glass.inkMuted, marginTop: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  muted: { fontSize: 13, color: glass.inkMuted },
  small: { fontSize: 12, color: glass.inkMuted },
  warn: { fontSize: 13, color: '#B45309', fontWeight: '600' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 6, borderBottomWidth: 1, borderColor: glass.line, borderRadius: 8 },
  thead: { paddingVertical: 6 },
  th: { fontSize: 12, fontWeight: '600', color: glass.inkMuted },
  td: { fontSize: 14, color: glass.ink },
  num: { textAlign: 'right' },
  hover: { backgroundColor: 'rgba(255,255,255,0.6)' },
  track: { height: 6, borderRadius: 3, backgroundColor: glass.line, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: glass.indigo },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 10 },
});
