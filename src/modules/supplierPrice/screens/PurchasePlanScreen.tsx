import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { saveBlob } from '../../../shared/download';
import { formatDate, formatMoney, formatMoneyOpt, formatNumber } from '../../../shared/format';
import { PERMS, can } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { openPrint } from '../../invoice/invoiceApi';
import { errorText, History, Loading, Section, styles, useLoad } from '../../procurement/ui';
import { KIND_LABEL, PLAN_LABEL, PLAN_TONE, supplierPriceApi, type PlanLine, type PurchasePlan } from '../supplierPriceApi';

type Props = NativeStackScreenProps<RootStackParamList, 'PurchasePlan'>;
const others = (l: PlanLine) => l.alternatives.filter((a) => a.vendorId !== l.vendorId).map((a) => `${a.vendorName}: ${a.comparable && a.price != null ? formatMoney(a.price) : 'not comparable'}`).join(' · ');
const COLS: Column<PlanLine>[] = [
  { key: 'product', label: 'Product', width: 240, render: (l) => `${l.description}${l.specification ? `\n${l.specification}` : ''}`, search: (l) => l.description },
  { key: 'qty', label: 'Qty', width: 100, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}`, csv: (l) => l.qty },
  { key: 'vendor', label: 'Selected supplier', width: 190, render: (l) => l.vendorName ?? 'Not selected', sort: (l) => l.vendorName ?? '' },
  { key: 'price', label: 'Price', width: 110, align: 'right', render: (l) => formatMoneyOpt(l.price), csv: (l) => l.price },
  { key: 'basis', label: 'Price basis', width: 170, render: (l) => `${KIND_LABEL[l.priceKind] ?? ''}${l.priceDate ? ` · ${formatDate(l.priceDate)}` : ''}` },
  { key: 'amount', label: 'Amount', width: 120, align: 'right', render: (l) => formatMoneyOpt(l.amount), csv: (l) => l.amount, total: (rows) => formatMoney(rows.reduce((s, l) => s + (l.amount ?? 0), 0)) },
  { key: 'lowest', label: 'Lowest price', width: 180, render: (l) => (l.lowestPrice == null ? '—' : `${formatMoney(l.lowestPrice)} · ${l.lowestVendorName ?? ''}`), textStyle: (l) => (l.isLowest ? undefined : { color: '#B45309' }) },
  { key: 'others', label: 'Other suppliers', width: 260, render: others },
  { key: 'order', label: 'Order reference', width: 150, render: (l) => (l.orderRef ? `${l.orderRef}${l.orderedAt ? ` · ${formatDate(l.orderedAt)}` : ''}` : '—') },
  { key: 'note', label: 'Note', width: 200, render: (l) => l.note || '—' },
];

// The purchase decision as a document: who supplies each product, at what price, against which alternatives.
export function PurchasePlanScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const manage = can(user, PERMS.PURCHASE_MANAGE);
  const fetcher = useCallback(() => supplierPriceApi.plan(id), [id]);
  const { data: plan, error, reload, setData } = useLoad(fetcher);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [refs, setRefs] = useState<Record<string, string>>({});

  const run = async (key: string, fn: () => Promise<PurchasePlan | void>) => {
    setProblem('');
    setBusy(key);
    try {
      const next = await fn();
      if (next) { setData(next); setRefs({}); }
    } catch (e) { setProblem(errorText(e)); } finally { setBusy(''); }
  };
  const move = (action: 'finalise' | 'reopen' | 'approve' | 'cancel') => () => run(action, () => supplierPriceApi.movePlan(id, action));
  const print = () => run('print', async () => { await openPrint((await supplierPriceApi.printLink(id)).url); });
  const excel = () => run('excel', async () => { if (!saveBlob(await supplierPriceApi.exportPlan(id), `${plan?.number ?? 'purchase-plan'}.xlsx`)) setProblem('Download the Excel file from the web app on a computer.'); });
  const saveOrders = () => run('orders', () => supplierPriceApi.saveOrders(id, Object.entries(refs).map(([lineId, orderRef]) => ({ lineId, orderRef: orderRef.trim() }))));
  const locked = plan ? plan.status === 'final' || plan.status === 'approved' : false;
  const ordered = plan?.lines.some((l) => l.orderRef) ?? false;

  return (
    <AppScreen title={plan ? `Purchase plan ${plan.number}` : 'Purchase plan'} subtitle="Purchase planning and supplier comparison" onBack={() => navigation.navigate('SupplierPrices', { tab: 'plans' })} testID="purchase-plan-screen"
      right={plan ? <StatusChip label={PLAN_LABEL[plan.status]} tone={PLAN_TONE[plan.status]} testID="plan-status" /> : undefined}>
      <Loading error={error} onRetry={reload} loaded={Boolean(plan)} />
      {problem ? <ErrorBanner message={problem} testID="plan-error" /> : null}
      {plan ? (
        <>
          <Text style={styles.muted} testID="plan-meta">
            {[plan.title, plan.projectName ? `Project ${plan.projectName}` : '', plan.requisitionNumber ? `Material request ${plan.requisitionNumber}` : '', `Prepared by ${plan.preparedBy ?? '—'} on ${formatDate(plan.createdAt)}`, plan.approvedBy ? `Approved by ${plan.approvedBy} on ${formatDate(plan.approvedAt)}` : ''].filter(Boolean).join(' · ')}
          </Text>
          <View style={styles.row}>
            <Button title="Print / PDF" variant="outline" onPress={print} loading={busy === 'print'} testID="plan-print" />
            <Button title="Excel" variant="outline" onPress={excel} loading={busy === 'excel'} testID="plan-excel" />
            {manage && plan.status === 'draft' ? <Button title="Finalise" onPress={move('finalise')} loading={busy === 'finalise'} testID="plan-finalise" /> : null}
            {can(user, PERMS.APPROVAL_ACT) && plan.status === 'final' ? <Button title="Approve" onPress={move('approve')} loading={busy === 'approve'} testID="plan-approve" /> : null}
            {manage && locked && !ordered ? <Button title="Reopen to change" variant="outline" onPress={move('reopen')} loading={busy === 'reopen'} testID="plan-reopen" /> : null}
            {manage && plan.status !== 'cancelled' && !ordered ? <Button title="Cancel plan" variant="ghost" onPress={move('cancel')} loading={busy === 'cancel'} testID="plan-cancel" /> : null}
          </View>
          {plan.status === 'draft' && plan.totals.unselected ? <Text style={styles.warn}>{plan.totals.unselected} product(s) have no supplier. Choose one for each before finalising: start a new comparison for this plan's products.</Text> : null}
          <DataTable exportName={`Purchase plan ${plan.number}`} columns={COLS} rows={plan.lines} keyOf={(l) => l.id} serial testID="plan-lines" footLabel="Total" />
          <Section title="Totals" testID="plan-totals">
            {plan.totals.bySupplier.map((b) => <Text key={b.vendorId} style={styles.muted}>{b.vendorName}: {formatMoney(b.amount)}</Text>)}
            <Text style={styles.title} testID="plan-selected">Selected total: {formatMoney(plan.totals.selectedAmount)}</Text>
            <Text style={styles.muted} testID="plan-lowest">Lowest possible total: {formatMoney(plan.totals.lowestAmount)} · Difference: {formatMoney(plan.totals.difference)}</Text>
            <Text style={styles.muted}>Prices are per unit before tax.</Text>
          </Section>
          {manage && locked ? (
            <Section title="Orders placed" testID="plan-orders">
              <Text style={styles.muted}>Place the order with the supplier yourself (phone, WhatsApp, email or in person), then note its reference here. Nothing is sent to the supplier from the system.</Text>
              <View style={styles.grid}>
                {plan.lines.map((l) => (
                  <View key={l.id} style={styles.cell}>
                    <TextField label={`${l.description} · ${l.vendorName ?? ''}`} value={refs[l.id] ?? l.orderRef} onChangeText={(t) => setRefs((r) => ({ ...r, [l.id]: t }))} maxLength={80} placeholder="Order reference" testID={`plan-order-${l.id}`} />
                  </View>
                ))}
              </View>
              <Button title="Save order references" onPress={saveOrders} loading={busy === 'orders'} disabled={!Object.keys(refs).length} testID="plan-orders-save" style={{ alignSelf: 'flex-start' }} />
            </Section>
          ) : null}
          {plan.notes ? <Text style={styles.muted}>{plan.notes}</Text> : null}
          <History rows={plan.history} />
        </>
      ) : null}
    </AppScreen>
  );
}
