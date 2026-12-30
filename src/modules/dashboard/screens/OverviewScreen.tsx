import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { routeForLink } from '../../../navigation/routeForLink';
import { ApiError } from '../../../shared/api/apiClient';
import { canSeeCosting } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { brandName, formatDateTime } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, List, Panel, Row, Stat, Two, useWide } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { overviewApi, type Company, type CompanyMonth, type Overview, type OverviewProject } from '../api/overviewApi';
import { short } from '../../costing/costingApi';
import { BarRows, CHART, Legend, MonthBars } from '../components/charts';
import { ItemsToWatch } from '../components/ItemsToWatch';
import { RoleDashboard } from '../components/RoleDashboard';

type Props = NativeStackScreenProps<RootStackParamList, 'Overview'>;
type ProjectRow = OverviewProject & { billed?: number; spent?: number };

const BILLED_SPENT = [{ label: 'Billed', color: CHART.billed }, { label: 'Spent', color: CHART.spent }];
const monthName = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString('en-IN', { month: 'short' });
// "+3.8 L" and "-2.6 L": the plus is written too, so the two are told apart without colour.
const plusMinus = (n: number) => `${n > 0 ? '+' : ''}${short(n).replace('₹', '')}`;
const lakh = (n: number) => (n ? (n / 1e5).toFixed(1) : '0');
const billedOf = (m: CompanyMonth) => m.billed ?? m.revenue;
const spentOf = (m: CompanyMonth) => m.purchases + m.expenses + m.subcontract + m.employee;

const money = (key: 'boqValue' | 'billed' | 'spent' | 'localPurchaseValue', label: string): Column<ProjectRow> => ({ key, label, width: 95, align: 'right', render: (r) => (r[key] === undefined ? '' : short(r[key])), csv: (r) => r[key] ?? '', sort: (r) => r[key] ?? 0 });
const COLS: Column<ProjectRow>[] = [
  { key: 'name', label: 'Project', width: 190, render: (r) => <Two title={brandName(r.name)} />, csv: (r) => brandName(r.name), sort: (r) => r.name },
  money('boqValue', 'BOQ'), money('billed', 'Billed'), money('spent', 'Spent'),
  { key: 'fixed', label: 'Fixed', width: 70, align: 'right', render: (r) => `${r.installedPct}%`, csv: (r) => r.installedPct, sort: (r) => r.installedPct },
  { key: 'open', label: 'Open Requests', width: 85, align: 'right', render: (r) => r.openRequests, sort: (r) => r.openRequests },
  { key: 'way', label: 'On The Way', width: 110, align: 'right', render: (r) => `${r.lotsInTransit}${r.lotsOverdue ? `, ${r.lotsOverdue} late` : ''}`, csv: (r) => r.lotsInTransit, sort: (r) => r.lotsInTransit },
  { key: 'over', label: 'Over BOQ', width: 90, align: 'right', render: (r) => r.itemsOverBoq, sort: (r) => r.itemsOverBoq },
  money('localPurchaseValue', 'Local Buys'),
];

