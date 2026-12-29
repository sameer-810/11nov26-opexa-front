import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, View, type ScrollView } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber, todayLocal } from '../../../shared/format';
import { downloadCsv } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { TextField } from '../../../shared/ui/TextField';
import { SetReminder } from '../../reminder/SetReminder';
import { reminderApi } from '../../reminder/reminderApi';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, List, Panel, Split, Steps, Two, useWide, type Step } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { procurementApi } from '../../procurement/api/procurementApi';
import { PoProcurementPanel } from '../../procurement/components/PoProcurementPanel';
import type { FollowUp, ProcurementPo } from '../../procurement/types';
import { callSupplier, Done, errorText, printDoc, styles } from '../../procurement/ui';
import { supplierPaymentApi } from '../../supplierPayment/supplierPaymentApi';
import { purchaseOrderApi } from '../api/purchaseOrderApi';
import { AddCall } from '../components/AddCall';
import { DispatchForm } from '../components/DispatchForm';
import { DELIVERY_LABEL, type PoLine, type PurchaseOrder } from '../types';
import { allCame, came, dayMonth, daysLate, isLate, lastCame, plural, rupees, toCome } from '../where';

type Props = NativeStackScreenProps<RootStackParamList, 'PurchaseOrderDetail'>;
const HOW: Record<string, string> = { call: 'Phone call', email: 'E-mail', whatsapp: 'WhatsApp', visit: 'Visit', other: 'Message' };
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const cameText = (l: PoLine) => (came(l) ? `${formatNumber(came(l))} ${l.unit}` : 'None');
const howText = (f: FollowUp) => [HOW[f.method] ?? f.method, f.promisedDate ? `new date ${dayMonth(f.promisedDate)}` : ''].filter(Boolean).join(', ');

// Every approved bill of this order is settled. null: no bill yet, or this person may not see payments.
async function billsPaid(po: PurchaseOrder) {
  if (!po.vendor) return null;
  try {
    const bills = (await procurementApi.invoices({ purchaseOrderId: po.id })).filter((b) => b.status !== 'cancelled' && b.status !== 'rejected');
    if (!bills.length) return null;
    const open = await supplierPaymentApi.openInvoices(po.vendor.id);
    return bills.every((b) => b.status === 'approved') && !open.some((b) => b.purchaseOrderId === po.id);
  } catch { return null; }
}

