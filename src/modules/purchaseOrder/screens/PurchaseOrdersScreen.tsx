import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatDate, formatMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { CreateNew } from '../../project/components/CreateNew';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { TextField } from '../../../shared/ui/TextField';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { purchaseOrderApi } from '../api/purchaseOrderApi';
import { DELIVERY_LABEL, type PurchaseOrder } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'PurchaseOrders'>;

const tone = (po: PurchaseOrder) => (po.deliveryStatus === 'dispatched' ? 'success' : po.deliveryStatus === 'partly-dispatched' ? 'warning' : po.deliveryStatus === 'cancelled' ? 'neutral' : 'info');
const COLS: Column<PurchaseOrder>[] = [
  { key: 'number', label: 'PO', width: 110, render: (po) => po.number, sort: (po) => po.number, search: (po) => po.number },
  { key: 'date', label: 'Date', width: 110, render: (po) => formatDate(po.createdAt), sort: (po) => po.createdAt },
  { key: 'vendor', label: 'Vendor', width: 180, render: (po) => po.vendor?.name ?? '—', sort: (po) => po.vendor?.name ?? '', search: (po) => po.vendor?.name ?? '' },
  { key: 'project', label: 'Project', width: 200, render: (po) => `${po.projectCode} ${po.projectName}`, sort: (po) => po.projectCode, search: (po) => `${po.projectCode} ${po.projectName}` },
  { key: 'items', label: 'Items', width: 70, align: 'right', render: (po) => String(po.lines.length), sort: (po) => po.lines.length },
  { key: 'total', label: 'Value', width: 120, align: 'right', render: (po) => (po.total === undefined ? '—' : formatMoney(po.total)), sort: (po) => po.total ?? 0, total: (rows) => (rows.some((po) => po.total === undefined) ? '' : formatMoney(rows.reduce((s, po) => s + po.total, 0))) },
  { key: 'lots', label: 'Lots', width: 60, align: 'right', render: (po) => String(po.lots.length), sort: (po) => po.lots.length },
  { key: 'delivery', label: 'Delivery', width: 150, render: (po) => <StatusChip label={DELIVERY_LABEL[po.deliveryStatus]} tone={tone(po)} />, sort: (po) => po.deliveryStatus },
  { key: 'pending', label: 'Pending', width: 110, render: (po) => (po.lines.reduce((s, l) => s + l.pending, 0) > 0 && po.status === 'issued' ? 'Items pending' : '') },
];

export function PurchaseOrdersScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const projectId = route.params?.projectId; // project workspace: this project's orders only
  const [rows, setRows] = useState<PurchaseOrder[] | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setRows(await purchaseOrderApi.list(projectId ? { projectId } : undefined));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [projectId]);
  useFocusEffect(useCallback(() => void load(), [load]));

  return (
    <AppScreen title="Purchase orders" subtitle="Raise POs from material requests; record each delivery as a lot" onBack={() => navigation.navigate('Dashboard')} testID="pos-screen">
      {can(user, PERMS.PURCHASE_MANAGE) ? <CreateNew title="+ Create purchase order" testID="create-po" pickRequest onGo={({ requisitionId }) => requisitionId && navigation.navigate('NewPurchaseOrder', { requisitionId })} /> : null}
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!rows && !error ? <ActivityIndicator /> : null}
      {rows && rows.length === 0 ? <EmptyState title="No purchase orders yet" body="Open a material request and choose 'Create purchase order'." /> : null}
      {rows?.length ? <DataTable exportName="Purchase orders" columns={COLS} rows={rows} keyOf={(po) => po.id} testID="pos" serial search={q} rowTestID={(po) => `po-${po.number}`} onRowPress={(po) => navigation.navigate('PurchaseOrderDetail', { id: po.id })}
        toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="PO number, vendor, project" testID="pos-search" />} /> : null}
    </AppScreen>
  );
}