export function OverviewScreen({ navigation }: Props) {
  const { user } = useAuth();
  const wide = useWide(1100);
  const [data, setData] = useState<Overview | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setData(await overviewApi.get());
      overviewApi.company().then(setCompany).catch(() => setCompany(null));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const go = navigation.navigate as (n: string, p?: object) => void;
  const open = (link: string) => { const t = routeForLink(link, user); if (t) go(t.name, t.params); };
  const costs = company?.costComparison ?? [];
  const rows: ProjectRow[] = (data?.projectRows ?? []).map((r) => { const c = costs.find((x) => x.id === r.id); return { ...r, billed: c?.billed, spent: c?.actual }; });
  const watch = [...rows].sort((a, b) => b.itemsOverBoq - a.itemsOverBoq || b.itemsPending - a.itemsPending)[0];
  const m = data?.material;
  const k = company?.cards;

  return (
    <AppScreen title="Analysis" help={wide ? undefined : 'Money billed and spent in each project'} onBack={() => navigation.navigate('Dashboard')} testID="overview-screen">
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!data && !error ? <Skeleton kind="record" /> : null}
      {company ? (
        <View style={wide ? styles.pair : styles.stack} testID="company-block">
          <Panel title={wide ? 'Billed And Spent By Project' : 'Billed And Spent'} right={wide ? <Legend items={BILLED_SPENT} /> : undefined} style={wide ? styles.half : undefined}>
            {wide ? null : <Legend items={BILLED_SPENT} />}
            {costs.length ? (
              <BarRows testID="co-compare" rows={costs.map((p) => ({
                key: p.id, label: brandName(p.name), right: plusMinus(p.billed - p.actual), bad: p.billed < p.actual, testID: `co-project-${p.code}`,
                onPress: () => (canSeeCosting(user) ? navigation.navigate('ProjectCost', { id: p.id }) : navigation.navigate('ProjectDetail', { id: p.id })),
                bars: [{ name: 'billed', value: p.billed, color: CHART.billed }, { name: 'spent', value: p.actual, color: CHART.spent }],
              }))} />
            ) : <Text style={styles.muted}>No open project yet.</Text>}
          </Panel>
          {!wide && watch ? <ItemsToWatch key={watch.id} projects={rows} start={watch.id} /> : null}
          <Panel title="Billed And Spent By Month, In Lakh" right={wide ? <Legend items={BILLED_SPENT} /> : undefined} style={wide ? styles.half : undefined}>
            {wide ? null : <Legend items={BILLED_SPENT} />}
            <MonthBars testID="co-chart" format={lakh} months={company.months.map((x) => ({ key: x.month, label: monthName(x.month), bars: [{ name: 'spent', value: spentOf(x), color: CHART.spent }, { name: 'billed', value: billedOf(x), color: CHART.billed }] }))} />
            <Text style={styles.muted}>Purchase orders are counted in the month they are made{company.months.some((x) => x.billed === undefined) ? '. Billed is with GST' : ''}.</Text>
          </Panel>
        </View>
      ) : null}
      {wide && watch ? <ItemsToWatch key={watch.id} projects={rows} start={watch.id} /> : null}
      {data && m ? (
        <>
          {data.attention.length
            ? <List title="Needs Attention" items={data.attention.map((a, i) => ({ key: String(i), title: a.title, right: <Text style={styles.link}>Open</Text>, onPress: () => open(a.link), testID: `attention-${i}` }))} />
            : <Panel title="Needs Attention"><Text style={styles.muted} testID="attention-none">Nothing needs attention now.</Text></Panel>}
          <Text style={styles.h2} accessibilityRole="header">All Projects</Text>
          <DataTable columns={COLS} rows={rows} keyOf={(r) => r.id} testID="ov-projects" rowTestID={(r) => `ov-row-${r.code}`} onRowPress={(r) => navigation.navigate('ProjectDetail', { id: r.id })} exportName="Analysis" empty="No open project yet."
            phoneRow={(r) => ({ title: brandName(r.name), sub: `BOQ ${short(r.boqValue)}, ${r.installedPct}% fixed${r.lotsOverdue ? `, ${r.lotsOverdue} late` : ''}` })} />
          <Row>
            <Stat label="Open Projects" value={String(data.projects.active)} sub={data.projects.closing ? `${data.projects.closing} closing` : undefined} testID="kpi-projects" />
            <Stat label="BOQ Value" value={short(data.totals.boqValue)} sub="open projects" testID="kpi-boq" />
            <Stat label="Material Fixed" value={short(data.totals.installedValue)} sub={`${short(data.totals.suppliedValue)} supplied`} testID="kpi-installed" />
            <Stat label="Bought This Month" value={short(data.month.purchaseValue + data.month.localPurchaseValue)} sub={`${data.month.purchaseOrders} purchase orders, ${data.month.localPurchases} local`} testID="kpi-month" />
          </Row>
          <View style={wide ? styles.pair : styles.stack}>
            <Panel title="Material Now" style={wide ? styles.half : undefined}>
              <Lines items={[
                { label: 'Requests waiting for a purchase order', value: m.requestsAwaitingPo, testID: 'kpi-awaiting' },
                { label: 'Requests over the BOQ', value: m.requestsOverBoq, bad: m.requestsOverBoq > 0, testID: 'kpi-overboq' },
                { label: 'Deliveries late by 2 days or more', value: `${m.lotsLate} of ${m.lotsInTransit}`, bad: m.lotsLate > 0, testID: 'kpi-late' },
                { label: 'Returns to receive', value: m.returnsPending, testID: 'kpi-returns' },
                { label: 'Stock found short in 30 days', value: short(m.stockShortValue30d), bad: m.stockShortValue30d > 0, testID: 'kpi-short' },
              ]} />
            </Panel>
            {k ? (
              <Panel title={company?.scope === 'company' ? 'Company Till Today' : 'My Projects Till Today'} style={wide ? styles.half : undefined}>
                <Lines items={[
                  { label: 'Projects', sub: `${k.projects.active} open, ${k.projects.closed} closed`, value: k.projects.total, testID: 'co-projects' },
                  { label: 'Clients', value: k.clients, testID: 'co-clients' },
                  ...(k.employees == null ? [] : [{ label: 'People', value: k.employees, testID: 'co-employees' }]),
                  ...(k.subcontractors == null ? [] : [{ label: 'Contractors', sub: `${k.pendingSubBills.count} bills to pay, ${short(k.pendingSubBills.amount)}`, value: k.subcontractors, testID: 'co-subcontractors' }]),
                  { label: 'Billed, with GST', value: short(k.revenue), testID: 'co-revenue' },
                  { label: 'Spent on projects', sub: `${short(k.projectExpenses)} of it by vouchers`, value: short(k.cost), testID: 'co-cost' },
                  ...(k.companyExpenses == null ? [] : [{ label: 'Office expenses', value: short(k.companyExpenses), testID: 'co-office' }]),
                  ...(k.purchases ? [{ label: 'Ordered by purchase orders', value: short(k.purchases.total), testID: 'co-purchases' }] : []),
                  ...(k.vouchers ? [{ label: 'Vouchers', sub: `${k.vouchers.count} vouchers`, value: short(k.vouchers.value), testID: 'co-vouchers' }] : []),
                  ...(k.approvals ? [{ label: 'Waiting for approval', sub: `${k.approvals.approved} approved, ${k.approvals.rejected} rejected, ${k.approvals.sentBack} sent back`, value: k.approvals.pending, testID: 'co-approvals' }] : []),
                  { label: k.profit >= 0 ? 'Profit' : 'Loss', value: short(Math.abs(k.profit)), bad: k.profit < 0, testID: 'co-profit' },
                ]} />
              </Panel>
            ) : null}
          </View>
          {company ? (
            <>
              <Text style={styles.h2} accessibilityRole="header">Last Six Months</Text>
              <DataTable testID="co-months" rows={[...company.months].reverse()} keyOf={(x) => x.month} phoneRow={(x) => ({ title: monthName(x.month), sub: `Purchases ${short(x.purchases)}, expenses ${short(x.expenses)}, contractors ${short(x.subcontract)}, own team ${short(x.employee)}. Stock in ${short(x.stockIn)}, out ${short(x.stockOut)}`, right: <Text style={styles.link}>{short(billedOf(x))}</Text> })} columns={[
                { key: 'month', label: 'Month', width: 90, render: (x) => monthName(x.month) },
                ...([['Billed', billedOf], ['Purchases', (x) => x.purchases], ['Expenses', (x) => x.expenses], ['Contractors', (x) => x.subcontract], ['Own Team', (x) => x.employee], ['Stock In', (x) => x.stockIn], ['Stock Out', (x) => x.stockOut]] as [string, (x: CompanyMonth) => number][])
                  .map(([label, f]): Column<CompanyMonth> => ({ key: label, label, width: 105, align: 'right', render: (x) => short(f(x)), csv: f })),
              ]} />
            </>
          ) : null}
          <Text style={styles.muted}>Updated {formatDateTime(data.asOf)}</Text>
        </>
      ) : null}
      <RoleDashboard onDrill={(t) => { if (navigation.getState()?.routeNames.includes(t.screen as keyof RootStackParamList)) go(t.screen, t.params); }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: 16, alignItems: 'stretch' },
  stack: { gap: 14 },
  half: { flex: 1 },
  h2: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: 6 },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  link: { fontSize: 15, fontWeight: '600', color: colors.primary },
});