export function PurchaseOrderDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const wide = useWide();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const noteTop = useRef(0);
  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [more, setMore] = useState<ProcurementPo | null>(null);
  const [paid, setPaid] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState('');
  const [mode, setMode] = useState<'' | 'dispatch' | 'cancel'>('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [order, rest] = await Promise.all([purchaseOrderApi.get(id), procurementApi.po(id).catch(() => null)]);
      setPo({ ...order, lines: order.lines.map((l) => ({ ...l, delivery: l.delivery ?? rest?.lines.find((x) => x.id === l.id)?.delivery })) });
      setMore(rest);
      void billsPaid(order).then(setPaid);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const back = () => navigation.navigate('PurchaseOrders');
  if (loadError) return <AppScreen title="Order" onBack={back}><ErrorState message={loadError} onRetry={load} /></AppScreen>;
  if (!po) return <AppScreen title="Order" onBack={back}><Skeleton kind="record" /></AppScreen>;

  const phone = po.vendor?.phone;
  const live = po.status === 'issued';
  const calls = more?.followUps ?? [];
  const agreed = calls.find((f) => f.promisedDate);
  const terms = more?.paymentTerms || po.paymentTerms || '';

  const doCancel = async () => {
    if (reason.trim().length < 3) return setError('Write the reason');
    setBusy(true); setError('');
    try {
      setPo(await purchaseOrderApi.cancel(id, reason.trim()));
      setMode('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const remindTomorrow = async () => {
    const at = new Date();
    at.setDate(at.getDate() + 1);
    at.setHours(10, 0, 0, 0);
    setError('');
    try {
      await reminderApi.create({ title: `Call ${po.vendor?.name ?? 'the supplier'} about ${po.number}`, module: 'purchase_order', recordId: po.id, dueAt: at.toISOString() });
      setMessage('You will be reminded tomorrow at 10 in the morning.');
    } catch (e) { setError(errorText(e)); }
  };
  const excel = () => {
    downloadCsv(`${po.number}-${todayLocal()}`, {
      title: `${po.number}, ${po.vendor?.name ?? ''}`, head: ['Item', 'Unit', 'Ordered', 'Rate', 'Amount', 'Came', 'To Come'],
      rows: po.lines.map((l) => [l.description, l.unit, l.qty, l.rate, l.amount, came(l), toCome(l)]),
    });
  };

  const received = allCame(po);
  const steps: Step[] = [
    { state: 'done', label: 'Ordered', sub: rupees(po.total), right: shortDate(po.createdAt) },
    ...(agreed ? [{ state: 'done' as const, label: 'Supplier Agreed', sub: `New date ${dayMonth(agreed.promisedDate)}`, right: shortDate(agreed.followUpDate) }] : []),
    { state: received ? 'done' : 'now', label: 'On The Way', right: isLate(po) ? 'Late' : undefined, sub: !received && po.expectedDate ? `${isLate(po) ? 'Was due' : 'Due'} ${dayMonth(po.expectedDate)}` : po.lots.length ? undefined : 'Not sent yet' },
    { state: received ? 'done' : 'later', label: 'At Site', sub: received ? dayMonth(lastCame(po)) || undefined : po.projectName ?? undefined },
    { state: paid ? 'done' : received ? 'now' : 'later', label: 'Bill Paid', sub: terms || undefined },
  ];
  const cols: Column<PoLine>[] = [
    { key: 'item', label: 'Item', width: 300, render: (l) => l.description },
    { key: 'ordered', label: 'Ordered', width: 110, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
    { key: 'came', label: 'Came', width: 110, align: 'right', render: cameText },
    { key: 'come', label: 'To Come', width: 110, align: 'right', render: (l) => (toCome(l) > 0 ? `${formatNumber(toCome(l))} ${l.unit}` : 'None'), textStyle: (l) => (toCome(l) > 0 ? { color: colors.danger, fontWeight: '600' } : undefined) },
  ];
  const callCols: Column<FollowUp>[] = [
    { key: 'said', label: 'Calls And Messages', width: 380, render: (f) => <Two title={f.remarks} sub={[howText(f), f.supplierResponse].filter(Boolean).join('. ')} /> },
    { key: 'by', label: 'By', width: 150, render: (f) => f.responsible.name },
    { key: 'date', label: 'Date', width: 130, render: (f) => dayMonth(f.followUpDate) },
  ];

  const call = <Button title={wide ? 'Call Supplier' : 'Call'} icon="phone" onPress={() => phone && callSupplier(phone)} style={wide ? undefined : st.grow} testID="po-call" />;
  const buttons = wide ? (
    <>
      <Button title="Excel" icon="download" variant="outline" onPress={excel} testID="po-excel" />
      <Button title="PDF" icon="download" variant="outline" onPress={() => void printDoc('po', id).catch((e) => setError(errorText(e)))} testID="po-print" />
      {live && po.lots.length === 0 ? <Button title="Cancel Order" variant="outline" onPress={() => { setMode('cancel'); setError(''); }} testID="cancel-po" /> : null}
      {phone ? call : null}
    </>
  ) : null;
  const stepsPanel = (
    <Panel title={po.vendor?.name ?? 'Supplier'} footer={live && !received ? <Button title="Remind Me Tomorrow" variant="outline" onPress={() => void remindTomorrow()} testID="po-remind-tomorrow" /> : null}>
      <Steps items={steps} testID="po-steps" />
    </Panel>
  );
  const addCall = live ? <AddCall purchaseOrderId={id} onSaved={load} /> : null;
  const last = calls[0];

  return (
    <AppScreen title={po.number} help={wide ? undefined : 'What came and what is late'} onBack={back} right={buttons} scrollRef={scroll} testID="po-detail-screen"
      footer={wide || !live ? null : <><Button title="Add Note" variant="outline" onPress={() => scroll.current?.scrollTo({ y: noteTop.current, animated: true })} style={st.grow} testID="po-add-note" />{phone ? call : null}</>}>
      {message ? <Done message={message} testID="po-message" /> : null}
      {error && !mode ? <ErrorBanner message={error} /> : null}
      {po.status === 'cancelled' ? <Text style={st.bad}>This order was cancelled. {po.cancelReason}</Text> : null}
      {wide ? (
        <Split
          main={(
            <>
              <DataTable columns={cols} rows={po.lines} keyOf={(l) => l.id} testID="po-lines" />
              {calls.length ? <DataTable columns={callCols} rows={calls} keyOf={(f) => f.id} testID="po-calls" /> : null}
              {addCall}
            </>
          )}
          side={stepsPanel}
        />
      ) : (
        <>
          {stepsPanel}
          <List items={po.lines.map((l) => ({ key: l.id, title: l.description, sub: toCome(l) <= 0 ? 'All came' : came(l) ? `${formatNumber(came(l))} came, ${formatNumber(toCome(l))} to come` : 'None came yet', right: `${formatNumber(l.qty)} ${l.unit}` }))} testID="po-lines" />
          {last ? <Panel title="Last Call"><Text style={styles.text}>{last.remarks}</Text><Text style={styles.muted}>{[last.responsible.name, dayMonth(last.followUpDate), howText(last)].filter(Boolean).join(', ')}</Text></Panel> : null}
          <View onLayout={(e) => { noteTop.current = e.nativeEvent.layout.y; }}>{addCall}</View>
        </>
      )}

      <Text style={styles.sectionTitle} accessibilityRole="header">More</Text>
      <Panel title="Deliveries" right={live && po.lines.some((l) => l.pending > 0) ? <Button title="Supplier Sent Material" variant="outline" onPress={() => { setMode('dispatch'); setMessage(''); }} testID="record-dispatch" /> : null}>
        <Text style={styles.text} testID="po-status">{DELIVERY_LABEL[po.deliveryStatus]}{isLate(po) ? `, ${plural(daysLate(po.expectedDate), 'day')} late` : ''}</Text>
        {po.custodyWarehouseName ? <Text style={styles.muted} testID="po-custody">{po.custodyWarehouseName} keeps the record of what comes to site.</Text> : null}
        <Lines items={po.lots.map((lot) => ({
          label: `Lot ${lot.lotNo}, Challan ${lot.challanNo}`, sub: [lot.vehicleNo, lot.lines.map((x) => `${x.description}, ${formatNumber(x.qty)} ${x.unit}`).join('; ')].filter(Boolean).join('. '),
          value: lot.receivedAt ? `Came ${dayMonth(lot.receivedAt)}` : `Sent ${dayMonth(lot.dispatchDate)}`, testID: `lot-${lot.lotNo}`,
        }))} />
        {po.lines.map((l) => (
          <View key={l.id} testID={`po-line-${l.serialNo}`}>
            <Text style={styles.title}>{l.description}</Text>
            {/* Sent by the supplier and counted at site differ after a short delivery or an approved extra one. */}
            <Text style={styles.muted} testID={`po-delivery-${l.serialNo}`}>
              Rate {rupees(l.rate)}, ordered {formatNumber(l.qty)}, sent <Text testID={`po-sent-${l.serialNo}`}>{formatNumber(l.delivery?.sent ?? l.dispatched)}</Text>
              {l.delivery ? <>, on the way {formatNumber(l.delivery.inTransit ?? 0)}, came <Text testID={`po-received-${l.serialNo}`}>{formatNumber(l.delivery.accepted)}</Text>, damaged {formatNumber(l.delivery.damaged ?? 0)}, short {formatNumber(l.delivery.short ?? 0)}</> : null}
            </Text>
          </View>
        ))}
      </Panel>
      {more ? <PoProcurementPanel po={more} onChanged={load} /> : null}
      <Panel title="My Reminders"><SetReminder module="purchase_order" recordId={po.id} recordLabel={po.number} onOpenAll={() => navigation.navigate('Reminders')} testID="po-reminder" /></Panel>
      {wide ? null : (
        <View style={styles.row}>
          <Button title="Excel" icon="download" variant="outline" onPress={excel} testID="po-excel" />
          <Button title="PDF" icon="download" variant="outline" onPress={() => void printDoc('po', id).catch((e) => setError(errorText(e)))} testID="po-print" />
          {live && po.lots.length === 0 ? <Button title="Cancel Order" variant="outline" onPress={() => { setMode('cancel'); setError(''); }} testID="cancel-po" /> : null}
        </View>
      )}

      {mode === 'dispatch' ? <DispatchForm po={po} onClose={() => setMode('')} onSaved={(next, lotNo) => { setPo(next); setMode(''); setMessage(`Lot ${lotNo} is saved. The site team got a message.`); void load(); }} /> : null}
      {mode === 'cancel' ? (
        <Dialog title={`Cancel ${po.number}?`} help="The items go back to the list of things to buy." onClose={() => setMode('')}
          footer={<><Button title="Keep Order" variant="outline" onPress={() => setMode('')} /><Button title="Cancel Order" onPress={doCancel} loading={busy} style={st.danger} testID="po-cancel-confirm" /></>}>
          {error ? <ErrorBanner message={error} /> : null}
          <TextField label="Why?" value={reason} onChangeText={setReason} testID="po-cancel-reason" />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const st = StyleSheet.create({
  bad: { fontSize: 15, color: colors.danger, fontWeight: '600' },
  danger: { backgroundColor: colors.danger },
  grow: { flex: 1 },
});
