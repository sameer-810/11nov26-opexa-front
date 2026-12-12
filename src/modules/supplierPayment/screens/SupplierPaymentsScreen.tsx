import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { formatDate, formatMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { useData } from '../../inventory/ui';
import { canPaySuppliers, MODE_LABEL, STATUS_LABEL, statusTone, supplierPaymentApi, type SupplierPayment, type SupplierPaymentStatus } from '../supplierPaymentApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SupplierPayments'>;
type Filter = 'all' | 'advance' | SupplierPaymentStatus;
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'submitted', label: 'Waiting for approval' }, { value: 'approved', label: 'To pay' },
  { value: 'paid', label: 'Paid' }, { value: 'advance', label: 'Advances to adjust' }, { value: 'cancelled', label: 'Cancelled' },
];

const live = (p: SupplierPayment) => p.status !== 'cancelled';
const sum = (rs: SupplierPayment[], f: (p: SupplierPayment) => number) => formatMoney(rs.filter(live).reduce((t, p) => t + f(p), 0));
const COLS: Column<SupplierPayment>[] = [
  { key: 'number', label: 'Payment no.', width: 120, render: (p) => p.number, sort: (p) => p.number },
  { key: 'date', label: 'Date', width: 110, render: (p) => formatDate(p.date), sort: (p) => p.date },
  { key: 'vendor', label: 'Supplier', width: 190, render: (p) => p.vendor?.name ?? '—', sort: (p) => p.vendor?.name },
  { key: 'mode', label: 'Mode / ref.', width: 150, render: (p) => `${MODE_LABEL[p.mode]}${p.reference ? ` ${p.reference}` : ''}` },
  { key: 'amount', label: 'Amount', width: 120, align: 'right', render: (p) => formatMoney(p.amount), csv: (p) => p.amount, sort: (p) => p.amount, total: (rs) => sum(rs, (p) => p.amount) },
  { key: 'tds', label: 'TDS', width: 100, align: 'right', render: (p) => (p.tds ? formatMoney(p.tds) : '—'), csv: (p) => p.tds, total: (rs) => sum(rs, (p) => p.tds) },
  { key: 'against', label: 'Against invoices', width: 200, render: (p) => p.allocations.map((a) => a.invoiceNumber).join(', ') || 'on account' },
  { key: 'advance', label: 'Advance', width: 120, align: 'right', render: (p) => (p.isAdvance && live(p) ? <StatusChip label={formatMoney(p.onAccount)} tone="warning" /> : '—'), csv: (p) => (p.isAdvance && live(p) ? p.onAccount : 0), sort: (p) => p.onAccount, total: (rs) => sum(rs, (p) => (p.isAdvance ? p.onAccount : 0)) },
  { key: 'status', label: 'Status', width: 160, render: (p) => <StatusChip label={STATUS_LABEL[p.status]} tone={statusTone(p.status)} />, csv: (p) => STATUS_LABEL[p.status], search: (p) => STATUS_LABEL[p.status], sort: (p) => p.status },
];

export function SupplierPaymentsScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const vendorId = route.params?.vendorId;
  const fetcher = useCallback(() => supplierPaymentApi.list({ vendorId, ...(filter === 'advance' ? { advance: 'true' as const } : filter === 'all' ? {} : { status: filter }) }), [filter, vendorId]);
  const { data, error, reload } = useData(fetcher);
  if (error) return <AppScreen title="Supplier payments" onBack={() => navigation.navigate('Payables')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  return (
    <AppScreen title="Supplier payments" onBack={() => navigation.navigate('Payables')} right={canPaySuppliers(user) ? <Button title="New payment" onPress={() => navigation.navigate('SupplierPaymentForm', vendorId ? { vendorId } : undefined)} testID="spay-list-new" /> : null} testID="supplier-payments-screen">
      <ChoiceChips label="Show" value={filter} onChange={(v) => setFilter(v as Filter)} options={FILTERS} testID="spay-filter" />
      {!data ? <ActivityIndicator /> : null}
      {data ? (
        <DataTable columns={COLS} rows={data} keyOf={(p) => p.id} serial testID="spay-table" rowTestID={(p) => `spay-${p.number}`} onRowPress={(p) => navigation.navigate('SupplierPaymentDetail', { id: p.id })}
          search={q} toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="Payment no., supplier, reference" testID="spay-search" />}
          empty="No supplier payments" exportName="Supplier payments" footLabel="Total" />
      ) : null}
    </AppScreen>
  );
}
