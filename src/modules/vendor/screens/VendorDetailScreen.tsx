import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { openBlob, saveBlob } from '../../../shared/download';
import { formatDate } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, Panel, Row, Split, Stat, useWide } from '../../../shared/ui/page';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { useData } from '../../inventory/ui';
import { PickFirst, requestsToBuy } from '../../procurement/components/PickFirst';
import { errorText, styles } from '../../procurement/ui';
import { purchaseOrderApi } from '../../purchaseOrder/api/purchaseOrderApi';
import type { PurchaseOrder } from '../../purchaseOrder/types';
import { plural, rupees, whereIsIt } from '../../purchaseOrder/where';
import { canSeePayables, supplierPaymentApi } from '../../supplierPayment/supplierPaymentApi';
import { vendorApi } from '../api/vendorApi';
import { VendorContacts } from '../components/VendorContacts';
import { VendorDocumentUpload } from '../components/VendorDocumentUpload';
import { VendorHistorySection, VendorPerformanceSection } from '../components/VendorInsights';
import { VendorForm } from '../VendorForm';
import type { VendorDocument } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'VendorDetail'>;
const DAY = 86400000;
const RECENT = 6;
const expiry = (until: string | null) => {
  if (!until) return null;
  const days = Math.floor((new Date(until).getTime() - Date.now()) / DAY);
  return days < 0 ? { text: `ended ${formatDate(until)}`, style: styles.danger } : days <= 30 ? { text: `ends ${formatDate(until)}, in ${plural(days, 'day')}`, style: styles.warn } : { text: `good till ${formatDate(until)}`, style: styles.muted };
};
const cameText = (o: PurchaseOrder) => { const t = whereIsIt(o).text.replace(/^Received /, '').replace(/ received$/, ''); return t.charAt(0).toUpperCase() + t.slice(1); };

