import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { projectSections } from '../../../navigation/projectNav';
import { PROJECT_MENU } from '../../../navigation/menu';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canSeeApprovals, PERMS } from '../../../shared/permissions';
import { breakpoints, colors, spacing } from '../../../shared/designSystem';
import { brandName, formatDate, formatMoney, formatNumber as n, formatShortMoney } from '../../../shared/format';
import { cached } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ErrorState } from '../../../shared/ui/ErrorState';
import type { IconName } from '../../../shared/ui/Icon';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Lines, List, Panel, QuickLinks, Row, useWide, type Fact } from '../../../shared/ui/page';
import { approvalApi, type PendingApproval } from '../../approval/api/approvalApi';
import { askedTitle, statusOf } from '../../approval/words';
import { progressApi, StepLine, type ProjectStep } from '../../dashboard/components/ProjectProgress';
import { useData } from '../../inventory/ui';
import { notificationApi } from '../../notification/api/notificationApi';
import { dayText } from '../../reminder/when';
import { projectApi } from '../api/projectApi';
import type { ProjectWorkspace } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectWorkspace'>;
type Action = { title: string; icon: IconName; testID: string; onPress: () => void };

const plural = (count: number, one: string, many = `${one}s`) => `${n(count)} ${count === 1 ? one : many}`;
const LABEL = new Map(Object.values(PROJECT_MENU).flat());
const LINKS = ['boq', 'requests', 'store', 'challans', 'execution', 'testing', 'billing', 'costing', 'reports'];
const PHONE_LINKS = ['boq', 'requests', 'store', 'challans', 'tools'];
const PHONE_MORE = ['execution', 'testing', 'billing', 'costing', 'documents'];
// short: a long project name leaves less room beside the title.
const label = (key: string, short: boolean) => (key === 'store' && short ? 'Store' : key === 'costing' && short ? 'Cost' : key === 'billing' ? 'Bills' : key === 'boq' ? 'BOQ' : key === 'variations' ? 'Changes To The BOQ' : LABEL.get(key) ?? key);

// What needs attention on this project, each line opening the page where it is handled.
function alertsOf(w: ProjectWorkspace): [key: string, label: string, count: number][] {
  const a = w.alerts;
  const all: [string, string, number][] = [
    ['approvals', 'Waiting for approval', a.pendingApprovals], ['products', 'BOQ items with material still to come', a.requestsToFulfil], ['receiving', 'Deliveries on the way', a.lotsOnTheWay],
    ['challans', 'Challans to check', a.challansToConfirm], ['boq', 'Items over the BOQ quantity', a.itemsOverBoq], ['measurement', 'Measurement sheets to be signed', a.measurementAwaitingClient],
  ];
  return all.filter(([, , count]) => count > 0);
}

