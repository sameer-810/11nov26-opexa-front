import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { todayLocal } from '../../../shared/format';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { colors } from '../../../shared/designSystem';
import { downloadCsv } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Bar, Panel, SearchBox, Tabs, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { useData } from '../../inventory/ui';
import { procurementApi } from '../../procurement/api/procurementApi';
import { styles } from '../../procurement/ui';
import { dayMonth, plural, rupees } from '../../purchaseOrder/where';
import { PaymentPage } from '../components/PaymentPage';
import { AGEING_LABEL, canPaySuppliers, supplierPaymentApi, type Ageing, type VendorPayable } from '../supplierPaymentApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Payables'>;
// One bill of a supplier. ready: approved, so it can be paid; the others must still be checked.
type Bill = { id: string; vendorId: string; vendorName: string; number: string; due: string | null; late: number; amount: number; ready: boolean; payable: boolean };
type Paying = { vendorId: string; billId?: string };
type Late = { id: string; vendorName: string | null; number: string; dueDate: string; daysOverdue: number; outstanding: number };
const TO_CHECK = ['submitted', 'under_verification', 'matched', 'mismatch'];
const ageingText = (a: Ageing) => (Object.keys(AGEING_LABEL) as (keyof Ageing)[]).filter((k) => a[k] > 0).map((k) => `${AGEING_LABEL[k]} ${rupees(a[k])}`).join(', ') || 'Nothing to pay';

async function loadBills(vendors: VendorPayable[]): Promise<Bill[]> {
  const [open, booked] = await Promise.all([
    Promise.all(vendors.filter((v) => v.outstanding > 0).map((v) => supplierPaymentApi.openInvoices(v.vendorId))),
    procurementApi.invoices().catch(() => []),
  ]);
  return [
    ...open.flat().map((i) => ({ id: i.id, vendorId: i.vendorId, vendorName: i.vendorName ?? '', number: i.number, due: i.dueDate, late: i.daysOverdue, amount: i.outstanding, ready: true, payable: i.payableNow > 0 })).sort((a, b) => a.due.localeCompare(b.due)),
    ...booked.filter((i) => TO_CHECK.includes(i.status)).map((i) => ({ id: i.id, vendorId: i.vendor?.id ?? '', vendorName: i.vendor?.name ?? '', number: i.number, due: null, late: 0, amount: i.total, ready: false, payable: false })),
  ];
}

const money = (f: (v: VendorPayable) => number, label: string, key: string): Column<VendorPayable> => ({ key, label, width: 120, align: 'right', render: (v) => (f(v) ? rupees(f(v)) : 'None'), csv: f, sort: f, total: (rs) => rupees(rs.reduce((t, v) => t + f(v), 0)) });
const VENDOR_COLS: Column<VendorPayable>[] = [
  { key: 'vendor', label: 'Supplier', width: 220, render: (v) => <Two title={v.vendorName ?? ''} sub={`${v.termsDays} days to pay. ${ageingText(v.ageing)}`} />, csv: (v) => v.vendorName ?? '', sort: (v) => v.vendorName, search: (v) => v.vendorName },
  money((v) => v.invoiced, 'Billed', 'invoiced'),
  { ...money((v) => v.paid, 'Paid', 'paid'), render: (v) => (v.tds ? `${rupees(v.paid)}, TDS ${rupees(v.tds)}` : v.paid ? rupees(v.paid) : 'None') },
  money((v) => v.outstanding, 'To Pay', 'outstanding'),
  money((v) => v.overdue, 'Late', 'overdue'),
  money((v) => v.advanceUnadjusted, 'Advance Given', 'advance'),
  money((v) => v.netPayable, 'Left To Pay', 'net'),
];

const LATE_COLS: Column<Late>[] = [
  { key: 'vendor', label: 'Supplier', width: 220, render: (o) => o.vendorName ?? '', sort: (o) => o.vendorName },
  { key: 'bill', label: 'Late Bills', width: 130, render: (o) => o.number, sort: (o) => o.number },
  { key: 'due', label: 'Due', width: 200, render: (o) => `${dayMonth(o.dueDate)}, ${plural(o.daysOverdue, 'day')} late`, sort: (o) => o.dueDate, textStyle: () => ({ color: colors.danger, fontWeight: '600' }) },
  { key: 'amount', label: 'To Pay', width: 130, align: 'right', render: (o) => rupees(o.outstanding), sort: (o) => o.outstanding },
];