// One supplier: contact and papers, figures and recent orders; everything else is under More.
export function VendorDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const wide = useWide(900);
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState('');
  const [opening, setOpening] = useState('');
  const seesMoney = canSeePayables(user);
  const load = useCallback(async () => {
    const [detail, history, performance, orders, bills] = await Promise.all([
      vendorApi.detail(id), vendorApi.history(id), vendorApi.performance(id), purchaseOrderApi.list().catch(() => []), seesMoney ? supplierPaymentApi.openInvoices(id).catch(() => null) : null,
    ]);
    return { detail, history, performance, bills, orders: orders.filter((o) => o.vendor?.id === id).slice(0, RECENT) };
  }, [id, seesMoney]);
  const { data, error, reload } = useData(load);

  const back = () => navigation.navigate('Vendors');
  if (error) return <AppScreen title="Supplier" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title="Supplier" onBack={back}><Skeleton kind="record" /></AppScreen>;
  const { detail: v, performance: p, bills } = data;
  const owed = bills?.reduce((t, b) => t + b.outstanding, 0) ?? 0;

  const openPaper = async (d: VendorDocument) => {
    setOpening(d.id); setProblem('');
    try {
      const file = await vendorApi.document(v.id, d.id);
      if (!openBlob(file) && !saveBlob(file, d.name)) setProblem('Papers can be opened in the browser only.');
    } catch (e) { setProblem(errorText(e, 'Could not open the paper')); } finally { setOpening(''); }
  };
  const setActive = (isActive: boolean) => { setProblem(''); vendorApi.update(v.id, { isActive }).then(() => reload()).catch((e: unknown) => setProblem(errorText(e))); };

  const cols: Column<PurchaseOrder>[] = [
    { key: 'number', label: 'Recent Orders', width: 130, render: (o) => o.number, textStyle: () => ({ fontWeight: '600' }) },
    { key: 'project', label: 'Project', width: 220, render: (o) => o.projectName ?? '' },
    { key: 'amount', label: 'Amount', width: 120, align: 'right', render: (o) => rupees(o.total) },
    { key: 'came', label: 'Came', width: 170, render: cameText, textStyle: (o) => (whereIsIt(o).bad ? styles.danger : undefined) },
  ];
  const grow = wide ? undefined : { flex: 1 };
  const buttons = (
    <>
      <Button title="Edit" variant="outline" onPress={() => setEditing(true)} style={grow} testID="vendor-edit" />
      {can(user, PERMS.PURCHASE_MANAGE) ? <PickFirst title="New Order" icon="plus" style={grow} ask="New Order For Which Request?" empty="No approved request has anything left to buy." load={requestsToBuy()} onPick={(requisitionId) => navigation.navigate('NewPurchaseOrder', { requisitionId })} testID="vendor-new-order" /> : null}
    </>
  );

  const contact = (
    <Panel title="Contact">
      <Lines items={[
        { label: 'Person', value: v.contactPerson ?? 'None' },
        { label: 'Phone', value: v.phone ?? 'None' },
        ...(v.email ? [{ label: 'E-mail', value: v.email }] : []),
        { label: 'GST', value: v.gstin ?? 'None' },
        { label: 'Payment', value: v.paymentTerms ?? `${v.paymentTermsDays ?? 30} Days` },
        { label: 'Address', value: [v.address, v.city].filter(Boolean).join(', ') || 'None' },
      ]} />
    </Panel>
  );
  const papers = (
    <Panel title="Papers" testID="vendor-documents">
      {v.documents.length === 0 ? <Text style={styles.muted}>No papers yet.</Text> : null}
      {v.documents.map((d) => {
        const e = expiry(d.validUntil);
        return (
          <View key={d.id} style={st.paper} testID={`vendor-doc-${d.id}`}>
            <View style={st.flex}><Text style={styles.text}>{d.label || d.name}</Text>{e ? <Text style={e.style}>{e.text}</Text> : null}</View>
            <Button title="Open" variant="outline" onPress={() => void openPaper(d)} loading={opening === d.id} testID={`vendor-doc-open-${d.id}`} />
          </View>
        );
      })}
    </Panel>
  );
  const good = Math.round(((p.onTimePct ?? 0) * p.onTimeChecked) / 100);

  return (
    <AppScreen title={v.name} onBack={back} right={wide ? buttons : null} footer={wide ? null : buttons} testID="vendor-detail-screen">
      {problem ? <ErrorBanner message={problem} /> : null}
      {v.isActive ? null : <Text style={styles.warn}>We do not use this supplier now. It cannot be chosen for new orders.</Text>}
      <Split sideFirst={wide}
        side={<>{contact}{papers}</>}
        main={(
          <>
            <Row>
              <Stat label="Orders" value={String(v.activity.purchaseOrders)} sub={`${v.activity.openPurchaseOrders} still open`} />
              <Stat label="On Time" value={p.onTimeChecked ? `${p.onTimePct}%` : 'None Yet'} sub={p.onTimeChecked ? `${good} of ${p.onTimeChecked} orders` : undefined} />
              {bills ? <Stat label="To Pay" value={owed ? rupees(owed) : 'None'} sub={plural(bills.length, 'bill')} onPress={() => navigation.navigate('SupplierLedger', { vendorId: v.id })} /> : null}
            </Row>
            <DataTable columns={cols} rows={data.orders} keyOf={(o) => o.id} testID="vendor-orders" empty="No orders yet." onRowPress={(o) => navigation.navigate('PurchaseOrderDetail', { id: o.id })} phoneRow={(o) => ({ title: o.number, sub: [o.projectName, cameText(o)].filter(Boolean).join(', '), right: rupees(o.total) })} />
          </>
        )}
      />
      <Text style={styles.sectionTitle} accessibilityRole="header">More</Text>
      <View style={styles.row}>
        {seesMoney ? <Button title="Account Of This Supplier" variant="outline" onPress={() => navigation.navigate('SupplierLedger', { vendorId: v.id })} testID="vendor-ledger" /> : null}
        <Button title={v.isActive ? 'Stop Using This Supplier' : 'Use Again'} variant="outline" onPress={() => setActive(!v.isActive)} testID="vendor-active" />
      </View>
      <Panel title="Add A Paper"><VendorDocumentUpload vendorId={v.id} onUploaded={() => void reload()} /></Panel>
      <VendorContacts vendorId={v.id} contacts={v.contacts} onChanged={() => void reload()} />
      <VendorPerformanceSection p={p} />
      <VendorHistorySection h={data.history} />
      {editing ? <Dialog title={`Edit ${v.name}`} width={860} onClose={() => setEditing(false)}><VendorForm existing={v} onSaved={() => { setEditing(false); void reload(); }} onCancel={() => setEditing(false)} /></Dialog> : null}
    </AppScreen>
  );
}

const st = StyleSheet.create({
  paper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
});
