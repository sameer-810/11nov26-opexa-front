import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, Board, BoardCard, Lines, Panel, Row, Tabs, useWide, type BoardColumn, type Fact } from '../../../shared/ui/page';
import { allCame, dayMonth, isLate, lastCame, plural, rupees, toCome, whereIsIt } from '../../purchaseOrder/where';
import { purchaseOrderApi } from '../../purchaseOrder/api/purchaseOrderApi';
import type { PurchaseOrder } from '../../purchaseOrder/types';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import type { Requisition } from '../../requisition/types';
import { procurementApi } from '../api/procurementApi';
import { PickFirst, requestsToBuy } from '../components/PickFirst';
import type { PriceVariance, Rfq } from '../types';
import { callSupplier, Loading, rfqsWithNames, styles, useLoad } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Procurement'>;
const VAR_COLS: Column<PriceVariance>[] = [
  { key: 'material', label: 'Item', width: 220, render: (r) => r.description, sort: (r) => r.description },
  { key: 'po', label: 'Order', width: 100, render: (r) => r.poNumber, sort: (r) => r.poNumber },
  { key: 'date', label: 'Date', width: 110, render: (r) => formatDate(r.date), sort: (r) => r.date },
  { key: 'vendor', label: 'Supplier', width: 160, render: (r) => r.vendorName ?? '', sort: (r) => r.vendorName ?? '' },
  { key: 'now', label: 'Rate', width: 110, align: 'right', render: (r) => rupees(r.perUnit), sort: (r) => r.perUnit },
  { key: 'prev', label: 'Rate Before', width: 180, align: 'right', render: (r) => `${rupees(r.previousPerUnit)} in ${r.previousPoNumber}`, sort: (r) => r.previousPerUnit },
  { key: 'pct', label: 'Change', width: 90, align: 'right', render: (r) => (r.differencePct == null ? '' : `${r.differencePct > 0 ? '+' : ''}${r.differencePct}%`), sort: (r) => r.differencePct ?? 0, textStyle: (r) => ({ color: r.difference > 0 ? '#B42318' : '#15803D', fontWeight: '600' }) },
];
const RANGES = [{ value: '', label: 'All Time' }, { value: '30', label: '30 Days' }, { value: '90', label: '90 Days' }, { value: '365', label: '12 Months' }];
const SHOW = 5; // cards in one column; the rest open in their own list
const open = (r: Requisition) => r.lines.filter((l) => (l.toOrder ?? 0) > 0);
const itemsOf = (names: string[]) => (names.length > 2 ? [names[0], plural(names.length - 1, 'More Item')] : names);