// Bills to pay; paying one opens its own page. Below: what each supplier is owed and since when.
export function PayablesScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const wide = useWide();
  const pays = canPaySuppliers(user);
  const [basis, setBasis] = useState<'invoice' | 'due'>('invoice');
  const [q, setQ] = useState('');
  const page = useRowPage(navigation, route); // the payment being made: "supplier~bill"
  const fetcher = useCallback(() => supplierPaymentApi.payables({ basis }), [basis]);
  const { data, error, reload } = useData(fetcher);
  const vendors = data?.vendors;
  const billFetch = useCallback(async () => (vendors ? loadBills(vendors) : null), [vendors]);
  const { data: bills, error: billError, reload: reloadBills } = useData(billFetch);

  useEffect(() => navigation.addListener?.('focus', () => { void reload(); }), [navigation, reload]);

  if (error) return <AppScreen title="Pay Suppliers" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (page.open) {
    const [vendorId, billId] = page.open.split('~');
    return <PaymentPage vendorId={vendorId} billId={billId} onSaved={(id) => navigation.replace('SupplierPaymentDetail', { id })} onBack={page.hide} />;
  }
  const pay = (p: Paying) => (p.billId ? page.show(`${p.vendorId}~${p.billId}`) : navigation.navigate('SupplierPaymentForm', { vendorId: p.vendorId }));
  const openBill = (b: Bill) => navigation.navigate('SupplierInvoiceDetail', { id: b.id });
  const due = (b: Bill) => (!b.due ? 'After approval' : b.late > 0 ? `${dayMonth(b.due)}, ${plural(b.late, 'day')} late` : dayMonth(b.due));
  const action = (b: Bill) => (!b.ready ? <StatusChip label="To Check" tone="info" /> : pays && b.payable ? <Button title="Pay" variant="outline" onPress={() => pay({ vendorId: b.vendorId, billId: b.id })} testID={`pay-bill-${b.number}`} /> : pays ? <StatusChip label="Being Paid" tone="neutral" /> : null);
  const cols: Column<Bill>[] = [
    { key: 'vendor', label: 'Supplier', width: 200, render: (b) => b.vendorName, sort: (b) => b.vendorName },
    { key: 'bill', label: 'Bill', width: 120, render: (b) => b.number, sort: (b) => b.number },
    { key: 'due', label: 'Due', width: 180, render: due, sort: (b) => b.due ?? '9', textStyle: (b) => (b.late > 0 ? { color: colors.danger, fontWeight: '600' } : undefined) },
    { key: 'amount', label: 'To Pay', width: 130, align: 'right', render: (b) => rupees(b.amount), csv: (b) => b.amount, sort: (b) => b.amount, total: (rs) => rupees(rs.reduce((t, b) => t + b.amount, 0)) },
    { key: 'act', label: '', width: 120, align: 'right', noExport: true, render: action },
  ];
  const excelOfSuppliers = () => {
    downloadCsv(`Suppliers to pay-${todayLocal()}`, { title: 'Suppliers to pay', head: ['Supplier', 'Days to pay', 'Billed', 'Paid', 'TDS', 'To pay', 'Late', 'Advance given', 'Left to pay', 'Since when'], rows: (vendors ?? []).map((v) => [v.vendorName ?? '', v.termsDays, v.invoiced, v.paid, v.tds, v.outstanding, v.overdue, v.advanceUnadjusted, v.netPayable, ageingText(v.ageing)]) });
  };
  const start = pays ? <Button title="New Payment" onPress={() => navigation.navigate('SupplierPaymentForm')} variant={wide ? 'outline' : 'primary'} style={wide ? undefined : { flex: 1 }} testID="new-supplier-payment" /> : null;
  const table = (
    <DataTable columns={cols} rows={bills ?? []} keyOf={(b) => b.id} testID="bills-table" rowTestID={(b) => `bill-${b.number}`} onRowPress={openBill} exportName="Pay suppliers" footLabel="Total" empty="Nothing to pay. Approved bills are shown here until they are paid."
      phoneRow={(b) => ({ title: `${b.vendorName}, ${b.number}`, sub: b.due ? (b.late > 0 ? due(b) : `Due ${due(b)}`) : due(b), right: rupees(b.amount), extra: action(b) ? <View style={styles.row}>{action(b)}</View> : undefined })} />
  );

  return (
    <AppScreen title="Pay Suppliers" onBack={() => navigation.navigate('Dashboard')} footer={wide ? null : start} testID="payables-screen">
      <HubTabs hub="finance" />
      {billError ? <ErrorState message={billError} onRetry={reloadBills} /> : null}
      {(!data || !bills) && !billError ? <Skeleton /> : null}
      {bills ? table : null}

      <Text style={styles.sectionTitle} accessibilityRole="header">More</Text>
      <View style={styles.row}>
        <Button title="All Payments" variant="outline" onPress={() => navigation.navigate('SupplierPayments')} testID="open-supplier-payments" />
        {wide ? start : null}
      </View>
      {data ? (
        <>
          {data.overdue.length ? <DataTable columns={LATE_COLS} rows={data.overdue} keyOf={(o) => o.id} onRowPress={(o) => navigation.navigate('SupplierInvoiceDetail', { id: o.id })} rowTestID={(o) => `overdue-${o.number}`} testID="overdue-table" /> : null}
          <Panel title="What Each Supplier Is Owed" right={<Button title="Excel" icon="download" variant="outline" onPress={excelOfSuppliers} testID="suppliers-excel" />}>
            <Bar>
              <Tabs label="Count days from" value={basis} onChange={(v) => setBasis(v as 'invoice' | 'due')} options={[{ value: 'invoice', label: 'From Bill Date' }, { value: 'due', label: 'From Due Date' }]} testID="payables-basis" />
              {data.vendors.length > 8 ? <SearchBox label="Search suppliers" value={q} onChange={setQ} placeholder="Supplier" testID="payables-search" /> : null}
            </Bar>
            <Text style={styles.text} testID="payables-ageing">{ageingText(data.totals.ageing)}</Text>
          </Panel>
          <DataTable
            columns={[...VENDOR_COLS, { key: 'act', label: '', width: 170, noExport: true, render: (v) => (
              <View style={styles.row}>
                <Button title="Account" variant="outline" onPress={() => navigation.navigate('SupplierLedger', { vendorId: v.vendorId })} testID={`ledger-${v.vendorName}`} />
                {pays && v.outstanding > 0 ? <Button title="Pay" variant="outline" onPress={() => pay({ vendorId: v.vendorId })} testID={`pay-vendor-${v.vendorName}`} /> : null}
              </View>
            ) }]}
            rows={data.vendors} keyOf={(v) => v.vendorId} onRowPress={(v) => navigation.navigate('SupplierLedger', { vendorId: v.vendorId })} testID="payables-table" rowTestID={(v) => `payable-${v.vendorName}`} search={q} empty="Nothing owed to suppliers." footLabel="Total"
          />
        </>
      ) : null}
    </AppScreen>
  );
}
