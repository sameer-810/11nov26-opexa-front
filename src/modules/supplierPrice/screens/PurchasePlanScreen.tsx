import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { saveBlob } from '../../../shared/download';
import { formatDate, formatNumber } from '../../../shared/format';
import { PERMS, can } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { FormGrid, Lines, Panel, Split, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { openPrint } from '../../invoice/invoiceApi';
import { errorText, History, Loading, Section, styles, TwoLines, useLoad } from '../../procurement/ui';
import { rupees } from '../../purchaseOrder/where';
import { KIND_LABEL, PLAN_LABEL, PLAN_TONE, supplierPriceApi, type PlanLine, type PurchasePlan } from '../supplierPriceApi';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'PurchasePlan'>;
const none = (n: number | null) => (n == null ? 'None' : rupees(n));
const COLS: Column<PlanLine>[] = [
  { key: 'product', label: 'Item', width: 165, render: (l) => (l.specification ? <Two title={l.description} sub={l.specification} /> : l.description), search: (l) => l.description },
  { key: 'qty', label: 'Quantity', width: 95, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
  { key: 'vendor', label: 'Supplier', width: 135, render: (l) => l.vendorName ?? 'Not chosen', sort: (l) => l.vendorName ?? '' },
  { key: 'price', label: 'Price', width: 80, align: 'right', render: (l) => none(l.price) },
  { key: 'amount', label: 'Amount', width: 95, align: 'right', render: (l) => none(l.amount), total: (rows) => rupees(rows.reduce((s, l) => s + (l.amount ?? 0), 0)) },
  { key: 'lowest', label: 'Lowest Price', width: 115, align: 'right', render: (l) => (l.lowestPrice == null ? 'None' : <TwoLines title={rupees(l.lowestPrice)} sub={l.isLowest ? 'Chosen' : l.lowestVendorName ?? undefined} bad={!l.isLowest} right />) },
  { key: 'order', label: 'Order', width: 100, render: (l) => (l.orderRef ? <Two title={l.orderRef} sub={l.orderedAt ? formatDate(l.orderedAt) : undefined} /> : 'Not ordered') },
];
const details = (l: PlanLine) => [
  ...(l.vendorName ? [{ label: l.vendorName, sub: [KIND_LABEL[l.priceKind], l.priceDate ? formatDate(l.priceDate) : '', 'chosen'].filter(Boolean).join(', '), value: none(l.price) }] : []),
  ...l.alternatives.filter((a) => a.vendorId !== l.vendorId).map((a) => ({ label: a.vendorName, sub: [KIND_LABEL[a.kind], formatDate(a.date), ...a.notes].filter(Boolean).join(', '), value: a.comparable && a.price != null ? rupees(a.price) : 'Not comparable' })),
];

// The purchase decision as a document: who supplies each product, at what price, against which alternatives.
export function PurchasePlanScreen({ navigation, route }: Props) {
  const owner = useIsOwner();
  const { id } = route.params;
  const { user } = useAuth();
  const manage = can(user, PERMS.PURCHASE_MANAGE);
  const fetcher = useCallback(() => supplierPriceApi.plan(id), [id]);
  const { data: plan, error, reload, setData } = useLoad(fetcher);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [line, setLine] = useState<PlanLine | null>(null);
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
  // The owner's one Approve on a draft: finish it, then approve unless finishing already did.
  const approveDraft = () => run('approve', async () => {
    const done = await supplierPriceApi.movePlan(id, 'finalise');
    if (done.status !== 'final') return done;
    setData(done);
    return supplierPriceApi.movePlan(id, 'approve');
  });
  const print = () => run('print', async () => { await openPrint((await supplierPriceApi.printLink(id)).url); });
  const excel = () => run('excel', async () => { if (!saveBlob(await supplierPriceApi.exportPlan(id), `${plan?.number ?? 'purchase-plan'}.xlsx`)) setProblem('Open this on a computer to download the Excel file.'); });
  const saveOrders = () => run('orders', () => supplierPriceApi.saveOrders(id, Object.entries(refs).map(([lineId, orderRef]) => ({ lineId, orderRef: orderRef.trim() }))));
  const locked = plan ? plan.status === 'final' || plan.status === 'approved' : false;
  const ordered = plan?.lines.some((l) => l.orderRef) ?? false;

  const wide = useWide(900);
  const grow = wide ? undefined : { flex: 1 };
  const next = plan && (owner && plan.status === 'draft' ? <Button title="Approve" icon="check" onPress={approveDraft} loading={busy === 'approve'} style={grow} testID="plan-approve" />
    : manage && plan.status === 'draft' ? <Button title="Finish" onPress={move('finalise')} loading={busy === 'finalise'} style={grow} testID="plan-finalise" />
    : can(user, PERMS.APPROVAL_ACT) && plan.status === 'final' ? <Button title="Approve" icon="check" onPress={move('approve')} loading={busy === 'approve'} style={grow} testID="plan-approve" /> : null);
  const papers = plan && (
    <>
      <Button title="Excel" icon="download" variant="outline" onPress={excel} loading={busy === 'excel'} testID="plan-excel" />
      <Button title="PDF" icon="download" variant="outline" onPress={print} loading={busy === 'print'} testID="plan-print" />
    </>
  );

  return (
    <AppScreen title={plan ? plan.title || `Supplier Choice ${plan.number}` : 'Supplier Choice'} onBack={() => navigation.navigate('SupplierPrices', { tab: 'plans' })} right={wide ? <>{papers}{next}</> : null} footer={wide ? null : next} testID="purchase-plan-screen">
      <Loading error={error} onRetry={reload} loaded={Boolean(plan)} />
      {problem ? <ErrorBanner message={problem} testID="plan-error" /> : null}
      {plan ? (
        <>
          <Split
            main={(
              <>
                {plan.status === 'draft' && plan.totals.unselected ? <Text style={styles.warn}>{plan.totals.unselected} items have no supplier. Make a new choice with a supplier for each item.</Text> : null}
                <DataTable columns={COLS} rows={plan.lines} keyOf={(l) => l.id} testID="plan-lines" footLabel="Total" onRowPress={setLine}
                  phoneRow={(l) => ({ title: l.description, sub: `${formatNumber(l.qty)} ${l.unit}, ${l.vendorName ?? 'no supplier'}${l.orderRef ? `, ordered ${l.orderRef}` : ''}`, right: none(l.amount) })} />
                {manage && locked ? (
                  <Section title="Orders Given" testID="plan-orders">
                    <Text style={styles.muted}>Order from the supplier yourself, then write the order number here. The app does not send anything to the supplier.</Text>
                    <FormGrid>
                      {plan.lines.map((l) => <TextField key={l.id} label={[l.description, l.vendorName].filter(Boolean).join(', ')} value={refs[l.id] ?? l.orderRef} onChangeText={(t) => setRefs((r) => ({ ...r, [l.id]: t }))} maxLength={80} placeholder="Order number" testID={`plan-order-${l.id}`} />)}
                    </FormGrid>
                    <View style={styles.end}><Button title="Save Order Numbers" variant="outline" onPress={saveOrders} loading={busy === 'orders'} disabled={!Object.keys(refs).length} testID="plan-orders-save" /></View>
                  </Section>
                ) : null}
              </>
            )}
            side={(
              <Panel title={plan.number} right={<StatusChip label={PLAN_LABEL[plan.status]} tone={PLAN_TONE[plan.status]} testID="plan-status" />} testID="plan-totals">
                <Lines testID="plan-meta" items={[
                  ...(plan.projectName ? [{ label: 'Project', value: plan.projectName }] : []), ...(plan.requisitionNumber ? [{ label: 'Material request', value: plan.requisitionNumber }] : []),
                  { label: 'Made by', value: plan.preparedBy ?? 'Not known', sub: formatDate(plan.createdAt) }, ...(plan.approvedBy ? [{ label: 'Approved by', value: plan.approvedBy, sub: formatDate(plan.approvedAt) }] : []),
                  ...plan.totals.bySupplier.map((s) => ({ label: s.vendorName ?? '', value: rupees(s.amount) })),
                  { label: 'Total', value: rupees(plan.totals.selectedAmount), testID: 'plan-selected' },
                  { label: 'Lowest possible', value: rupees(plan.totals.lowestAmount), sub: plan.totals.difference > 0 ? `This choice is ${rupees(plan.totals.difference)} more` : undefined, testID: 'plan-lowest' },
                ]} />
                <Text style={styles.muted}>Prices are before GST.</Text>
                {plan.notes ? <Text style={styles.text}>{plan.notes}</Text> : null}
                {wide ? null : <View style={styles.row}>{papers}</View>}
                {manage && locked && !ordered ? <Button title="Open Again To Change" variant="outline" onPress={move('reopen')} loading={busy === 'reopen'} testID="plan-reopen" /> : null}
                {manage && plan.status !== 'cancelled' && !ordered ? <Button title="Cancel This Choice" variant="outline" onPress={move('cancel')} loading={busy === 'cancel'} testID="plan-cancel" /> : null}
              </Panel>
            )}
          />
          <History rows={plan.history} />
          {line ? <Dialog title={line.description} onClose={() => setLine(null)}><Lines items={details(line)} />{line.note ? <Text style={styles.text}>{line.note}</Text> : null}</Dialog> : null}
        </>
      ) : null}
    </AppScreen>
  );
}