export function ProcurementDashboardScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId; // project workspace: this project's purchasing only
  const wide = useWide(900);
  const [range, setRange] = useState('');
  const [tab, setTab] = useState('buy');
  const [asBoard, setAsBoard] = useState(false); // the stages open as one sheet; the board is the other view
  const boardFetch = useCallback(async () => {
    const asked = requisitionApi.list({ projectId });
    const [requests, rfqs, orders] = await Promise.all([asked, rfqsWithNames({}, asked), purchaseOrderApi.list(projectId ? { projectId } : undefined)]);
    return { requests, rfqs: rfqs.filter((q) => !projectId || q.projectId === projectId), orders };
  }, [projectId]);
  const { data: board, error, reload } = useLoad(boardFetch);
  const figures = useCallback(() => procurementApi.dashboard({ ...(range ? { from: new Date(Date.now() - Number(range) * 86400000).toISOString() } : {}), projectId }), [range, projectId]);
  const { data, error: figuresError, reload: reloadFigures } = useLoad(figures);
  const s = data?.sections;
  const k = data?.kpis;
  const go = (name: 'Rfqs' | 'FollowUps' | 'SupplierInvoices' | 'PendingQuantities' | 'Approvals' | 'PurchaseOrders' | 'Requisitions') => () => navigation.navigate(name);
  const openOrder = (o: PurchaseOrder) => () => navigation.navigate('PurchaseOrderDetail', { id: o.id });
  const site = (name?: string | null) => (projectId ? undefined : name ?? undefined);

  const asking = board?.rfqs.filter((q) => q.status === 'draft' || q.status === 'sent') ?? [];
  const toBuy = board?.requests.filter((r) => r.status === 'open' && open(r).length && !asking.some((q) => q.requisitionId === r.id)) ?? [];
  const live = board?.orders.filter((o) => o.status === 'issued') ?? [];
  const coming = live.filter((o) => !allCame(o)).sort((a, b) => Number(isLate(b)) - Number(isLate(a)) || (a.expectedDate ?? '9').localeCompare(b.expectedDate ?? '9'));
  const done = live.filter(allCame).sort((a, b) => (lastCame(b) ?? '').localeCompare(lastCame(a) ?? ''));
  const late = coming.filter(isLate);

  const requestCard = (r: Requisition, i: number) => {
    const lines = open(r);
    return <BoardCard key={r.id} title={r.number} line={site(r.projectName)} sub={`${plural(lines.length, 'Item')} To Buy`} detail={itemsOf(lines.map((l) => `${l.description}, ${formatNumber(l.toOrder ?? 0)} ${l.unit}`))}
      action="Order Now" primary={i === 0} onAction={() => navigation.navigate('NewPurchaseOrder', { requisitionId: r.id })} onPress={() => navigation.navigate('RequisitionDetail', { id: r.id })} testID={`buy-${r.number}`} />;
  };
  const quoteCard = (q: Rfq) => {
    const got = q.quotedCount ?? 0;
    const compare = got > 0;
    return <BoardCard key={q.id} title={q.requisitionNumber ?? q.number} line={site(q.projectName)}
      sub={q.status === 'draft' ? `${plural(q.lines.length, 'Item')}, not sent yet` : `${plural(q.lines.length, 'Item')}, ${got} of ${q.suppliers.length} quotes in`} detail={itemsOf(q.lines.map((l) => `${l.description}, ${formatNumber(l.qty)} ${l.unit}`))}
      action={compare ? (wide ? 'Compare' : 'Compare Quotes') : 'Open'} onAction={() => (compare ? navigation.navigate('RfqComparison', { id: q.id }) : navigation.navigate('RfqDetail', { id: q.id }))} onPress={() => navigation.navigate('RfqDetail', { id: q.id })} testID={`quotes-${q.number}`} />;
  };
  const orderCard = (o: PurchaseOrder) => {
    const at = whereIsIt(o);
    const phone = o.vendor?.phone;
    return <BoardCard key={o.id} title={o.number} line={site(o.projectName)} sub={o.vendor?.name} detail={[...itemsOf(o.lines.filter((l) => toCome(l) > 0).map((l) => `${l.description}, ${formatNumber(toCome(l))} ${l.unit}`)), ...(at.bad ? [] : [at.text])]} bad={at.bad ? at.text.replace(/\b[dl]/g, (c) => c.toUpperCase()) : undefined}
      action={at.bad && phone ? 'Call Supplier' : 'Open'} icon={at.bad && phone ? 'phone' : undefined} onAction={at.bad && phone ? () => callSupplier(phone) : openOrder(o)} onPress={openOrder(o)} testID={`coming-${o.number}`} />;
  };
  const lateCard = (o: PurchaseOrder) => {
    const phone = o.vendor?.phone;
    return <BoardCard key={o.id} title={[o.number, o.vendor?.name].filter(Boolean).join(', ')} line={site(o.projectName)} bad={[o.lines.find((l) => toCome(l) > 0)?.description, whereIsIt(o).text].filter(Boolean).join(', ')}
      action={phone ? 'Call Supplier' : 'Open'} icon={phone ? 'phone' : undefined} onAction={phone ? () => callSupplier(phone) : openOrder(o)} onPress={openOrder(o)} testID={`late-${o.number}`} />;
  };
  const doneCard = (o: PurchaseOrder) => <BoardCard key={o.id} title={o.number} line={site(o.projectName)} sub={o.vendor?.name} detail={[plural(o.lines.length, 'Item'), dayMonth(lastCame(o))].filter(Boolean)} onPress={openOrder(o)} testID={`received-${o.number}`} />;

  const column = <T,>(key: string, title: string, rows: T[], card: (r: T, i: number) => React.JSX.Element, all: () => void, none: string): BoardColumn => ({
    key, title, count: rows.length,
    children: <>{rows.length ? rows.slice(0, SHOW).map(card) : <Text style={styles.muted}>{none}</Text>}{rows.length > SHOW ? <Button title={`See All ${rows.length}`} variant="outline" onPress={all} testID={`all-${key}`} /> : null}</>,
  });
  const orders = () => navigation.navigate('PurchaseOrders', projectId ? { projectId } : undefined);
  const columns = [
    column('buy', 'To Buy', toBuy, requestCard, () => navigation.navigate('Requisitions', projectId ? { projectId } : undefined), 'Nothing to buy now.'),
    column('quotes', 'Waiting For Quotes', asking, quoteCard, go('Rfqs'), 'No quotes asked.'),
    column('coming', 'On The Way', coming, orderCard, orders, 'Nothing on the way.'),
    column('received', 'Received', done, doneCard, orders, 'Nothing received yet.'),
  ];
  const shown = columns.find((c) => c.key === tab);

  // The same four stages as one sheet: what each row is, where it is and the one next step.
  type Buy = { key: string; stage: string; number: string; project: string; supplier: string; items: string; status: string; action?: string; onAction?: () => void; open: () => void; testID: string };
  const words = (lines: { description: string }[]) => lines.map((l) => l.description).join(', ');
  const buyRows: Buy[] = [
    ...toBuy.map((r) => ({ key: `buy-${r.id}`, stage: 'To Buy', number: r.number, project: r.projectName ?? '', supplier: '', items: words(open(r)), status: `${plural(open(r).length, 'Item')} To Buy`, action: 'Order Now', onAction: () => navigation.navigate('NewPurchaseOrder', { requisitionId: r.id }), open: () => navigation.navigate('RequisitionDetail', { id: r.id }), testID: `buy-${r.number}` })),
    ...asking.map((q) => { const got = q.quotedCount ?? 0; const see = () => navigation.navigate('RfqDetail', { id: q.id }); return { key: `quotes-${q.id}`, stage: 'Waiting For Quotes', number: q.requisitionNumber ?? q.number, project: q.projectName ?? '', supplier: '', items: words(q.lines), status: q.status === 'draft' ? 'Not sent yet' : `${got} of ${q.suppliers.length} quotes in`, action: got ? 'Compare' : 'Open', onAction: got ? () => navigation.navigate('RfqComparison', { id: q.id }) : see, open: see, testID: `quotes-${q.number}` }; }),
    ...coming.map((o) => { const at = whereIsIt(o); const phone = at.bad ? o.vendor?.phone : undefined; return { key: `coming-${o.id}`, stage: 'On The Way', number: o.number, project: o.projectName ?? '', supplier: o.vendor?.name ?? '', items: words(o.lines.filter((l) => toCome(l) > 0)), status: at.text, action: phone ? 'Call Supplier' : 'Open', onAction: phone ? () => callSupplier(phone) : openOrder(o), open: openOrder(o), testID: `coming-${o.number}` }; }),
    ...done.map((o) => ({ key: `received-${o.id}`, stage: 'Received', number: o.number, project: o.projectName ?? '', supplier: o.vendor?.name ?? '', items: words(o.lines), status: dayMonth(lastCame(o)) ?? '', open: openOrder(o), testID: `received-${o.number}` })),
  ];
  const text = (key: 'stage' | 'number' | 'project' | 'supplier' | 'items' | 'status', label: string, width: number): Column<Buy> => ({ key, label, width, render: (r) => r[key], sort: (r) => r[key], search: (r) => r[key] });
  const buyCols: Column<Buy>[] = [
    text('stage', 'Where It Is', 120), text('number', 'No.', 90), text('project', 'Project', 150), text('supplier', 'Supplier', 120), text('items', 'Material', 200), text('status', 'Status', 130),
    { key: 'act', label: '', width: 140, align: 'right', noExport: true, render: (r) => (r.action && r.onAction ? <Button title={r.action} variant="outline" onPress={r.onAction} testID={`${r.testID}-action`} /> : null) },
  ];

  const n = (label: string, value: number, onPress?: () => void, bad = false, testID?: string): Fact => ({ label, value: formatNumber(value), onPress, bad: bad && value > 0, testID });
  const grow = wide ? undefined : { flex: 1 };
  const quotes = <PickFirst title="Get Quotes" variant="outline" style={grow} ask="Get Quotes For Which Request?" empty="No approved request has anything left to buy." load={requestsToBuy(projectId)} onPick={(requisitionId) => navigation.navigate('NewRfq', { requisitionId })} testID="get-quotes" />;
  const order = <PickFirst title="New Order" icon="plus" style={grow} ask="New Order For Which Request?" empty="No approved request has anything left to buy." load={requestsToBuy(projectId)} onPick={(requisitionId) => navigation.navigate('NewPurchaseOrder', { requisitionId })} testID="create-po" />;

  return (
    <AppScreen title="Purchase" help={wide ? undefined : 'What to buy and what is coming'} onBack={() => navigation.navigate('Dashboard')} testID="procurement-screen" right={wide ? <>{quotes}{order}</> : null} footer={wide ? null : <>{quotes}{order}</>}>
      <Loading kind="board" error={error} onRetry={reload} loaded={Boolean(board)} />
      {board && !asBoard ? <DataTable columns={buyCols} rows={buyRows} keyOf={(r) => r.key} rowTestID={(r) => r.testID} onRowPress={(r) => r.open()} testID="purchase-sheet" empty="Nothing to buy and nothing on the way." exportName="Purchase" /> : null}
      {board ? <Button title={asBoard ? 'Show As Sheet' : 'Show As Board'} variant="ghost" onPress={() => setAsBoard((x) => !x)} testID="purchase-view" /> : null}
      {board && asBoard && wide ? <Board columns={columns} testID="purchase-board" /> : null}
      {board && asBoard && !wide ? (
        <>
          <Tabs label="Show" options={[{ value: 'buy', label: 'To Buy' }, { value: 'quotes', label: 'Quotes' }, { value: 'coming', label: 'On The Way' }, { value: 'received', label: 'Received' }]} value={tab} onChange={setTab} testID="purchase-tab" />
          {shown?.children}
          {tab === 'buy' ? asking.filter((q) => q.quotedCount).slice(0, SHOW).map(quoteCard) : null}
          {tab === 'buy' && late.length ? <><Text style={styles.sectionTitle} accessibilityRole="header">Late</Text>{late.slice(0, SHOW).map(lateCard)}</> : null}
        </>
      ) : null}

      {board || error ? <Loading error={figuresError} onRetry={reloadFigures} loaded={Boolean(data)} /> : null}
      {k && s ? (
        <Row>
          <Panel title="More Lists" style={styles.half}>
            <Lines items={[
              { label: 'Quantity of each item', value: 'See', onPress: go('PendingQuantities'), testID: 'go-pending' },
              { label: 'Prices of suppliers', value: 'See', onPress: () => navigation.navigate('SupplierPrices'), testID: 'go-supplier-prices' },
              n('Requests to buy', s.pendingMaterialRequests, go('Requisitions'), false, 'q-requests'),
              n('Waiting for approval', s.pendingApprovals, go('Approvals')),
              n('Open quote requests', s.openRfqs, go('Rfqs')),
              n('Suppliers still to answer', s.awaitingSupplierQuotations, go('Rfqs')),
              n('Quotes ready to compare', s.readyForComparison, go('Rfqs')),
              n('Supplier still to choose', s.pendingSupplierSelection, go('Rfqs')),
              n('Chosen, waiting for approval', s.selectionsAwaitingApproval, go('Approvals')),
              n('Approved, order to make', s.pendingPurchaseOrders, go('Rfqs')),
            ]} />
          </Panel>
          <Panel title="Orders And Bills" style={styles.half}>
            <Lines items={[
              n('Open orders', s.openPurchaseOrders, go('PurchaseOrders')),
              n('Late orders', k.overduePoCount, go('FollowUps'), true),
              n('Late deliveries', s.overdueDeliveries, go('FollowUps'), true),
              n('Part of the order came', s.partialDeliveries, go('FollowUps')),
              n('Calls to make today', s.pendingFollowUps, go('FollowUps')),
              n('Deliveries still to count at site', s.pendingGrns),
              n('Quotes still to come', k.pendingQuotationCount, go('Rfqs')),
              n('Supplier bills to check', s.pendingSupplierInvoices, go('SupplierInvoices')),
              n('Bills that do not match', s.invoiceMismatches, go('SupplierInvoices'), true),
            ]} />
          </Panel>
          <Panel title="Money And Quantity" style={styles.half}>
            <Tabs label="Orders made in" options={RANGES} value={range} onChange={setRange} testID="proc-range" />
            <Lines items={[
              { label: 'Total ordered', value: rupees(k.totalProcurementValue), testID: 'kpi-total' },
              { label: 'Open orders', value: rupees(k.openPoValue) },
              n('Quantity ordered', k.totalOrderedQty), n('Quantity received', k.totalReceivedQty), n('Quantity still to come', k.pendingDeliveryQty),
              n('Bills that do not match', k.invoiceMismatchCount, go('SupplierInvoices'), true),
            ]} />
          </Panel>
        </Row>
      ) : null}
      {data ? (
        <>
          <Bar><Text style={styles.sectionTitle} accessibilityRole="header">Price Changes Since The Last Order</Text></Bar>
          <DataTable columns={VAR_COLS} rows={data.priceVariance} keyOf={(r) => `${r.poId}-${r.description}`} testID="price-variance" empty="No price has changed since the order before." exportName="Price changes" onRowPress={(r) => navigation.navigate('PurchaseOrderDetail', { id: r.poId })}
            phoneRow={(r) => ({ title: r.description, sub: `${r.vendorName ?? ''}, ${rupees(r.previousPerUnit)} before`, right: rupees(r.perUnit) })} />
        </>
      ) : null}
    </AppScreen>
  );
}
