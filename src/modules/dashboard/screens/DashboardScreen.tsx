import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { NavigationProp } from '@react-navigation/native';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import { receivingApi, type LotToReceive } from '../../receiving/api/receivingApi';
import { materialApi } from '../../material/api/materialApi';
import type { MaterialReturn } from '../../material/types';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { brandName, formatNumber, formatShortMoney as short } from '../../../shared/format';
import { breakpoints } from '../../../shared/designSystem';
import { overviewApi, type Overview } from '../api/overviewApi';
import { IssuesAwaitingMe } from '../../inventory/components/IssuesAwaitingMe';
import { RoleDashboard } from '../components/RoleDashboard';
import { ProjectProgress } from '../components/ProjectProgress';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { Row, Stat } from '../../../shared/ui/page';
import { QuickActions } from '../components/QuickActions';
import { SimpleHome } from '../components/SimpleHome';
import { useUiMode } from '../../../shared/uiMode';
import { cached } from '../../../shared/api/apiClient';

type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

// Home: the Simple Mode home for site staff, the full dashboard for everyone else (each person can switch).
export function DashboardScreen({ navigation }: Props) {
  const { user } = useAuth();
  const mode = useUiMode(user);
  return mode === 'simple' ? <SimpleHome navigation={navigation} /> : <AllProjects navigation={navigation} />;
}

// All projects on one page: how far each has reached, what waits for approval, and the three things to watch.
export function AllProjects({ navigation }: { navigation: NavigationProp<RootStackParamList> }) {
  const { user, organization, signOut } = useAuth();
  const wide = Platform.OS === 'web' && useWindowDimensions().width >= breakpoints.desktop; // the side menu holds Sign Out there
  const [openRequests, setOpenRequests] = useState<number | null>(null);
  const [toReceive, setToReceive] = useState<LotToReceive[] | null>(null);
  const [returns, setReturns] = useState<MaterialReturn[] | null>(null);
  const [ov, setOv] = useState<Overview | null>(null);
  const [ready, setReady] = useState(false);
  const projectsIn = useCallback(() => setReady(true), []);
  const buyer = can(user, PERMS.PURCHASE_MANAGE);
  const manager = can(user, PERMS.PROJECT_MANAGE);
  // The company overview is commercial: only for managers the owner allows to see BOQ values.
  const commercial = manager && can(user, PERMS.COMMERCIAL_VIEW);
  const site = can(user, PERMS.RECEIVING_RECORD);
  const store = manager || buyer || can(user, PERMS.STORE_MANAGE);
  const invoices = can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT);

  // Refresh each time the page is shown.
  useFocusEffect(
    useCallback(() => {
      if (buyer) requisitionApi.countOpen().then(setOpenRequests).catch(() => undefined);
      if (site) receivingApi.toReceive().then(setToReceive).catch(() => undefined);
      if (store) materialApi.returns(undefined, 'open').then(setReturns).catch(() => undefined);
      if (commercial) cached(() => overviewApi.get(), (o) => setOv(o?.billing && o.totals ? o : null)).catch(() => undefined);
    }, [buyer, store, commercial, site]),
  );

  const go = (r: string, params?: object) => (navigation.navigate as (n: string, p?: object) => void)(r, params);
  const late = toReceive?.filter((l) => (l.daysInTransit ?? 0) > 2) ?? null;
  const first = late?.[0];
  const item = first?.lines[0];
  const lateCount = late?.length ?? ov?.material.lotsLate;
  const back = (returns ?? []).filter((r) => r.type === 'store');
  const units = new Set(back.flatMap((r) => r.lines.map((l) => l.unit)));
  const qty = back.reduce((n, r) => n + r.lines.reduce((m, l) => m + l.qty, 0), 0);
  const from = [...new Set(back.map((r) => brandName(r.projectName ?? '')).filter(Boolean))];
  const months = ov?.billing.months ?? [];
  const sum = (k: 'billed' | 'received') => short(months.reduce((n, m) => n + m[k], 0));

  return (
    <AppScreen title="Dashboard" testID="dashboard-screen" links={<QuickActions user={user} organization={organization} go={go} />}
      right={manager ? <Button title="New Project" icon="plus" variant="outline" onPress={() => go('NewProject')} testID="new-project" /> : undefined}>
      <ProjectProgress manage={manager} onOpen={(id) => go('ProjectWorkspace', { id })} onReady={projectsIn} />
      {/* Loads from the start, and shows once the projects above it have their size: nothing is pushed down. */}
      <View style={[styles.rest, !ready && styles.wait]}>
      <Row testID="hero-card">
        {lateCount !== undefined ? (
          <Stat label="Late Material" value={first ? [`Delivery ${first.lotNo}`, item?.description].filter(Boolean).join(', ') : lateCount ? `${lateCount} Deliveries` : 'None'}
            sub={first ? `${item ? `${formatNumber(item.qty)} ${item.unit} for ` : ''}${brandName(first.projectName ?? '')}, ${first.daysInTransit ?? 0} days on the way${(late?.length ?? 0) > 1 ? `, and ${(late?.length ?? 1) - 1} more` : ''}` : lateCount ? 'On the way for more than 2 days' : 'Nothing is late'}
            onPress={first ? () => go('LotDetail', { projectId: first.projectId, lotId: first.id }) : buyer ? () => go('FollowUps') : undefined} testID="stat-late" />
        ) : null}
        {!ov && site ? <Stat label="On The Way" value={String(toReceive?.length ?? '—')} sub="Deliveries to count when they come" testID="stat-receive" /> : null}
        {!ov && buyer ? <Stat label="Open Requests" value={String(openRequests ?? '—')} sub="Material requests still open" onPress={() => go('Requisitions')} testID="stat-requests" /> : null}
        {returns ? <Stat label="Coming Back To Store" value={back.length ? `${units.size === 1 ? `${formatNumber(qty)} ${[...units][0]}` : `${back.length} Challan${back.length === 1 ? '' : 's'}`} From ${from.length} Project${from.length === 1 ? '' : 's'}` : 'None'} sub={from.join(' and ') || 'No material is coming back'} onPress={() => go('Returns')} testID="stat-returns" /> : null}
        {ov ? <Stat label="To Receive From Clients" value={short(ov.billing.outstanding)} sub={`${sum('billed')} billed, ${sum('received')} received`} onPress={invoices ? () => go('Invoices') : undefined} testID="stat-outstanding" /> : null}
      </Row>
      <IssuesAwaitingMe />
      {manager ? null : <RoleDashboard onDrill={(t) => { if (navigation.getState()?.routeNames.includes(t.screen as keyof RootStackParamList)) go(t.screen, t.params); }} />}
      {wide ? null : <Button title="Sign Out" icon="logout" variant="ghost" onPress={() => void signOut()} testID="signout" />}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({ rest: { gap: 14 }, wait: { display: 'none' } });
