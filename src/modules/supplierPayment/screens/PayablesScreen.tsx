import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { formatDate, formatMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { TextField } from '../../../shared/ui/TextField';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { s, useData } from '../../inventory/ui';
import { AGEING_LABEL, canPaySuppliers, supplierPaymentApi, type Ageing, type OpenInvoice, type VendorPayable } from '../supplierPaymentApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Payables'>;
const ageingText = (a: Ageing) => (Object.keys(AGEING_LABEL) as (keyof Ageing)[]).filter((k) => a[k] > 0).map((k) => `${AGEING_LABEL[k]} ${formatMoney(a[k])}`).join(' · ') || 'Nothing outstanding';

const money = (f: (v: VendorPayable) => number, label: string, key: string, width = 120): Column<VendorPayable> => ({ key, label, width, align: 'right', render: (v) => (f(v) ? formatMoney(f(v)) : '—'), csv: f, sort: f, total: (rs) => formatMoney(rs.reduce((t, v) => t + f(v), 0)) });
const VENDOR_COLS: Column<VendorPayable>[] = [
  { key: 'vendor', label: 'Supplier', width: 190, render: (v) => v.vendorName ?? '—', sort: (v) => v.vendorName },
  money((v) => v.invoiced, 'Invoiced', 'invoiced'),
  money((v) => v.paid, 'Paid', 'paid'),
  money((v) => v.tds, 'TDS', 'tds', 100),
  money((v) => v.outstanding, 'Outstanding', 'outstanding', 130),
  money((v) => v.overdue, 'Overdue', 'overdue'),
  money((v) => v.advanceUnadjusted, 'Advance not adjusted', 'advance', 150),
  money((v) => v.netPayable, 'Net payable', 'net', 130),
  { key: 'terms', label: 'Terms', width: 90, align: 'right', render: (v) => `${v.termsDays} days`, sort: (v) => v.termsDays },
  { key: 'ageing', label: 'Ageing', width: 260, render: (v) => ageingText(v.ageing) },
];
const OVERDUE_COLS: Column<OpenInvoice>[] = [
  { key: 'vendor', label: 'Supplier', width: 190, render: (o) => o.vendorName ?? '—', sort: (o) => o.vendorName },
  { key: 'number', label: 'Invoice no.', width: 130, render: (o) => o.number, sort: (o) => o.number },
  { key: 'date', label: 'Invoice date', width: 110, render: (o) => formatDate(o.invoiceDate), sort: (o) => o.invoiceDate },
  { key: 'due', label: 'Due date', width: 110, render: (o) => formatDate(o.dueDate), sort: (o) => o.dueDate },
  { key: 'days', label: 'Overdue', width: 140, align: 'right', render: (o) => `overdue by ${o.daysOverdue} days`, csv: (o) => o.daysOverdue, sort: (o) => o.daysOverdue },
  { key: 'outstanding', label: 'Outstanding', width: 130, align: 'right', render: (o) => formatMoney(o.outstanding), csv: (o) => o.outstanding, sort: (o) => o.outstanding, total: (rs) => formatMoney(rs.reduce((t, o) => t + o.outstanding, 0)) },
];

// Supplier payables (4X): outstanding per supplier with ageing, advances not yet adjusted, and overdue invoices.
export function PayablesScreen({ navigation }: Props) {
  const { user } = useAuth();
  const pays = canPaySuppliers(user);
  const [basis, setBasis] = useState<'invoice' | 'due'>('invoice');
  const [q, setQ] = useState('');
  const fetcher = useCallback(() => supplierPaymentApi.payables({ basis }), [basis]);
  const { data, error, reload } = useData(fetcher);

  const right = (
    <View style={s.row}>
      <Button title="Payments" variant="outline" onPress={() => navigation.navigate('SupplierPayments')} testID="open-supplier-payments" />
      {pays ? <Button title="New payment" onPress={() => navigation.navigate('SupplierPaymentForm')} testID="new-supplier-payment" /> : null}
    </View>
  );
  if (error) return <AppScreen title="Supplier payables" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  return (
    <AppScreen title="Supplier payables" subtitle={data ? `Outstanding ${formatMoney(data.totals.outstanding)} · overdue ${formatMoney(data.totals.overdue)} · advances ${formatMoney(data.totals.advanceUnadjusted)}` : undefined} onBack={() => navigation.navigate('Dashboard')} right={right} testID="payables-screen">
      <HubTabs hub="finance" />
      <ChoiceChips label="Age by" value={basis} onChange={(v) => setBasis(v as 'invoice' | 'due')} options={[{ value: 'invoice', label: 'Invoice date' }, { value: 'due', label: 'Due date (payment terms)' }]} testID="payables-basis" />
      {!data ? <ActivityIndicator /> : null}
      {data ? <Text style={s.muted} testID="payables-ageing">{ageingText(data.totals.ageing)}</Text> : null}
      {data ? (
        <DataTable
          columns={[...VENDOR_COLS, { key: 'act', label: 'Actions', width: 170, noExport: true, render: (v) => (
            <View style={s.row}>
              <Button title="Ledger" variant="ghost" onPress={() => navigation.navigate('SupplierLedger', { vendorId: v.vendorId })} testID={`ledger-${v.vendorName}`} />
              {pays && v.outstanding > 0 ? <Button title="Pay" variant="outline" onPress={() => navigation.navigate('SupplierPaymentForm', { vendorId: v.vendorId })} testID={`pay-vendor-${v.vendorName}`} /> : null}
            </View>
          ) }]}
          rows={data.vendors} keyOf={(v) => v.vendorId} serial testID="payables-table" rowTestID={(v) => `payable-${v.vendorName}`}
          search={q} toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="Supplier" testID="payables-search" />}
          empty="Nothing owed to suppliers. Approved supplier invoices appear here until they are paid." exportName="Supplier payables" footLabel="Total"
        />
      ) : null}
      {data?.overdue.length ? <Text style={s.title}>Overdue invoices</Text> : null}
      {data?.overdue.length ? <DataTable columns={OVERDUE_COLS} rows={data.overdue} keyOf={(o) => o.id} serial testID="overdue-table" rowTestID={(o) => `overdue-${o.number}`} exportName="Overdue supplier invoices" footLabel="Total" /> : null}
    </AppScreen>
  );
}
