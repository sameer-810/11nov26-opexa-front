import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { TextField } from '../../../shared/ui/TextField';
import { localPurchaseApi } from '../localPurchaseApi';
import { LpList } from '../components/LpList';
import type { LocalPurchase } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AllLocalPurchases'>;
const FILTERS = [{ value: 'pending_approval', label: 'Pending approval' }, { value: 'approved', label: 'Awaiting receipt' }, { value: 'received', label: 'In stock' }, { value: 'unpaid', label: 'Still to pay' }, { value: '', label: 'All' }];

// Every local purchase the person may see (purchasers, managers, accounts): approvals, receipts and bills to check.
export function AllLocalPurchasesScreen({ navigation }: Props) {
  const [status, setStatus] = useState('pending_approval');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<LocalPurchase[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setRows(await (status === 'unpaid' ? localPurchaseApi.listAll(undefined, 'unpaid') : localPurchaseApi.listAll(status || undefined))); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load'); }
  }, [status]);
  useFocusEffect(useCallback(() => void load(), [load]));
  const term = q.trim().toLowerCase();
  const shown = (rows ?? []).filter((r) => !term || `${r.number} ${r.description} ${r.vendorName} ${r.billNo} ${r.projectName} ${r.siteName}`.toLowerCase().includes(term));
  return (
    <AppScreen title="Local purchases" subtitle="Bought from local shops for project sites: approvals, receipts and bills" onBack={() => navigation.navigate('Dashboard')} testID="all-local-purchases-screen">
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      <ChoiceChips label="Show" value={status} onChange={setStatus} options={FILTERS} testID="alp-filter" />
      <TextField label="Search" value={q} onChangeText={setQ} placeholder="Number, item, supplier, bill, project or site" testID="alp-search" />
      {!rows && !error ? <ActivityIndicator /> : null}
      {rows && !shown.length ? <EmptyState title="Nothing here" /> : null}
      {rows ? <LpList rows={shown} showProject onOpen={(lp) => navigation.navigate('LocalPurchaseDetail', { id: lp.id })} /> : null}
    </AppScreen>
  );
}
