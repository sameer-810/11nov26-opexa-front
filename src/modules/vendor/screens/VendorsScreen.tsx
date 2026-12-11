import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { useDebouncedValue } from '../../../shared/hooks/useDebouncedValue';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { spacing } from '../../../shared/designSystem';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { vendorApi } from '../api/vendorApi';
import { VendorForm } from '../VendorForm';
import type { Vendor } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Vendors'>;

export function VendorsScreen({ navigation }: Props) {
  const [vendors, setVendors] = useState<Vendor[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 300);

  const load = useCallback(async () => {
    setError('');
    try {
      setVendors(await vendorApi.list({ q: q.length > 1 ? q : undefined }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load vendors');
    }
  }, [q]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const toggle = async (v: Vendor) => {
    await vendorApi.update(v.id, { isActive: !v.isActive }).catch(() => undefined);
    load();
  };
  const cols: Column<Vendor>[] = [
    { key: 'code', label: 'Code', width: 100, render: (v) => v.code ?? '—', sort: (v) => v.code ?? '' },
    { key: 'name', label: 'Supplier', width: 220, render: (v) => v.name, sort: (v) => v.name },
    { key: 'contact', label: 'Contact', width: 200, render: (v) => [v.contactPerson, v.phone].filter(Boolean).join(' · ') || '—' },
    { key: 'gstin', label: 'GSTIN', width: 160, render: (v) => v.gstin ?? '—' },
    { key: 'city', label: 'City', width: 120, render: (v) => v.city ?? '—', sort: (v) => v.city ?? '' },
    { key: 'category', label: 'Category', width: 130, render: (v) => v.category ?? '—', sort: (v) => v.category ?? '' },
    { key: 'terms', label: 'Terms', width: 120, render: (v) => v.paymentTerms ?? '—' },
    { key: 'materials', label: 'Supplies', width: 240, render: (v) => v.materials.join(', ') || '—' },
    { key: 'status', label: 'Status', width: 90, csv: (v) => (v.isActive ? 'Active' : 'Inactive'), render: (v) => (v.isActive ? 'Active' : <StatusChip label="Inactive" tone="neutral" />), sort: (v) => (v.isActive ? 0 : 1) },
    { key: 'action', label: '', width: 120, noExport: true, render: (v) => <Button title={v.isActive ? 'Deactivate' : 'Activate'} variant="ghost" onPress={() => toggle(v)} /> },
  ];

  return (
    <AppScreen title="Vendors" subtitle="Suppliers you raise purchase orders to" onBack={() => navigation.navigate('Dashboard')} right={!adding ? <View style={styles.actions}><Button title="Performance" variant="outline" onPress={() => navigation.navigate('VendorRanking')} testID="vendor-ranking" /><Button title="Add vendor" onPress={() => setAdding(true)} testID="add-vendor" /></View> : null} testID="vendors-screen">
      {adding ? <VendorForm onSaved={() => { setAdding(false); load(); }} onCancel={() => setAdding(false)} /> : null}
      <TextField label="Search suppliers" value={search} onChangeText={setSearch} placeholder="Name, GSTIN, city, material or SUP code" testID="vendor-search" />
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!vendors && !error ? <ActivityIndicator /> : null}
      {vendors && vendors.length === 0 && !adding ? <EmptyState title="No vendors yet" body="Add the suppliers you buy material from." /> : null}
      {vendors?.length ? <DataTable exportName="Vendors" columns={cols} rows={vendors} keyOf={(v) => v.id} testID="vendors" serial rowTestID={(v) => `vendor-${v.name}`} rowStyle={(v) => (!v.isActive ? styles.off : undefined)} onRowPress={(v) => navigation.navigate('VendorDetail', { id: v.id })} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  off: { opacity: 0.6 },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
