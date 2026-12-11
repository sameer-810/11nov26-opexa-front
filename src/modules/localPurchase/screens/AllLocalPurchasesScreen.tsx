import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { CreateNew } from '../../project/components/CreateNew';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { TextField } from '../../../shared/ui/TextField';
import { localPurchaseApi } from '../localPurchaseApi';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { LP_STATUS, PAYMENT_STATUS, type LocalPurchase } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AllLocalPurchases'>;
const FILTERS = [{ value: 'pending_approval', label: 'Pending approval' }, { value: 'approved', label: 'Awaiting receipt' }, { value: 'received', label: 'In stock' }, { value: 'unpaid', label: 'Still to pay' }, { value: '', label: 'All' }];

const item = (r: LocalPurchase) => `${r.serialNo ? `${r.serialNo}. ` : ''}${r.description}`;
const COLS: Column<LocalPurchase>[] = [
  { key: 'number', label: 'LP no.', width: 100, render: (r) => r.number, sort: (r) => r.number, search: (r) => r.number },
  { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.purchaseDate), sort: (r) => r.purchaseDate },
  { key: 'project', label: 'Project / site', width: 190, render: (r) => [r.projectName, r.siteName].filter(Boolean).join(' · '), sort: (r) => r.projectName, search: (r) => `${r.projectName ?? ''} ${r.siteName ?? ''}` },
  { key: 'item', label: 'Item', width: 220, render: item, sort: item, search: item },
  { key: 'qty', label: 'Qty', width: 90, align: 'right', render: (r) => `${formatNumber(r.qty)} ${r.unit}`, sort: (r) => r.qty },
  { key: 'rate', label: 'Rate', width: 100, align: 'right', render: (r) => (r.rate !== undefined ? formatMoney(r.rate) : '—') },
  { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (r) => (r.amount !== undefined ? formatMoney(r.amount) : '—'), sort: (r) => r.amount, total: (rs) => (rs.some((r) => r.amount !== undefined) ? formatMoney(rs.reduce((a, r) => a + (r.amount ?? 0), 0)) : '') },
  { key: 'vendor', label: 'Supplier', width: 160, render: (r) => r.vendorName, sort: (r) => r.vendorName, search: (r) => r.vendorName },
  { key: 'bill', label: 'Bill no.', width: 100, render: (r) => r.billNo || '—', search: (r) => r.billNo },
  { key: 'status', label: 'Status', width: 150, csv: (r) => LP_STATUS[r.status].label, sort: (r) => r.status, render: (r) => <StatusChip label={LP_STATUS[r.status].label} tone={LP_STATUS[r.status].tone} /> },
  { key: 'payment', label: 'Payment', width: 110, render: (r) => PAYMENT_STATUS[r.paymentStatus], sort: (r) => r.paymentStatus },
  { key: 'docs', label: 'Documents', width: 90, align: 'right', render: (r) => String(r.attachments.length) },
];

// Every local purchase the person may see (purchasers, managers, accounts): approvals, receipts and bills to check.
export function AllLocalPurchasesScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [status, setStatus] = useState('pending_approval');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<LocalPurchase[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setRows(await (status === 'unpaid' ? localPurchaseApi.listAll(undefined, 'unpaid') : localPurchaseApi.listAll(status || undefined))); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load'); }
  }, [status]);
  useFocusEffect(useCallback(() => void load(), [load]));
  return (
    <AppScreen title="Local purchases" subtitle="Bought from local shops for project sites: approvals, receipts and bills" onBack={() => navigation.navigate('Dashboard')} testID="all-local-purchases-screen">
      {[PERMS.PURCHASE_MANAGE, PERMS.RECEIVING_RECORD, PERMS.PROJECT_MANAGE].some((x) => can(user, x)) ? <CreateNew title="+ Create local purchase" testID="create-lp" onGo={({ project }) => navigation.navigate('LocalPurchases', { id: project.id })} /> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      <ChoiceChips label="Show" value={status} onChange={setStatus} options={FILTERS} testID="alp-filter" />
      {!rows && !error ? <ActivityIndicator /> : null}
      {rows && !rows.length ? <EmptyState title="Nothing here" /> : null}
      {rows?.length ? (
        <DataTable
          exportName="Local purchases"
          testID="alp"
          columns={COLS}
          rows={rows}
          keyOf={(r) => r.id}
          serial
          search={q}
          empty="No local purchase matches"
          toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="Number, item, supplier, bill, project or site" testID="alp-search" />}
          rowTestID={(r) => `lp-${r.number}`}
          onRowPress={(lp) => navigation.navigate('LocalPurchaseDetail', { id: lp.id })}
        />
      ) : null}
    </AppScreen>
  );
}
