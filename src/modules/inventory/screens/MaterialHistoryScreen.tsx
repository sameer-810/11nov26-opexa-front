import { useCallback } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, List, Panel, QuickLinks, Split, useWide, type Fact } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { LP_STATUS, type LpStatus } from '../../localPurchase/types';
import { PriceRows } from '../../procurement/components/PriceRows';
import { projectApi } from '../../project/api/projectApi';
import { inventoryApi } from '../api/inventoryApi';
import { b, noCode } from '../blocks';
import { HistoryTable, moves } from '../components/HistoryTable';
import type { MaterialHistory } from '../types';
import { useData } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'MaterialHistory'>;

// Everything that happened to one product: the main store's movements first, then orders, deliveries, bills and use.
export function MaterialHistoryScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const wide = useWide();
  const fetcher = useCallback(() => inventoryApi.materialHistory(id), [id]);
  const { data: h, error, reload } = useData(fetcher);
  const priceFetcher = useCallback(() => inventoryApi.materialPrices(id), [id]);
  const { data: prices } = useData(priceFetcher);
  const keptFetcher = useCallback(async () => {
    const [transfers, projects] = await Promise.all([inventoryApi.transfers({ status: 'approved' }), projectApi.list()]);
    return transfers.filter((t) => t.status === 'approved').flatMap((t) => t.lines.filter((l) => l.materialId === id).map((l) => ({ place: projects.find((p) => p.id === t.to.id)?.name ?? 'Another store', qty: l.qty })));
  }, [id]);
  const { data: kept } = useData(keptFetcher);
  const back = () => navigation.navigate('Store');
  if (!h) return <AppScreen title="Product History" onBack={back}>{error ? <ErrorState message={error} onRetry={reload} /> : <ActivityIndicator />}</AppScreen>;

  const { material: m, totals: t } = h;
  const n = (x: number | null | undefined) => `${formatNumber(x ?? 0)} ${m.unit}`;
  const rows = moves(h.ledger);
  const main = h.stock.filter((r) => r.location.kind === 'warehouse');
  const sum = (f: (r: MaterialHistory['stock'][number]) => number) => main.reduce((x, r) => x + f(r), 0);
  const back2 = new Map<string, number>();
  for (const r of rows) if (r.location.kind === 'warehouse' && r.refType === 'material_return' && r.qty > 0) back2.set(r.place, (back2.get(r.place) ?? 0) + r.qty);
  const lastPrice = [...h.purchaseOrders, ...h.localPurchases].filter((p) => typeof p.rate === 'number').sort((x, y) => y.date.localeCompare(x.date))[0]?.rate;
  const keptLines: Fact[] = [...(kept ?? []).map((k) => ({ label: `Kept for ${k.place}`, value: n(k.qty) })), ...(!kept?.length && sum((r) => r.reserved) ? [{ label: 'Kept for projects', value: n(sum((r) => r.reserved)) }] : [])];
  const total = (key: string, label: string, value: number): Fact => ({ label, value: <Text style={b.bold} testID={`mh-total-${key}`}>{formatNumber(value)}</Text> });

  const now = (
    <Panel title="In Main Store Now">
      <Text style={b.big} testID="mh-now">{n(sum((r) => r.onHand))}</Text>
      {back2.size && wide ? <><Text style={b.bold}>Came From Project Stores</Text><Lines items={[...back2].map(([label, q]) => ({ label, value: n(q) }))} /></> : null}
      <Text style={b.bold}>Kept And Free</Text>
      <Lines items={[...keptLines, { label: 'Free', value: n(sum((r) => r.available)) }, ...(lastPrice === undefined ? [] : [{ label: 'Last price', value: formatMoney(lastPrice) }])]} />
    </Panel>
  );
  const movesTable = <HistoryTable rows={rows} unit={m.unit} name={m.name} />;
  const money = (rate?: number, value?: number) => (typeof rate === 'number' ? `, rate ${formatMoney(rate)}, value ${formatMoney(value ?? 0)}` : '');

  return (
    <AppScreen title={m.name} onBack={back} testID="material-history" crumbs={[{ label: 'Store', onPress: back }, { label: m.name }]} links={<QuickLinks items={[{ label: 'Where It Came From', onPress: () => navigation.navigate('MaterialTrace', { id }), testID: 'mh-trace' }]} />}>
      {wide ? <Split main={movesTable} side={now} /> : <>{now}{movesTable}</>}
      <Split
        main={(
          <>
            {h.purchaseOrders.length ? (
              <List title="Orders" items={h.purchaseOrders.map((p) => ({
                key: `${p.purchaseOrderId}-${p.number}`, title: `${p.number}, ${p.supplier?.name ?? 'No supplier'}`, testID: `mh-po-${p.number}`, onPress: () => navigation.navigate('PurchaseOrderDetail', { id: p.purchaseOrderId }),
                sub: `${formatDate(p.date)}, ${noCode(p.project)}. Ordered ${n(p.ordered)}, received ${formatNumber(p.received)}${p.damaged ? `, broken ${formatNumber(p.damaged)}` : ''}${p.onTheWay ? `, on the way ${formatNumber(p.onTheWay)}` : ''}${money(p.rate, p.value)}${[p.supplier?.phone, p.supplier?.email, p.supplier?.gstin && `GSTIN ${p.supplier.gstin}`].filter(Boolean).map((x) => `, ${x}`).join('')}`,
                right: p.pending ? <StatusChip label={`${formatNumber(p.pending)} still to come`} tone="warning" /> : <StatusChip label="All came" tone="success" />,
              }))} />
            ) : null}
            {h.lots.length ? (
              <List title="Deliveries" items={h.lots.map((l) => ({
                key: `${l.lotId}-${l.lotNo}`, title: `Delivery ${l.lotNo}${l.challanNo ? `, challan ${l.challanNo}` : ''}`, testID: `mh-lot-${l.lotId}`, onPress: () => navigation.navigate('LotDetail', { projectId: l.projectId, lotId: l.lotId }),
                sub: `${l.purchaseOrder}, ${noCode(l.project)}. Sent ${n(l.qty)} on ${formatDate(l.dispatchDate)}${l.receivedAt ? `, received ${formatNumber(l.qtyReceived ?? 0)} on ${formatDate(l.receivedAt)}` : ''}${l.qtyDamaged ? `, broken ${formatNumber(l.qtyDamaged)}` : ''}`,
                right: l.receivedAt ? <StatusChip label="Received" tone="success" /> : <StatusChip label="On The Way" tone="warning" />,
              }))} />
            ) : null}
            {h.challans.length ? (
              <List title="Challans Without An Order" items={h.challans.map((c) => ({
                key: `${c.id}-${c.qty}`, title: `${c.number}, ${c.supplier || 'from our store'}`, testID: `mh-dc-${c.number}`, onPress: () => navigation.navigate('ChallanDetail', { id: c.id }),
                sub: `${formatDate(c.date)}, ${noCode(c.project)}${c.supplierChallanNo ? `, their challan ${c.supplierChallanNo}` : ''}${money(c.rate, c.value)}`, right: n(c.qty),
              }))} />
            ) : null}
            {h.localPurchases.length ? (
              <List title="Bought At A Shop" items={h.localPurchases.map((l) => {
                const status = LP_STATUS[l.status as LpStatus];
                return {
                  key: l.id, title: `${l.number}, ${l.supplier}`, testID: `mh-lp-${l.number}`, onPress: () => navigation.navigate('LocalPurchaseDetail', { id: l.id }),
                  sub: `${formatDate(l.date)}, ${noCode(l.project)}${l.supplierContact ? `, ${l.supplierContact}` : ''}${l.billNo ? `, bill ${l.billNo}` : ''}. ${n(l.qty)}${l.qtyReceived != null ? `, received ${formatNumber(l.qtyReceived)}` : ''}${money(l.rate, l.value)}, ${l.paymentStatus === 'paid' ? 'paid' : 'to pay'}, ${l.documents} papers`,
                  right: status ? <StatusChip label={status.label} tone={status.tone} /> : null,
                };
              })} />
            ) : null}
            {prices?.rows.length || prices?.similar.length ? (
              <Panel title="Prices For One, Before GST" note={prices.summary.message} testID="mh-prices">
                <PriceRows rows={prices.rows} unit={m.unit} testID="mh-price-rows" />
                {prices.similar.length ? <Text style={b.small}>Similar items</Text> : null}
                <PriceRows rows={prices.similar} unit={m.unit} testID="mh-price-similar" />
              </Panel>
            ) : null}
          </>
        )}
        side={(
          <>
            <Panel title="In All">
              <Lines items={[
                total('ordered', 'Ordered', t.orderedOnPo), total('received', 'Received on orders', t.receivedOnPo), total('challan', 'On challans', t.receivedOnChallan), total('local', 'Bought at a shop', t.purchasedLocally), total('purchased', 'Bought in all', t.totalPurchased),
                total('pending', 'Still to come', t.pendingDeliveries), total('consumed', 'Fixed at site', t.consumed), total('returned', 'Returned from sites', t.returned), total('damaged', 'Broken', t.damaged), total('moved', 'Moved between stores', t.transferredBetweenStores), total('onhand', 'With us now', t.onHand),
              ]} />
            </Panel>
            {h.stock.length ? <Panel title="Where It Is Now"><Lines testID="mh-stock" items={h.stock.map((r) => ({ label: noCode(r.location.name), value: n(r.onHand), sub: r.damaged ? `${formatNumber(r.damaged)} broken` : undefined }))} /></Panel> : null}
            {h.usage.length ? <Panel title="Fixed At"><Lines testID="mh-usage" items={h.usage.map((u) => ({ label: noCode(u.where), value: n(u.qty) }))} /></Panel> : null}
            {h.transfers.length ? <Panel title="Moved Into"><Lines testID="mh-transfers" items={h.transfers.map((x) => ({ label: x.to, value: n(x.qty) }))} /></Panel> : null}
            {m.boqItems.length ? <Panel title="In The BOQ Of"><Lines items={m.boqItems.map((i) => ({ label: noCode(i.project), value: `Item ${i.serialNo}` }))} /></Panel> : null}
          </>
        )}
      />
    </AppScreen>
  );
}
