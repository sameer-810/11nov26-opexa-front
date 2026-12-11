import { useCallback, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { LP_STATUS, type LpStatus } from '../../localPurchase/types';
import { inventoryApi } from '../api/inventoryApi';
import { HistoryLedger } from '../components/HistoryLedger';
import { s, useData } from '../ui';
import { PriceRows } from '../../procurement/components/PriceRows';

type Props = NativeStackScreenProps<RootStackParamList, 'MaterialHistory'>;

// Everything that happened to one product: what was bought (POs with supplier, GRN lots, local bills), what is still
// to come, where it was used, returned, damaged or moved between stores, stock now, and the dated ledger.
export function MaterialHistoryScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const fetcher = useCallback(() => inventoryApi.materialHistory(id), [id]);
  const { data: h, error, reload } = useData(fetcher);
  const priceFetcher = useCallback(() => inventoryApi.materialPrices(id), [id]);
  const { data: prices } = useData(priceFetcher);
  const back = () => navigation.navigate('Store');
  if (!h) return <AppScreen title="Product history" onBack={back}>{error ? <ErrorState message={error} onRetry={reload} /> : <ActivityIndicator />}</AppScreen>;
  const { material: m, totals: t } = h;
  const n = (x: number | null | undefined) => `${formatNumber(x ?? 0)} ${m.unit}`;
  const money = (x: number | undefined) => (typeof x === 'number' ? formatMoney(x) : null);
  const tiles: [string, number, string][] = [
    ['Ordered on POs', t.orderedOnPo, 'ordered'], ['Received on POs', t.receivedOnPo, 'received'], ['On supplier challans', t.receivedOnChallan, 'challan'], ['Bought locally', t.purchasedLocally, 'local'],
    ['Total purchased', t.totalPurchased, 'purchased'], ['Still to come', t.pendingDeliveries, 'pending'], ['Used', t.consumed, 'consumed'],
    ['Returned from sites', t.returned, 'returned'], ['Damaged', t.damaged, 'damaged'], ['Moved between stores', t.transferredBetweenStores, 'moved'],
    ['On hand now', t.onHand, 'onhand'], ['Free in stores', t.available, 'available'],
  ];

  return (
    <AppScreen title={m.name} subtitle={`${m.code} · ${m.unit}${m.category ? ` · ${m.category}` : ''}`} onBack={back} testID="material-history" crumbs={[{ label: 'Store', onPress: back }, { label: m.name }]}>
      <Button title="Traceability (project-wise, with origin)" variant="outline" onPress={() => navigation.navigate('MaterialTrace', { id })} testID="mh-trace" style={s.self} />
      {m.boqItems.length ? <Text style={s.muted}>BOQ lines: {m.boqItems.map((b) => `${b.project} #${b.serialNo}`).join(' · ')}</Text> : null}
      <View style={st.tiles}>
        {tiles.map(([label, v, key]) => (
          <View key={key} style={st.tile} testID={`mh-total-${key}`}>
            <Text style={st.tileValue}>{formatNumber(v)}</Text>
            <Text style={s.muted}>{label}</Text>
          </View>
        ))}
      </View>

      <Section title="Prices (per unit, before GST)" empty={!prices} testID="mh-prices">
        {prices ? (
          <>
            <Text style={s.muted} testID="mh-price-summary">{prices.summary.message}</Text>
            <PriceRows rows={prices.rows} unit={m.unit} testID="mh-price-rows" />
            {prices.similar.length ? <Text style={s.muted}>Similar materials (not merged):</Text> : null}
            <PriceRows rows={prices.similar} unit={m.unit} testID="mh-price-similar" />
          </>
        ) : null}
      </Section>
      <Section title="Stock now" empty={!h.stock.length} testID="mh-stock">
        {h.stock.map((r) => (
          <Text key={`${r.location.kind}-${r.location.id}-${r.location.siteId ?? ''}`} style={s.muted}>
            <Text style={s.title}>{r.location.name}</Text> · on hand {n(r.onHand)}{r.reserved ? ` · reserved ${formatNumber(r.reserved)}` : ''}{r.damaged ? ` · damaged ${formatNumber(r.damaged)}` : ''}
          </Text>
        ))}
      </Section>

      <Section title="Purchase orders" empty={!h.purchaseOrders.length} testID="mh-pos">
        {h.purchaseOrders.map((p) => (
          <Pressable key={`${p.purchaseOrderId}-${p.number}`} style={s.card} onPress={() => navigation.navigate('PurchaseOrderDetail', { id: p.purchaseOrderId })} accessibilityRole="link" testID={`mh-po-${p.number}`}>
            <View style={s.row}><Text style={s.number}>{p.number}</Text><StatusChip label={p.status} tone="neutral" />{p.pending ? <StatusChip label={`${formatNumber(p.pending)} still to come`} tone="warning" /> : null}</View>
            <Text style={s.muted}>{formatDate(p.date)} · {p.project}</Text>
            {p.supplier ? <Text style={s.muted}>Supplier: <Text style={s.title}>{p.supplier.name}</Text>{[p.supplier.phone, p.supplier.email, p.supplier.gstin && `GSTIN ${p.supplier.gstin}`].filter(Boolean).map((x) => ` · ${x}`).join('')}</Text> : null}
            <Text style={s.muted}>Ordered {n(p.ordered)} · received {formatNumber(p.received)} · damaged {formatNumber(p.damaged)} · on the way {formatNumber(p.onTheWay)}{money(p.rate) ? ` · rate ${money(p.rate)} · value ${money(p.value)}` : ''}</Text>
          </Pressable>
        ))}
      </Section>

      <Section title="Deliveries (GRN lots)" empty={!h.lots.length} testID="mh-lots">
        {h.lots.map((l) => (
          <Pressable key={`${l.lotId}-${l.lotNo}`} style={s.card} onPress={() => navigation.navigate('LotDetail', { projectId: l.projectId, lotId: l.lotId })} accessibilityRole="link" testID={`mh-lot-${l.lotId}`}>
            <View style={s.row}><Text style={s.title}>Lot {l.lotNo}{l.challanNo ? ` · challan ${l.challanNo}` : ''}</Text>{l.receivedAt ? <StatusChip label="Received" tone="success" /> : <StatusChip label="On the way" tone="warning" />}</View>
            <Text style={s.muted}>{l.purchaseOrder} · {l.project} · sent {formatDate(l.dispatchDate)}{l.receivedAt ? ` · received ${formatDate(l.receivedAt)}` : ''}</Text>
            <Text style={s.muted}>Sent {n(l.qty)}{l.qtyReceived != null ? ` · accepted ${formatNumber(l.qtyReceived)}` : ''}{l.qtyDamaged ? ` · damaged ${formatNumber(l.qtyDamaged)}` : ''}</Text>
          </Pressable>
        ))}
      </Section>

      <Section title="Supplier challans (no PO)" empty={!h.challans.length} testID="mh-challans">
        {h.challans.map((c) => (
          <Pressable key={`${c.id}-${c.qty}`} style={s.card} onPress={() => navigation.navigate('ChallanDetail', { id: c.id })} accessibilityRole="link" testID={`mh-dc-${c.number}`}>
            <View style={s.row}><Text style={s.number}>{c.number}</Text>{c.supplier ? null : <StatusChip label="From our store" tone="neutral" />}</View>
            <Text style={s.muted}>{formatDate(c.date)} · {c.project}{c.supplier ? ` · ${c.supplier}` : ''}{c.supplierChallanNo ? ` · their challan ${c.supplierChallanNo}` : ''}</Text>
            <Text style={s.muted}>Received {n(c.qty)}{money(c.rate) ? ` · rate ${money(c.rate)} · value ${money(c.value)}` : ''}</Text>
          </Pressable>
        ))}
      </Section>

      <Section title="Local purchases" empty={!h.localPurchases.length} testID="mh-lps">
        {h.localPurchases.map((l) => {
          const status = LP_STATUS[l.status as LpStatus];
          return (
            <Pressable key={l.id} style={s.card} onPress={() => navigation.navigate('LocalPurchaseDetail', { id: l.id })} accessibilityRole="link" testID={`mh-lp-${l.number}`}>
              <View style={s.row}><Text style={s.number}>{l.number}</Text>{status ? <StatusChip label={status.label} tone={status.tone} /> : null}<StatusChip label={l.paymentStatus === 'paid' ? 'Paid' : 'To pay'} tone={l.paymentStatus === 'paid' ? 'success' : 'warning'} /></View>
              <Text style={s.muted}>{formatDate(l.date)} · {l.project} · {l.supplier}{l.supplierContact ? ` (${l.supplierContact})` : ''}{l.billNo ? ` · bill ${l.billNo}` : ''}</Text>
              <Text style={s.muted}>Bought {n(l.qty)}{l.qtyReceived != null ? ` · received ${formatNumber(l.qtyReceived)}` : ''}{money(l.rate) ? ` · rate ${money(l.rate)} · value ${money(l.value)}` : ''} · {l.documents} document(s)</Text>
            </Pressable>
          );
        })}
      </Section>

      <Section title="Used by project / site" empty={!h.usage.length} testID="mh-usage">
        {h.usage.map((u) => <Text key={u.where} style={s.muted}><Text style={s.title}>{u.where}</Text> · {n(u.qty)}</Text>)}
      </Section>

      <Section title="Moved between stores" empty={!h.transfers.length} testID="mh-transfers">
        {h.transfers.map((x) => <Text key={x.to} style={s.muted}>Into <Text style={s.title}>{x.to}</Text> · {n(x.qty)}</Text>)}
      </Section>

      <HistoryLedger rows={h.ledger} unit={m.unit} />
    </AppScreen>
  );
}

function Section({ title, empty, testID, children }: { title: string; empty: boolean; testID: string; children: ReactNode }) {
  return (
    <View style={st.section} testID={testID}>
      <Text style={st.heading}>{title}</Text>
      {empty ? <Text style={s.muted}>Nothing yet.</Text> : children}
    </View>
  );
}

const st = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexGrow: 1, flexBasis: 140, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.sm },
  tileValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  section: { gap: spacing.xs, marginTop: spacing.md },
  heading: { fontSize: 16, fontWeight: '700', color: colors.text },
});
