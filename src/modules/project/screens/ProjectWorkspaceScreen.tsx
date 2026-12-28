import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { projectSections, type ProjectSectionKey } from '../../../navigation/projectNav';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { breakpoints, colors, glass, radius, spacing, touch, type } from '../../../shared/designSystem';
import { brandName, formatDate, formatMoney, formatNumber, formatShortMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { progressApi, StepLine, type ProjectStep } from '../../dashboard/components/ProjectProgress';
import { RemindMe } from '../../reminder/RemindMe';
import { cached } from '../../../shared/api/apiClient';
import { Panel } from '../../dashboard/components/widgets';
import { useData } from '../../inventory/ui';
import { notificationApi } from '../../notification/api/notificationApi';
import { projectApi } from '../api/projectApi';
import type { ProjectWorkspace } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectWorkspace'>;
type Row = [label: string, value: string | number, testID?: string];
type Stat = { key: string; icon: IconName; label: string; value: string; testID?: string; notes: [text: string, value?: string, testID?: string][]; pct?: number };

const n = (v: number) => formatNumber(v);
const plural = (count: number, one: string, many: string) => `${n(count)} ${count === 1 ? one : many}`;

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

// The six figures a person looks for first. Each is the server's own count for this project; nothing is worked out here.
const statsOf = (w: ProjectWorkspace): Stat[] => [
  { key: 'boq', icon: 'table', label: 'Total BOQs', value: n(w.boq.boqs), notes: [[plural(w.boq.lines, 'BOQ line', 'BOQ lines')]] },
  { key: 'approvals', icon: 'shield', label: 'Approvals pending', value: n(w.alerts.pendingApprovals), notes: [[`${plural(w.boq.variationsPending, 'variation', 'variations')} waiting`]] },
  { key: 'requests', icon: 'clipboard', label: 'Material Requests', value: n(w.requests.count), testID: 'ws-mr-total', notes: [[`${n(w.requests.pendingApproval)} waiting for approval`]] },
  { key: 'purchase-orders', icon: 'receipt', label: 'Purchase orders', value: n(w.purchase.count), testID: 'ws-po-total', notes: [[`${n(w.purchase.pendingApproval)} waiting for approval`], [`${n(w.purchase.pendingDeliveryQty)} quantity still to be delivered`]] },
  { key: 'receiving', icon: 'truck', label: 'Material received', value: `${n(w.purchase.receivedQty)} of ${n(w.purchase.orderedQty)}`, notes: [[`${plural(w.alerts.lotsOnTheWay, 'delivery', 'deliveries')} on the way`], ['Available at site: ', n(w.store.atSite), 'ws-store-available']] },
  { key: 'execution', icon: 'tool', label: 'Site execution', value: `${w.execution.progressPct}%`, testID: 'ws-progress', pct: w.execution.progressPct, notes: [[`${n(w.execution.linesInstalled)} of ${n(w.execution.lines)} BOQ lines installed`]] },
];

// The project's own page: who and where it is, the six figures that say how it stands, and its pages in ten sections.
// Every figure comes from this project's records; money appears only when the server sent it.
export function ProjectWorkspaceScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const [tab, setTab] = useState<ProjectSectionKey>('overview');
  // A wide web window lists the project's pages in the sidebar; everywhere else they are listed on Overview.
  const { width } = useWindowDimensions();
  const hasSidebar = Platform.OS === 'web' && width >= breakpoints.desktop;
  const { data: w, error, reload } = useData(useCallback(() => projectApi.workspace(id), [id]), { saved: true });
  const { data: notices } = useData(useCallback(() => notificationApi.list(id), [id]));
  const [step, setStep] = useState<ProjectStep | null>(null);
  useEffect(() => { cached(() => progressApi.list(), (r) => setStep((Array.isArray(r) ? r : []).find((x) => x.id === id) ?? null)).catch(() => undefined); }, [id]);
  const sections = projectSections(user);
  const items = sections.flatMap((s) => s.items);
  const open = (name: string, params: object) => (navigation.navigate as (name: string, params: object) => void)(name, params);
  const go = (key: string) => { const item = items.find((i) => i.key === key); if (item) open(item.route, item.params(id)); };
  const has = (key: string) => items.some((i) => i.key === key);
  const p = w?.project?.id ? w.project : null;
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const section = sections.find((s) => s.key === tab) ?? sections[0];

  const links = (extra: { label: string; icon: IconName; testID: string; onPress: () => void }[] = [], of = section) => {
    const all = [...of.items.filter((i) => i.key !== 'overview').map((i) => ({ label: i.label, icon: i.icon, testID: `ws-menu-${i.key}`, onPress: () => go(i.key) })), ...extra];
    return all.length ? (
      <View style={styles.menu} testID={`ws-menu-of-${of.key}`}>
        {all.map((l) => (
          <Pressable key={l.testID} onPress={l.onPress} accessibilityRole="link" style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]} testID={l.testID}>
            <Icon name={l.icon} size={18} color={glass.indigo} /><Text style={styles.menuText}>{l.label}</Text><Icon name="chevronRight" size={16} color={glass.inkMuted} />
          </Pressable>
        ))}
      </View>
    ) : null;
  };

  const body = (w: ProjectWorkspace) => {
    switch (tab) {
      case 'boq': return (<>
        <Panel icon="table" title="BOQ" style={styles.wide} testID="ws-boq">
          <Figures rows={[['BOQs', n(w.boq.boqs)], ['BOQ lines', n(w.boq.lines)], ['Variations approved', n(w.boq.variationsApproved)], ['Variations waiting for approval', n(w.boq.variationsPending)], ['Lines fully installed', n(w.boq.linesInstalled)], ['Execution progress', `${w.boq.progressPct}%`]]} />
        </Panel>
        {links([{ label: 'BOQ Variations', icon: 'swap', testID: 'ws-link-variations', onPress: () => navigation.navigate('ProjectVariations', { id }) }])}
      </>);
      case 'materials': return (<>
        {can(user, PERMS.REQUISITION_CREATE) ? <Button title="Create Material Request" onPress={() => navigation.navigate(width < breakpoints.tablet ? 'RequestMaterials' : 'NewRequisition', { projectId: id })} style={styles.cta} testID="ws-new-request" /> : null}
        <Panel icon="clipboard" title="Material Requests" style={styles.cell} testID="ws-requests">
          <Figures rows={[['Total', n(w.requests.count)], ['Waiting for approval', n(w.requests.pendingApproval)], ['Approved', n(w.requests.approved)], ['Rejected', n(w.requests.rejected)], ['Partially approved', n(w.requests.partiallyApproved)], ['Lines still to be supplied', n(w.requests.linesPendingFulfilment)]]} />
        </Panel>
        <Panel icon="store" title="Project store" style={styles.cell} testID="ws-store">
          <Figures rows={[['Received Quantity', n(w.store.received)], ['From main store', n(w.store.fromStore)], ['Local purchase', n(w.store.localPurchased)], ['Installed / issued', n(w.store.installed)], ['Returned', n(w.store.returned)], ['Rejected / damaged', n(w.store.damaged)], ['Available at site', n(w.store.atSite)]]} />
        </Panel>
        <Panel icon="box" title="Materials of the BOQ" style={styles.cell} testID="ws-products">
          <Figures rows={[['BOQ materials', n(w.products.lines)], ['Requested', n(w.products.requested)], ['Received', n(w.products.received)], ['Installed', n(w.products.installed)]]} />
        </Panel>
        {links()}
      </>);
      case 'procurement': return (<>
        <Panel icon="receipt" title="Purchase orders" style={styles.cell} testID="ws-purchase">
          <Figures rows={[['Total', n(w.purchase.count)], ['Waiting for approval', n(w.purchase.pendingApproval)], ['Ordered Quantity', n(w.purchase.orderedQty)], ['Received Quantity', n(w.purchase.receivedQty)], ['Still to be delivered', n(w.purchase.pendingDeliveryQty)],
            ...(w.purchase.value ? [['Ordered value', formatMoney(w.purchase.value.total), 'ws-po-value'] as Row] : [])]} />
        </Panel>
        <Panel icon="file" title="Delivery challans" style={styles.cell} testID="ws-challans">
          <Figures rows={[['Challans', n(w.challans.active)], ['To confirm', n(w.challans.toConfirm)], ['Returnable issues', n(w.challans.returnableIssues)], ['Returns pending', n(w.challans.returnsOpen)]]} />
        </Panel>
        {links()}
      </>);
      case 'execution': return (<>
        <Panel icon="tool" title="Site execution" style={styles.cell} testID="ws-execution">
          <Figures rows={[['Progress', `${w.execution.progressPct}%`], ['Lines installed', `${n(w.execution.linesInstalled)} of ${n(w.execution.lines)}`], ['People on site now', n(w.execution.peopleOnSiteNow)], ['Subcontract work orders', n(w.execution.subcontractOrders)]]} />
        </Panel>
        {w.testing ? (
          <Panel icon="check" title="Testing and commissioning" style={styles.cell} testID="ws-testing">
            <Figures rows={[['Tests', n(w.testing.count)], ['Passed', n(w.testing.passed)], ['Failed', n(w.testing.failed)], ['Pending', n(w.testing.pending)]]} />
          </Panel>
        ) : null}
        {links()}
      </>);
      case 'measurements': return (<>
        <Panel icon="ruler" title="Measurements" style={styles.wide} testID="ws-measurements">
          <Figures rows={[['Measurement sheets', n(w.execution.measurementSheets)], ['Sheets approved', n(w.execution.measurementApproved)], ['Waiting for sign-off', n(w.alerts.measurementAwaitingClient)]]} />
        </Panel>
        {links()}
      </>);
      case 'finance': return (<>
        {w.finance ? (
          <Panel icon="rupee" title="Financial summary" style={styles.wide} testID="ws-finance">
            <Figures rows={[
              ['Contract BOQ value', formatMoney(w.finance.tenderValue)], ['Approved variations', formatMoney(w.finance.approvedVariationValue)], ['Revised contract value', formatMoney(w.finance.revisedContractValue), 'ws-contract'],
              ['Billed to client', formatMoney(w.finance.billed)], ['Received from client', formatMoney(w.finance.received)], ['Outstanding', formatMoney(w.finance.outstanding)],
              ['Estimated cost', formatMoney(w.finance.estimatedCost)], ['Actual cost', formatMoney(w.finance.actualCost)], ['Committed cost', formatMoney(w.finance.committedCost)],
              ['Estimated profit', `${formatMoney(w.finance.estimatedProfit)}${w.finance.estimatedProfitPct == null ? '' : ` (${w.finance.estimatedProfitPct}%)`}`],
            ]} />
          </Panel>
        ) : null}
        {links()}
      </>);
      case 'team': return (
        <Panel icon="users" title="Project team" style={styles.wide} testID="ws-team">
          <Figures rows={[['Project Manager', w.project.projectManager?.name || 'Not assigned'], ['Project Engineer', w.project.engineer?.name || 'Not assigned']]} />
          {manage ? <Button title="Manage project team" variant="outline" onPress={() => navigation.navigate('ProjectTeam', { id })} style={styles.cta} testID="ws-manage-team" /> : null}
        </Panel>
      );
      case 'documents': case 'activity': return links();
      default: return (<>
        {step ? (
          <View style={styles.steps} testID="ws-steps">
            <StepLine step={step.step} notes={{
              boq: `${step.boqValue === undefined ? '' : `${formatShortMoney(step.boqValue)}, `}${plural(step.items, 'item', 'items')}`,
              material: plural(w.requests.count, 'request', 'requests'), site: `${step.fixedPct}% fixed`,
              billing: w.finance ? `${formatShortMoney(w.finance.billed)} billed` : undefined, handover: p?.completionDate ? formatDate(p.completionDate) : undefined,
            }} />
          </View>
        ) : null}
        <View style={styles.stats} testID="ws-summary">
          {statsOf(w).map((s) => (
            <Pressable key={s.key} onPress={() => go(s.key)} disabled={!has(s.key)} accessibilityRole={has(s.key) ? 'link' : undefined} style={({ pressed }) => [styles.stat, pressed && styles.pressed]} testID={`ws-stat-${s.key}`}>
              <View style={styles.statHead}><Icon name={s.icon} size={16} color={glass.indigo} /><Text style={styles.statLabel} numberOfLines={1}>{s.label}</Text></View>
              <Text style={styles.statValue} testID={s.testID}>{s.value}</Text>
              {s.pct === undefined ? null : <View style={styles.track}><View style={[styles.fill, { width: `${Math.max(0, Math.min(100, s.pct))}%` }]} /></View>}
              {s.notes.map(([text, value, testID]) => <Text key={text} style={styles.statNote}>{text}{value ? <Text testID={testID}>{value}</Text> : null}</Text>)}
            </Pressable>
          ))}
        </View>
        <Panel icon="bell" title="Needs attention" style={styles.cell} testID="ws-alerts">
          {alertsOf(w).length ? alertsOf(w).map((a) => (
            <Pressable key={a.text} onPress={() => go(a.key)} accessibilityRole="link" style={styles.alert} testID={`ws-alert-${a.key}`}>
              <Icon name="alert" size={16} color={colors.warning} /><Text style={styles.alertText}>{a.text}</Text><Icon name="chevronRight" size={16} color={glass.inkMuted} />
            </Pressable>
          )) : <Text style={styles.muted}>Nothing is waiting on this project.</Text>}
        </Panel>
        {w.finance ? (
          <Panel icon="rupee" title="Money" style={styles.cell} testID="ws-money">
            {([['Billed', w.finance.billed], ['Received', w.finance.received], ['Spent', w.finance.actualCost], ['Billed minus spent', w.finance.billed - w.finance.actualCost]] as [string, number][]).map(([label, v]) => (
              <View key={label} style={styles.moneyRow}><Text style={styles.moneyLabel}>{label}</Text><Text style={[styles.factValue, v < 0 && styles.minus]}>{formatMoney(v)}</Text></View>
            ))}
          </Panel>
        ) : null}
        <Panel icon="bell" title="Project notifications" action="All notifications" onAction={() => navigation.navigate('Notifications')} style={styles.cell} testID="ws-notifications">
          {notices?.items.length ? notices.items.map((x) => (
            <View key={x.id} style={styles.alert}>
              <Text style={[styles.alertText, !x.read && styles.unread]} numberOfLines={2}>{x.title}</Text><Text style={styles.figureLabel}>{formatDate(x.createdAt)}</Text>
            </View>
          )) : <Text style={styles.muted}>No notifications for this project.</Text>}
        </Panel>
        <Panel title="Project Details" style={styles.wide} testID="ws-details">
          <View style={styles.identity} testID="ws-info">
            {([['Client', brandName(w.project.clientName) || 'Not set'], ['Location', w.project.address || 'No address entered'], ['Project Manager', w.project.projectManager?.name || 'Not assigned'], ['Project Engineer', w.project.engineer?.name || 'Not assigned'],
              ['Start date', w.project.startDate ? formatDate(w.project.startDate) : 'Not set'], ['Expected completion', w.project.completionDate ? formatDate(w.project.completionDate) : 'Not set'],
              ...((w.project.workAreas ?? []).length ? [['Work areas', (w.project.workAreas ?? []).join(', ')]] : [])] as [string, string][]).map(([label, value]) => (
              <View key={label} style={styles.fact}><Text style={styles.figureLabel}>{label}</Text><Text style={styles.factValue}>{value}</Text></View>
            ))}
          </View>
          <View style={styles.menu}>
            <Button title="Site" icon="pin" variant="outline" onPress={() => navigation.navigate('SiteDetail', { projectId: id })} testID="ws-site" />
            <Button title="Plan" icon="calendar" variant="outline" onPress={() => navigation.navigate('ProjectMilestones', { id })} testID="ws-plan" />
            <Button title="Documents" icon="file" variant="outline" onPress={() => go('documents')} testID="ws-documents" />
            {manage ? <Button title="People" icon="users" variant="outline" onPress={() => navigation.navigate('ProjectTeam', { id })} testID="ws-people" /> : null}
            {manage ? <Button title="Edit Project" icon="edit" variant="outline" onPress={() => navigation.navigate('EditProject', { id })} testID="workspace-edit" /> : null}
            <Button title="Close Project" icon="check" variant="outline" onPress={() => navigation.navigate('ProjectClosing', { id })} testID="ws-closing" />
          </View>
        </Panel>
        {hasSidebar ? null : (
          <View style={styles.directory} testID="ws-menu">
            <Text style={styles.directoryTitle} accessibilityRole="header">Everything in this project</Text>
            {sections.filter((s) => s.items.some((i) => i.key !== 'overview')).map((s) => (
              <View key={s.key} style={styles.directoryGroup}>
                <Text style={styles.directoryLabel}>{s.label}</Text>
                {links([], s)}
              </View>
            ))}
          </View>
        )}
      </>);
    }
  };

  return (
    <AppScreen title={p ? brandName(p.name) : 'Project'} subtitle={p ? `${p.code} · ${brandName(p.clientName)}` : undefined} testID="project-workspace-screen"
      right={p ? <View style={styles.right}><StatusChip label={p.status === 'active' ? 'Active' : p.status.replace(/_/g, ' ')} tone={p.status === 'active' ? 'success' : 'neutral'} /><RemindMe about={brandName(p.name)} projectId={id} /></View> : undefined}>
      {!w && !error ? <View style={styles.loading} testID="ws-loading"><ActivityIndicator color={colors.primary} /><Text style={styles.muted}>Loading this project…</Text></View> : null}
      {error && !p ? (
        <View testID="ws-error">
          <ErrorState message={error} onRetry={reload} />
          <Button title="Back to all projects" variant="ghost" onPress={() => navigation.navigate('Projects')} style={styles.center} testID="ws-error-back" />
        </View>
      ) : null}
      {w && !p && !error ? <View testID="ws-error"><ErrorState message="This project's details could not be read. Please try again." onRetry={reload} /></View> : null}
      {error && p ? <View style={styles.stale}><ErrorBanner message={`${error} Showing what was loaded last.`} testID="ws-stale" /><Button title="Try again" variant="outline" onPress={reload} testID="ws-retry" /></View> : null}
      {w && p ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} accessibilityRole="tablist" testID="ws-tabs">
            {sections.filter((s) => s.items.length || s.key === 'team' || (s.key === 'finance' && w.finance)).map((s) => (
              <Pressable key={s.key} onPress={() => setTab(s.key)} accessibilityRole="tab" accessibilityState={{ selected: tab === s.key }} aria-selected={tab === s.key} style={[styles.tab, tab === s.key && styles.tabOn]} testID={`ws-tab-${s.key}`}>
                <Text style={[styles.tabText, tab === s.key && styles.tabTextOn]}>{s.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={styles.grid} testID={`ws-section-${tab}`}>{body(w)}</View>
        </>
      ) : null}
    </AppScreen>
  );
}

const card = { backgroundColor: colors.surface, borderWidth: 1, borderColor: glass.line, borderRadius: radius.md } as const;
const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  loading: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  center: { alignSelf: 'center' },
  stale: { gap: spacing.sm, alignItems: 'flex-start' },
  identity: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md, columnGap: spacing.lg },
  fact: { flexBasis: 150, flexGrow: 1, gap: 2 },
  factValue: { fontSize: type.body, fontWeight: '600', color: glass.ink },
  tabs: { gap: spacing.sm, paddingVertical: 2 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 13, borderRadius: radius.md, backgroundColor: '#E7EDF7' },
  tabOn: { backgroundColor: colors.primaryDark },
  tabText: { fontSize: 14.5, fontWeight: '600', color: colors.primaryDark },
  tabTextOn: { color: '#FFFFFF' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  wide: { flexBasis: '100%', flexGrow: 1 },
  cell: { flexBasis: 320, flexGrow: 1 },
  cta: { alignSelf: 'flex-start' },
  stats: { flexBasis: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stat: { ...card, flexBasis: 160, flexGrow: 1, padding: spacing.md, gap: 4 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statLabel: { flex: 1, fontSize: type.small, fontWeight: '600', color: glass.inkMuted },
  statValue: { fontSize: 22, fontWeight: '600', color: glass.ink },
  statNote: { fontSize: type.label, color: glass.inkMuted },
  track: { height: 6, borderRadius: 3, backgroundColor: glass.line, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.success },
  pressed: { backgroundColor: colors.primarySoft },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  figure: { minWidth: 120, flexGrow: 1 },
  figureValue: { fontSize: 18, fontWeight: '600', color: glass.ink },
  figureLabel: { fontSize: type.label, color: glass.inkMuted, marginTop: 2 },
  steps: { ...card, flexBasis: '100%', padding: spacing.md },
  moneyRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 9, borderBottomWidth: 1, borderColor: glass.line },
  moneyLabel: { fontSize: type.body, color: glass.ink },
  minus: { color: colors.danger },
  muted: { fontSize: 14, color: glass.inkMuted },
  alert: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch, borderBottomWidth: 1, borderColor: glass.line },
  alertText: { flex: 1, fontSize: 14, color: glass.ink },
  unread: { fontWeight: '700' },
  menu: { flexBasis: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  directory: { flexBasis: '100%', gap: spacing.md, marginTop: spacing.sm },
  directoryTitle: { fontSize: type.heading, fontWeight: '700', color: glass.ink },
  directoryGroup: { gap: spacing.sm },
  directoryLabel: { fontSize: type.small, fontWeight: '700', color: glass.inkMuted },
  menuItem: { ...card, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touch + 4, paddingHorizontal: 12, flexBasis: 240, flexGrow: 1 },
  menuText: { flex: 1, fontSize: 14, fontWeight: '600', color: glass.ink },
});
