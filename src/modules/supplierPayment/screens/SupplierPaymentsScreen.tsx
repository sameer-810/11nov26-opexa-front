import { useCallback, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useMorePages } from '../../../shared/api/pages';
import { useAuth } from '../../../shared/store/useAuthStore';
import { formatDate } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, SearchBox, Tabs, Two, useWide } from '../../../shared/ui/page';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { OlderRows } from '../../../shared/ui/OlderRows';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { useData } from '../../inventory/ui';
import { rupees } from '../../purchaseOrder/where';
import { canPaySuppliers, MODE_LABEL, STATUS_LABEL, statusTone, supplierPaymentApi, type SupplierPayment, type SupplierPaymentStatus } from '../supplierPaymentApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SupplierPayments'>;
type Filter = 'all' | 'advance' | SupplierPaymentStatus;
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'submitted', label: 'Waiting' }, { value: 'approved', label: 'To Pay' },
  { value: 'paid', label: 'Paid' }, { value: 'advance', label: 'Advances' }, { value: 'cancelled', label: 'Cancelled' },
];

const live = (p: SupplierPayment) => p.status !== 'cancelled';
const sum = (rs: SupplierPayment[], f: (p: SupplierPayment) => number) => rupees(rs.filter(live).reduce((t, p) => t + f(p), 0));
const advance = (p: SupplierPayment) => (p.isAdvance && live(p) ? p.onAccount : 0);
const billsOf = (p: SupplierPayment) => p.allocations.map((a) => a.invoiceNumber).join(', ') || 'Advance';
const COLS: Column<SupplierPayment>[] = [
  { key: 'vendor', label: 'Supplier', width: 220, render: (p) => <Two title={p.vendor?.name ?? ''} sub={p.number} />, csv: (p) => p.vendor?.name ?? '', search: (p) => `${p.vendor?.name ?? ''} ${p.number} ${p.reference}`, sort: (p) => p.vendor?.name },
  { key: 'bills', label: 'Bills', width: 180, render: billsOf },
  { key: 'date', label: 'Date', width: 120, render: (p) => formatDate(p.date), sort: (p) => p.date },
  { key: 'mode', label: 'Pay By', width: 160, render: (p) => [MODE_LABEL[p.mode], p.reference].filter(Boolean).join(', ') },
  { key: 'amount', label: 'Amount', width: 130, align: 'right', render: (p) => (p.tds ? <Two title={rupees(p.amount)} sub={`TDS ${rupees(p.tds)}`} /> : rupees(p.amount)), csv: (p) => p.amount, sort: (p) => p.amount, total: (rs) => sum(rs, (p) => p.amount) },
  { key: 'advance', label: 'Advance Left', width: 130, align: 'right', render: (p) => (advance(p) ? rupees(advance(p)) : 'None'), csv: advance, sort: advance, total: (rs) => sum(rs, advance) },
  { key: 'status', label: 'Status', width: 170, render: (p) => <StatusChip label={STATUS_LABEL[p.status]} tone={statusTone(p.status)} />, csv: (p) => STATUS_LABEL[p.status], search: (p) => STATUS_LABEL[p.status], sort: (p) => p.status },
];

export function SupplierPaymentsScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const vendorId = route.params?.vendorId;
  const [pages, more] = useMorePages(`${filter} ${vendorId}`);
  const fetcher = useCallback(() => supplierPaymentApi.pages({ vendorId, ...(filter === 'advance' ? { advance: 'true' as const } : filter === 'all' ? {} : { status: filter }) }, pages), [filter, vendorId, pages]);
  const { data, error, reload } = useData(fetcher);
  const wide = useWide(900);
  const add = canPaySuppliers(user) ? <Button title="New Payment" icon="plus" onPress={() => navigation.navigate('SupplierPaymentForm', vendorId ? { vendorId } : undefined)} style={wide ? undefined : { flex: 1 }} testID="spay-list-new" /> : null;
  if (error) return <AppScreen title="Payments To Suppliers" onBack={() => navigation.navigate('Payables')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  return (
    <AppScreen title="Payments To Suppliers" onBack={() => navigation.navigate('Payables')} right={wide ? add : null} footer={wide ? null : add} testID="supplier-payments-screen">
      <Bar>
        <Tabs label="Show" value={filter} onChange={(v) => setFilter(v as Filter)} options={FILTERS} testID="spay-filter" />
        {data && data.items.length > 8 ? <SearchBox label="Search payments" value={q} onChange={setQ} placeholder="Supplier, payment or bill" testID="spay-search" /> : null}
      </Bar>
      {!data ? <Skeleton /> : null}
      {data ? (
        <DataTable columns={COLS} rows={data.items} keyOf={(p) => p.id} testID="spay-table" rowTestID={(p) => `spay-${p.number}`} onRowPress={(p) => navigation.navigate('SupplierPaymentDetail', { id: p.id })}
          search={q} empty="No payments here." exportName="Payments to suppliers" footLabel={data.more ? 'Total Of These' : 'Total'}
          phoneRow={(p) => ({ title: p.vendor?.name ?? p.number, sub: `${rupees(p.amount)}, ${formatDate(p.date)}, ${billsOf(p)}`, right: <StatusChip label={STATUS_LABEL[p.status]} tone={statusTone(p.status)} /> })} />
      ) : null}
      {data ? <OlderRows of={data} pages={pages} onMore={more} testID="spay-older" /> : null}
    </AppScreen>
  );
}
