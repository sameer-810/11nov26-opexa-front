import { useCallback } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { PROJECT_NAV } from '../../../navigation/projectNav';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { colors, glass, radius, spacing } from '../../../shared/designSystem';
import { brandName, formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Icon } from '../../../shared/ui/Icon';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Panel } from '../../dashboard/components/widgets';
import { useData } from '../../inventory/ui';
import { notificationApi } from '../../notification/api/notificationApi';
import { projectApi } from '../api/projectApi';
import type { ProjectWorkspace } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectWorkspace'>;
type Go = (key: string) => void;
type Row = [label: string, value: string | number, testID?: string];

const n = (v: number) => formatNumber(v);

function Figures({ rows }: { rows: Row[] }) {
  return (
    <View style={styles.figures}>
      {rows.map(([label, value, testID]) => (
        <View key={label} style={styles.figure}>
          <Text style={styles.figureValue} testID={testID}>{value}</Text>
          <Text style={styles.figureLabel}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

// What needs attention on this project, each line opening the page where it is handled.
function alertsOf(w: ProjectWorkspace): { text: string; key: string }[] {
  const a = w.alerts;
  const line = (count: number, one: string, many: string, key: string) => (count ? [{ text: `${count} ${count === 1 ? one : many}`, key }] : []);
  return [
    ...line(a.pendingApprovals, 'approval pending', 'approvals pending', 'approvals'),
    ...line(a.newRequests, 'new material request awaiting approval', 'new material requests awaiting approval', 'requests'),
    ...line(a.requestsToFulfil, 'BOQ line with material still to arrive', 'BOQ lines with material still to arrive', 'products'),
    ...line(a.purchaseOrdersPending, 'purchase order awaiting approval', 'purchase orders awaiting approval', 'purchase-orders'),
    ...line(a.lotsOnTheWay, 'delivery on the way', 'deliveries on the way', 'receiving'),
    ...line(a.lotsOverdue, 'delivery overdue', 'deliveries overdue', 'receiving'),
    ...line(a.challansToConfirm, 'challan to confirm', 'challans to confirm', 'challans'),
    ...line(a.returnsOpen, 'return in progress', 'returns in progress', 'returns'),
    ...line(a.itemsOverBoq, 'BOQ line over its quantity', 'BOQ lines over their quantity', 'boq'),
    ...line(a.measurementAwaitingClient, 'measurement sheet awaiting sign-off', 'measurement sheets awaiting sign-off', 'measurement'),
  ];
}

// The project's own dashboard: the landing page of the project workspace. Every figure comes from this project's
// records; money appears only when the server sent it (it leaves it out for people who may not see it).
export function ProjectWorkspaceScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  // Wide web windows have the project menu in the sidebar; phones and narrow windows get it on this page.
  const hasSidebar = Platform.OS === 'web' && width >= 1024;
  const { data: w, error, reload } = useData(useCallback(() => projectApi.workspace(id), [id]), { saved: true });
  const { data: notices } = useData(useCallback(() => notificationApi.list(id), [id]));
  const items = PROJECT_NAV.filter((i) => i.show(user));
  const go: Go = (key) => {
    const item = items.find((i) => i.key === key);
    if (item) (navigation.navigate as (name: string, params: object) => void)(item.route, item.params(id));
  };
  const p = w?.project;

  return (
    <AppScreen title={p ? brandName(p.name) : 'Project'} subtitle={p ? `${p.code} · ${brandName(p.clientName)}` : undefined} testID="project-workspace-screen"
      crumbs={[{ label: 'Projects', onPress: () => navigation.navigate('Projects') }, { label: p ? brandName(p.name) : 'Project' }]}
      right={p ? <View style={styles.right}><StatusChip label={p.status} tone={p.status === 'active' ? 'success' : 'neutral'} />{can(user, PERMS.PROJECT_MANAGE) ? <Button title="Edit" variant="outline" onPress={() => navigation.navigate('EditProject', { id })} testID="workspace-edit" /> : null}</View> : undefined}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!w && !error ? <Text style={styles.muted}>Loading…</Text> : null}
      {w && p ? (
        <View style={styles.grid}>
          <Panel icon="folder" title="Project information" style={styles.wide} testID="ws-info">
            <Figures rows={[
              ['Client', brandName(p.clientName)], ['Project manager', p.projectManager?.name ?? 'Not set'], ['Project engineer', p.engineer?.name ?? 'Not set'],
              ['Start date', p.startDate ? formatDate(p.startDate) : 'Not set'], ['Expected completion', p.completionDate ? formatDate(p.completionDate) : 'Not set'],
            ]} />
            <Text style={styles.address}>{p.address || 'No address entered'}{p.workAreas.length ? ` · Work areas: ${p.workAreas.join(', ')}` : ''}</Text>
          </Panel>

          <Panel icon="bell" title="Needs attention" style={styles.wide} testID="ws-alerts">
            {alertsOf(w).length ? alertsOf(w).map((a) => (
              <Pressable key={a.text} onPress={() => go(a.key)} accessibilityRole="link" style={styles.alert} testID={`ws-alert-${a.key}`}>
                <Icon name="alert" size={16} color={glass.violet} /><Text style={styles.alertText}>{a.text}</Text><Icon name="chevronRight" size={16} color={glass.inkMuted} />
              </Pressable>
            )) : <Text style={styles.muted}>Nothing is waiting on this project.</Text>}
          </Panel>

          <Panel icon="bell" title="Project notifications" action="All notifications" onAction={() => navigation.navigate('Notifications')} style={styles.wide} testID="ws-notifications">
            {notices?.items.length ? notices.items.map((x) => (
              <View key={x.id} style={styles.alert}>
                <Text style={[styles.alertText, !x.read && styles.unread]} numberOfLines={2}>{x.title}</Text><Text style={styles.figureLabel}>{formatDate(x.createdAt)}</Text>
              </View>
            )) : <Text style={styles.muted}>No notifications for this project.</Text>}
          </Panel>

          <Panel icon="table" title="BOQ" action="Open" onAction={() => go('boq')} style={styles.cell} testID="ws-boq">
            <Figures rows={[['BOQs', n(w.boq.boqs)], ['BOQ lines', n(w.boq.lines)], ['Variations approved', n(w.boq.variationsApproved)], ['Variations pending', n(w.boq.variationsPending)], ['Lines fully installed', n(w.boq.linesInstalled)], ['Execution progress', `${w.boq.progressPct}%`, 'ws-progress']]} />
          </Panel>
          <Panel icon="clipboard" title="Material requests" action="Open" onAction={() => go('requests')} style={styles.cell} testID="ws-requests">
            <Figures rows={[['Total', n(w.requests.count), 'ws-mr-total'], ['Pending approval', n(w.requests.pendingApproval)], ['Approved', n(w.requests.approved)], ['Rejected', n(w.requests.rejected)], ['Partially approved', n(w.requests.partiallyApproved)], ['Lines pending fulfilment', n(w.requests.linesPendingFulfilment)]]} />
          </Panel>
          <Panel icon="receipt" title="Purchase orders" action={items.some((i) => i.key === 'purchase-orders') ? 'Open' : undefined} onAction={() => go('purchase-orders')} style={styles.cell} testID="ws-purchase">
            <Figures rows={[['Total', n(w.purchase.count), 'ws-po-total'], ['Pending approval', n(w.purchase.pendingApproval)], ['Ordered qty', n(w.purchase.orderedQty)], ['Received qty', n(w.purchase.receivedQty)], ['Pending delivery qty', n(w.purchase.pendingDeliveryQty)],
              ...(w.purchase.value ? [['Ordered value', formatMoney(w.purchase.value.total), 'ws-po-value'] as Row] : [])]} />
          </Panel>
          <Panel icon="file" title="Challans" action={items.some((i) => i.key === 'challans') ? 'Open' : undefined} onAction={() => go('challans')} style={styles.cell} testID="ws-challans">
            <Figures rows={[['Challans', n(w.challans.active)], ['To confirm', n(w.challans.toConfirm)], ['Returnable issues', n(w.challans.returnableIssues)], ['Returns pending', n(w.challans.returnsOpen)]]} />
          </Panel>
          <Panel icon="store" title="Project store" action="Open" onAction={() => go('store')} style={styles.cell} testID="ws-store">
            <Figures rows={[['Received', n(w.store.received)], ['From main store', n(w.store.fromStore)], ['Local purchase', n(w.store.localPurchased)], ['Installed / issued', n(w.store.installed)], ['Returned', n(w.store.returned)], ['Rejected / damaged', n(w.store.damaged)], ['Available at site', n(w.store.atSite), 'ws-store-available']]} />
          </Panel>
          <Panel icon="box" title="Products" action="Open" onAction={() => go('products')} style={styles.cell} testID="ws-products">
            <Figures rows={[['BOQ products', n(w.products.lines)], ['Requested', n(w.products.requested)], ['Received', n(w.products.received)], ['Installed', n(w.products.installed)]]} />
          </Panel>
          <Panel icon="tool" title="Execution" action="Open" onAction={() => go('execution')} style={styles.cell} testID="ws-execution">
            <Figures rows={[['Progress', `${w.execution.progressPct}%`], ['Lines installed', `${n(w.execution.linesInstalled)} of ${n(w.execution.lines)}`], ['People on site now', n(w.execution.peopleOnSiteNow)], ['Subcontract work orders', n(w.execution.subcontractOrders)], ['Measurement sheets', n(w.execution.measurementSheets)], ['Sheets approved', n(w.execution.measurementApproved)]]} />
          </Panel>
          {w.testing ? (
            <Panel icon="check" title="Testing and commissioning" action="Open" onAction={() => go('testing')} style={styles.cell} testID="ws-testing">
              <Figures rows={[['Tests', n(w.testing.count)], ['Passed', n(w.testing.passed)], ['Failed', n(w.testing.failed)], ['Pending', n(w.testing.pending)]]} />
            </Panel>
          ) : null}
          {w.finance ? (
            <Panel icon="rupee" title="Financial summary" action="Open costing" onAction={() => navigation.navigate('ProjectCost', { id })} style={styles.wide} testID="ws-finance">
              <Figures rows={[
                ['Contract BOQ value', formatMoney(w.finance.tenderValue)], ['Approved variations', formatMoney(w.finance.approvedVariationValue)], ['Revised contract value', formatMoney(w.finance.revisedContractValue), 'ws-contract'],
                ['Billed to client', formatMoney(w.finance.billed)], ['Received from client', formatMoney(w.finance.received)], ['Outstanding', formatMoney(w.finance.outstanding)],
                ['Estimated cost', formatMoney(w.finance.estimatedCost)], ['Actual cost', formatMoney(w.finance.actualCost)], ['Committed cost', formatMoney(w.finance.committedCost)],
                ['Estimated profit', `${formatMoney(w.finance.estimatedProfit)}${w.finance.estimatedProfitPct == null ? '' : ` (${w.finance.estimatedProfitPct}%)`}`],
              ]} />
            </Panel>
          ) : null}

          {!hasSidebar ? (
            <Panel icon="layers" title="Project menu" style={styles.wide} testID="ws-menu">
              <View style={styles.menu}>
                {items.filter((i) => i.key !== 'overview').map((i) => (
                  <Pressable key={i.key} onPress={() => go(i.key)} accessibilityRole="link" style={styles.menuItem} testID={`ws-menu-${i.key}`}>
                    <Icon name={i.icon} size={18} color={glass.indigo} /><Text style={styles.menuText}>{i.label}</Text>
                  </Pressable>
                ))}
              </View>
            </Panel>
          ) : null}
        </View>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  wide: { flexBasis: '100%', flexGrow: 1 },
  cell: { flexBasis: 320, flexGrow: 1 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  figure: { minWidth: 120, flexGrow: 1 },
  figureValue: { fontSize: 18, fontWeight: '800', color: glass.ink },
  figureLabel: { fontSize: 12, color: glass.inkMuted, marginTop: 2 },
  address: { fontSize: 13, color: glass.inkMuted, marginTop: spacing.sm },
  muted: { fontSize: 14, color: glass.inkMuted },
  alert: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.border },
  alertText: { flex: 1, fontSize: 14, color: glass.ink },
  unread: { fontWeight: '700' },
  menu: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, flexBasis: 240, flexGrow: 1 },
  menuText: { fontSize: 14, fontWeight: '600', color: glass.ink },
});