// Every other figure the server counts for this project, opened with one button.
function Figures({ w }: { w: ProjectWorkspace }) {
  const f = w.finance;
  const cards: [string, (Fact | false | undefined)[]][] = [
    ['BOQ', [{ label: 'BOQs', value: n(w.boq.boqs) }, { label: 'Items', value: n(w.boq.lines) }, { label: 'Changes approved', value: n(w.boq.variationsApproved) }, { label: 'Changes waiting', value: n(w.boq.variationsPending) }, { label: 'Items fully fixed', value: n(w.boq.linesInstalled) }]],
    ['Requests', [{ label: 'All', value: <Text style={styles.value} testID="ws-mr-total">{n(w.requests.count)}</Text> }, { label: 'Waiting', value: n(w.requests.pendingApproval) }, { label: 'Approved', value: n(w.requests.approved) }, { label: 'Partly approved', value: n(w.requests.partiallyApproved) }, { label: 'Rejected', value: n(w.requests.rejected) }, { label: 'Items still to come', value: n(w.requests.linesPendingFulfilment) }]],
    ['Orders', [{ label: 'All', value: <Text style={styles.value} testID="ws-po-total">{n(w.purchase.count)}</Text> }, { label: 'Waiting', value: n(w.purchase.pendingApproval) }, { label: 'Quantity ordered', value: n(w.purchase.orderedQty) }, { label: 'Quantity received', value: n(w.purchase.receivedQty) }, { label: 'Still to come', value: n(w.purchase.pendingDeliveryQty) },
      w.purchase.value && { label: 'Order value', value: formatMoney(w.purchase.value.total), testID: 'ws-po-value' }]],
    ['Project Store', [{ label: 'Quantity received', value: n(w.store.received) }, { label: 'Bought nearby', value: n(w.store.localPurchased) }, { label: 'Given for work', value: n(w.store.installed) }, { label: 'Sent back', value: n(w.store.returned) }, { label: 'Damaged', value: n(w.store.damaged) }, { label: 'Quantity in store', value: <Text style={styles.value} testID="ws-store-available">{n(w.store.atSite)}</Text> }]],
    ['Challans', [{ label: 'All', value: n(w.challans.active) }, { label: 'To check', value: n(w.challans.toConfirm) }, { label: 'To come back', value: n(w.challans.returnableIssues) }, { label: 'Returns going on', value: n(w.challans.returnsOpen) }]],
    ['Site Work', [{ label: 'Work fixed', value: <Text style={styles.value} testID="ws-progress">{w.execution.progressPct}%</Text> }, { label: 'Items fixed', value: `${n(w.execution.linesInstalled)} of ${n(w.execution.lines)}` }, { label: 'People at site now', value: n(w.execution.peopleOnSiteNow) }, { label: 'Contractor orders', value: n(w.execution.subcontractOrders) }, { label: 'Measurement sheets', value: `${n(w.execution.measurementApproved)} of ${n(w.execution.measurementSheets)} approved` }]],
    ['Testing', w.testing ? [{ label: 'Tests', value: n(w.testing.count) }, { label: 'Passed', value: n(w.testing.passed) }, { label: 'Failed', value: n(w.testing.failed) }, { label: 'Still to do', value: n(w.testing.pending) }] : []],
    ['Project Money', f ? [{ label: 'BOQ value', value: formatMoney(f.tenderValue) }, { label: 'Changes approved', value: formatMoney(f.approvedVariationValue) }, { label: 'Value with changes', value: formatMoney(f.revisedContractValue), testID: 'ws-contract' }, { label: 'Still to come from client', value: formatMoney(f.outstanding) }, { label: 'Planned cost', value: formatMoney(f.estimatedCost) }, { label: 'Cost already ordered', value: formatMoney(f.committedCost) }, { label: 'Planned profit', value: `${formatMoney(f.estimatedProfit)}${f.estimatedProfitPct == null ? '' : ` (${f.estimatedProfitPct}%)`}` }] : []],
  ];
  return (
    <Row testID="ws-more-figures">
      {cards.map(([title, items]) => {
        const shown = items.filter((i): i is Fact => Boolean(i));
        return shown.length ? <Panel key={title} title={title} style={styles.cell}><Lines items={shown} /></Panel> : null;
      })}
    </Row>
  );
}

