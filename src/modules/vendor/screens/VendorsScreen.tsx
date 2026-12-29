import { useCallback, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Bar, Progress, QuickLinks, SearchBox, Two, useWide } from '../../../shared/ui/page';
import { useSearchText } from '../../../shared/hooks/useDebouncedValue';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { useOnTime } from '../../procurement/onTime';
import { purchaseOrderApi } from '../../purchaseOrder/api/purchaseOrderApi';
import { rupees } from '../../purchaseOrder/where';
import { canSeePayables, supplierPaymentApi } from '../../supplierPayment/supplierPaymentApi';
import { vendorApi } from '../api/vendorApi';
import { VendorForm } from '../VendorForm';
import type { Vendor } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Vendors'>;
const sells = (v: Vendor) => v.materials.join(', ') || v.category || '';

export function VendorsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const wide = useWide(600);
  const [vendors, setVendors] = useState<Vendor[] | null>(null);
  const [many, setMany] = useState(false);
  const [orders, setOrders] = useState<Record<string, number> | null>(null);
  const [toPay, setToPay] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const typed = useSearchText(search);
  const q = typed.length > 1 ? typed : '';
  const newest = useRef(0); // a late answer to an earlier search is dropped
  const onTime = useOnTime();
  const seesMoney = canSeePayables(user);

  const load = useCallback(async () => {
    const mine = ++newest.current;
    setError('');
    try {
      const rows = await vendorApi.list({ q: q || undefined });
      if (mine !== newest.current) return;
      setVendors(rows);
      if (!q) setMany(rows.length > 8);
    } catch (e) {
      if (mine === newest.current) setError(e instanceof ApiError ? e.message : 'Could not load the suppliers');
    }
  }, [q]);
  useFocusEffect(useCallback(() => void load(), [load]));
  // Orders and money still to pay are extra: the list is shown without waiting for them.
  useFocusEffect(useCallback(() => {
    purchaseOrderApi.list().then((rows) => {
      const n: Record<string, number> = {};
      rows.forEach((o) => { if (o.vendor && o.status !== 'cancelled') n[o.vendor.id] = (n[o.vendor.id] ?? 0) + 1; });
      setOrders(n);
    }).catch(() => undefined);
    if (seesMoney) supplierPaymentApi.payables().then((p) => setToPay(Object.fromEntries(p.vendors.map((v) => [v.vendorId, v.outstanding])))).catch(() => undefined);
  }, [seesMoney]));

  const open = (v: Vendor) => navigation.navigate('VendorDetail', { id: v.id });
  const timeText = (v: Vendor) => { const t = onTime[v.id]; return t ? `${t.good} of ${t.of}` : ''; };
  const payText = (v: Vendor) => (toPay ? (toPay[v.id] > 0 ? rupees(toPay[v.id]) : 'None') : '');
  const cols: Column<Vendor>[] = [
    { key: 'name', label: 'Supplier', width: 220, render: (v) => <Two title={v.name} sub={v.contactPerson ?? v.phone} />, csv: (v) => v.name, sort: (v) => v.name },
    { key: 'sells', label: 'Sells', width: 220, render: (v) => (v.isActive ? sells(v) : <StatusChip label="Not Used Now" tone="neutral" />), csv: sells, sort: sells },
    { key: 'time', label: 'On Time', width: 190, render: (v) => { const t = onTime[v.id]; return t ? <Progress value={t.pct} label={timeText(v)} /> : 'No delivery yet'; }, csv: timeText, sort: (v) => onTime[v.id]?.pct ?? -1 },
    { key: 'orders', label: 'Orders', width: 90, align: 'right', render: (v) => (orders ? orders[v.id] ?? 0 : ''), sort: (v) => orders?.[v.id] ?? 0 },
    { key: 'pay', label: 'To Pay', width: 120, align: 'right', hidden: !seesMoney, render: payText, sort: (v) => toPay?.[v.id] ?? 0 },
    { key: 'open', label: '', width: 110, align: 'right', noExport: true, render: (v) => <Button title="Open" variant="outline" onPress={() => open(v)} /> },
  ];
  const add = <Button title="Add Supplier" icon="plus" onPress={() => setAdding(true)} style={wide ? undefined : { flex: 1 }} testID="add-vendor" />;

  return (
    <AppScreen title="Suppliers" onBack={() => navigation.navigate('Dashboard')} right={wide ? add : null} footer={wide ? null : add} testID="vendors-screen">
      {many || q ? <Bar><SearchBox label="Search suppliers" value={search} onChange={setSearch} placeholder="Name, city or what they sell" testID="vendor-search" /></Bar> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!vendors && !error ? <Skeleton /> : null}
      {vendors ? (
        <DataTable exportName="Suppliers" columns={cols} rows={vendors} keyOf={(v) => v.id} testID="vendors" empty={q ? 'No supplier matches.' : 'No suppliers yet. Choose Add Supplier.'} rowTestID={(v) => `vendor-${v.name}`} rowStyle={(v) => (!v.isActive ? styles.off : undefined)} onRowPress={open}
          phoneRow={(v) => ({ title: v.name, sub: [sells(v), timeText(v) && `on time ${timeText(v)}`, v.isActive ? '' : 'not used now'].filter(Boolean).join(', ') || v.contactPerson, right: toPay?.[v.id] ? payText(v) : undefined })} />
      ) : null}
      {vendors || error ? <QuickLinks items={[{ label: 'Compare All Suppliers', onPress: () => navigation.navigate('VendorRanking'), testID: 'vendor-ranking' }]} /> : null}
      {adding ? <Dialog title="Add Supplier" width={860} onClose={() => setAdding(false)}><VendorForm onSaved={() => { setAdding(false); void load(); }} onCancel={() => setAdding(false)} /></Dialog> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({ off: { opacity: 0.6 } });