// The project's own page: which step it is on, what waits for approval, its material and money, and the way to its pages.
// Every figure comes from this project's records; money appears only when the server sent it.
export function ProjectWorkspaceScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const phone = !useWide(600);
  // A wide web window has all pages of the project in the sidebar; everywhere else they are listed here.
  const hasSidebar = useWide(breakpoints.desktop) && Platform.OS === 'web';
  const [figures, setFigures] = useState(false);
  const { data: w, error, reload } = useData(useCallback(() => projectApi.workspace(id), [id]), { saved: true });
  const { data: notices } = useData(useCallback(() => notificationApi.list(id), [id]));
  const [step, setStep] = useState<ProjectStep | null>(null);
  const [asked, setAsked] = useState<PendingApproval[]>([]);
  const seesApprovals = canSeeApprovals(user);
  useEffect(() => { cached(() => progressApi.list(), (r) => setStep((Array.isArray(r) ? r : []).find((x) => x.id === id) ?? null)).catch(() => undefined); }, [id]);
  useEffect(() => {
    if (seesApprovals) Promise.all([approvalApi.pending(id), approvalApi.completed(id)]).then((all) => setAsked(all.flat().filter((a) => a?.id).slice(0, phone ? 3 : 4))).catch(() => undefined);
  }, [id, seesApprovals, phone]);

  const items = projectSections(user).flatMap((s) => s.items).filter((i) => i.key !== 'overview');
  const has = (key: string) => items.some((i) => i.key === key);
  const go = (key: string) => { const i = items.find((x) => x.key === key); if (i) (navigation.navigate as (name: string, params: object) => void)(i.route, i.params(id)); };
  const p = w?.project?.id ? w.project : null;
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const linkKeys = (phone ? PHONE_LINKS : LINKS).filter(has);
  const link = (key: string) => (has(key) ? () => go(key) : undefined);

  const details: Action[] = [
    ...(manage ? [{ title: 'People', icon: 'users' as const, testID: 'ws-people', onPress: () => navigation.navigate('ProjectTeam', { id }) }] : []),
    { title: 'Plan', icon: 'clipboard', testID: 'ws-plan', onPress: () => navigation.navigate('ProjectMilestones', { id }) },
    ...(phone ? [] : [{ title: 'Documents', icon: 'receipt' as const, testID: 'ws-documents', onPress: () => go('documents') }]),
    ...(manage ? [{ title: 'Edit Project', icon: 'sliders' as const, testID: 'workspace-edit', onPress: () => navigation.navigate('EditProject', { id }) }] : []),
    { title: 'Close Project', icon: 'check', testID: 'ws-closing', onPress: () => navigation.navigate('ProjectClosing', { id }) },
  ];
  const pageButton = (key: string): Action => ({ title: label(key, false), icon: items.find((i) => i.key === key)?.icon ?? 'file', testID: `ws-menu-${key}`, onPress: () => go(key) });
  const rest = items.map((i) => i.key).filter((k) => !linkKeys.includes(k) && !(phone ? PHONE_MORE : ['documents']).includes(k));
  const buttons = (all: Action[], plain = phone) => (
    <View style={styles.buttons}>
      {all.map((a) => <Button key={a.testID} title={a.title} icon={plain ? undefined : a.icon} variant="outline" onPress={a.onPress} style={plain ? styles.half : styles.wideButton} testID={a.testID} />)}
    </View>
  );

  const approvals = asked.length ? asked.map((a) => ({ key: a.id, title: askedTitle(a), status: a.status }))
    : step?.approval ? [{ key: step.approval.number, title: step.approval.number, status: step.approval.status }] : [];
  const chip = (status: string) => { const [text, tone] = statusOf(status); return <StatusChip label={text} tone={tone} />; };

  const body = (w: ProjectWorkspace, project: ProjectWorkspace['project']) => {
    const f = w.finance;
    const stepCard = step ? (
      <Panel testID="ws-steps">
        <StepLine step={step.step} notes={{
          boq: `${step.boqValue === undefined ? '' : `${formatShortMoney(step.boqValue)}, `}${plural(step.items, 'item')}`,
          material: plural(w.requests.count, 'request'), site: `${step.fixedPct}% fixed`,
          billing: f ? `${formatShortMoney(f.billed)} billed` : undefined, handover: project.completionDate ? formatDate(project.completionDate) : undefined,
        }} />
      </Panel>
    ) : null;
    const material: Fact[] = [
      { label: 'Requests open', value: n(w.requests.pendingApproval + w.requests.approved + w.requests.sentBack), onPress: link('requests'), testID: 'ws-stat-requests' },
      { label: 'Late', value: w.alerts.lotsOverdue ? plural(w.alerts.lotsOverdue, 'delivery', 'deliveries') : 'Nothing late', bad: w.alerts.lotsOverdue > 0, onPress: link('receiving') },
      ...(w.store.itemsAtSite === undefined ? [] : [{ label: 'In project store', value: plural(w.store.itemsAtSite, 'Item'), onPress: link('store') }]),
      { label: 'Going to main store', value: w.alerts.returnsOpen ? plural(w.alerts.returnsOpen, 'return') : 'Nothing', onPress: link('returns') },
    ];
    const cards = (
      <Row testID="ws-summary">
        {phone ? null : (
          <Panel title="Approval Status" style={styles.cell} testID="ws-approvals">
            {approvals.length ? <Lines items={approvals.map((a) => ({ label: a.title, value: chip(a.status), onPress: link('approvals') }))} /> : <Text style={styles.muted}>Nothing sent for approval.</Text>}
          </Panel>
        )}
        <Panel title="Material" style={styles.cell} testID="ws-material"><Lines items={material} /></Panel>
        {f ? (
          <Panel title="Money" style={styles.cell} testID="ws-money">
            <Lines items={([['Billed', f.billed], ['Received', f.received], ['Spent', f.actualCost], ['Billed minus spent', f.billed - f.actualCost]] as [string, number][]).map(([text, v]) => ({ label: text, value: formatShortMoney(v), bad: v < 0 }))} />
          </Panel>
        ) : null}
      </Row>
    );
    const attention = alertsOf(w).filter(([key]) => has(key));
    return (
      <>
        {stepCard}
        {phone ? (
          <>
            <List title="Approval Status" items={approvals.map((a) => { const [title = '', ...sub] = a.title.split(', '); return { key: a.key, title, sub: sub.join(', '), right: chip(a.status), onPress: link('approvals') }; })} empty="Nothing sent for approval." testID="ws-approvals" />
            <Text style={styles.h2} accessibilityRole="header">More</Text>
            {buttons([...PHONE_MORE.filter(has).map(pageButton), ...details])}
            {cards}
          </>
        ) : (
          <>
            {cards}
            <Panel title="Project Details" testID="ws-details">{buttons(details)}</Panel>
          </>
        )}
        {hasSidebar ? null : <Panel title="Other Pages Of This Project" testID="ws-menu">{buttons(rest.map(pageButton))}</Panel>}
        <Row>
          {attention.length ? <Panel title="Needs Attention" style={styles.cell} testID="ws-alerts"><Lines items={attention.map(([key, text, count]) => ({ label: text, value: n(count), onPress: () => go(key), testID: `ws-alert-${key}` }))} /></Panel> : null}
          <Panel title="About This Project" style={styles.cell} testID="ws-info" right={<Button title="Site" icon="pin" variant="outline" onPress={() => navigation.navigate('SiteDetail', { projectId: id })} testID="ws-site" />}>
            <Lines items={[{ label: 'Client', value: brandName(project.clientName) || 'Not set' }, { label: 'Address', value: project.address || 'Not set' }, { label: 'Project Manager', value: project.projectManager?.name || 'Not chosen' }, { label: 'Engineer', value: project.engineer?.name || 'Not chosen' },
              { label: 'Start', value: project.startDate ? formatDate(project.startDate) : 'Not set' }, { label: 'Finish', value: project.completionDate ? formatDate(project.completionDate) : 'Not set' },
              ...(project.workAreas?.length ? [{ label: 'Floors Or Areas', value: project.workAreas.join(', ') }] : []), ...(project.status === 'active' ? [] : [{ label: 'Status', value: brandName(project.status) }])]} />
          </Panel>
          {notices?.items.length ? <Panel title="Messages" style={styles.cell} testID="ws-notifications" right={<Button title="See All" variant="ghost" onPress={() => navigation.navigate('Notifications')} />}><Lines items={notices.items.map((x) => ({ label: x.title, value: dayText(x.createdAt) }))} /></Panel> : null}
        </Row>
        <Button title={figures ? 'Hide All Figures' : 'See All Figures'} icon="chart" variant="outline" onPress={() => setFigures((x) => !x)} style={styles.start} testID="ws-figures" />
        {figures ? <Figures w={w} /> : null}
      </>
    );
  };

  return (
    <AppScreen title={p ? brandName(p.name) : 'Project'} testID="project-workspace-screen"
      links={p ? <QuickLinks items={linkKeys.map((key) => ({ label: label(key, phone || brandName(p.name).length > 14), onPress: () => go(key), testID: `ws-menu-${key}` }))} label="Pages of this project" /> : undefined}>
      {!w && !error ? <View style={styles.loading} testID="ws-loading"><ActivityIndicator color={colors.primary} /><Text style={styles.muted}>Opening this project</Text></View> : null}
      {error && !p ? (
        <View testID="ws-error">
          <ErrorState message={error} onRetry={reload} />
          <Button title="Back To All Projects" variant="ghost" onPress={() => navigation.navigate('Projects')} style={styles.center} testID="ws-error-back" />
        </View>
      ) : null}
      {w && !p && !error ? <View testID="ws-error"><ErrorState message="This project's details could not be read. Please try again." onRetry={reload} /></View> : null}
      {error && p ? <View style={styles.stale}><ErrorBanner message={`${error} Showing what was loaded last.`} testID="ws-stale" /><Button title="Try again" variant="outline" onPress={reload} testID="ws-retry" /></View> : null}
      {w && p ? body(w, p) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  center: { alignSelf: 'center' },
  start: { alignSelf: 'flex-start' },
  stale: { gap: spacing.sm, alignItems: 'flex-start' },
  cell: { flexBasis: 300, flexGrow: 1 },
  h2: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text },
  value: { fontSize: 15, fontWeight: '600', color: colors.text },
  muted: { fontSize: 15, color: colors.textMuted },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  wideButton: { flexGrow: 1, flexBasis: 170, minHeight: 50 },
  half: { flexGrow: 1, flexBasis: '45%', minHeight: 54, paddingHorizontal: 8 },
});
