import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors } from '../../../shared/designSystem';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { SearchBox, useWide } from '../../../shared/ui/page';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { PickFirst, requestsToBuy } from '../../procurement/components/PickFirst';
import { Loading, useLoad } from '../../procurement/ui';
import { purchaseOrderApi } from '../api/purchaseOrderApi';
import type { PurchaseOrder } from '../types';
import { rupees, whereIsIt } from '../where';

type Props = NativeStackScreenProps<RootStackParamList, 'PurchaseOrders'>;
const badText = (po: PurchaseOrder) => (whereIsIt(po).bad ? { color: colors.danger, fontWeight: '600' as const } : undefined);

export function PurchaseOrdersScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const wide = useWide(600);
  const projectId = route.params?.projectId; // project workspace: this project's orders only
  const [q, setQ] = useState('');
  const fetcher = useCallback(() => purchaseOrderApi.list(projectId ? { projectId } : undefined), [projectId]);
  const { data: rows, error, reload } = useLoad(fetcher);
  const open = (po: PurchaseOrder) => navigation.navigate('PurchaseOrderDetail', { id: po.id });
  const cols: Column<PurchaseOrder>[] = [
    { key: 'number', label: 'Order', width: 110, render: (po) => po.number, sort: (po) => po.number, search: (po) => po.number, textStyle: () => ({ fontWeight: '600' }) },
    { key: 'vendor', label: 'Supplier', width: 200, render: (po) => po.vendor?.name ?? '', sort: (po) => po.vendor?.name ?? '', search: (po) => po.vendor?.name },
    { key: 'project', label: 'Project', width: 220, hidden: Boolean(projectId), render: (po) => po.projectName ?? '', sort: (po) => po.projectName ?? '', search: (po) => po.projectName },
    { key: 'total', label: 'Amount', width: 130, align: 'right', hidden: !rows?.some((po) => po.total !== undefined), render: (po) => (po.total === undefined ? '' : rupees(po.total)), sort: (po) => po.total ?? 0 },
    { key: 'where', label: 'Where It Is', width: 220, render: (po) => whereIsIt(po).text, search: (po) => whereIsIt(po).text, textStyle: badText },
    { key: 'open', label: '', width: 110, align: 'right', noExport: true, render: (po) => <Button title="Open" variant="outline" onPress={() => open(po)} /> },
  ];
  const add = can(user, PERMS.PURCHASE_MANAGE) ? <PickFirst title="New Order" icon="plus" style={wide ? undefined : { flex: 1 }} ask="New Order For Which Request?" empty="No approved request has anything left to buy." load={requestsToBuy(projectId)} onPick={(requisitionId) => navigation.navigate('NewPurchaseOrder', { requisitionId })} testID="create-po" /> : null;

  return (
    <AppScreen title="Orders" onBack={() => navigation.navigate('Dashboard')} right={wide ? add : null} footer={wide ? null : add} testID="pos-screen">
      <Loading error={error} onRetry={reload} loaded={Boolean(rows)} />
      {rows && rows.length > 8 ? <SearchBox label="Search orders" value={q} onChange={setQ} placeholder="Order, supplier or project" testID="pos-search" /> : null}
      {rows ? <DataTable exportName="Orders" columns={cols} rows={rows} keyOf={(po) => po.id} testID="pos" search={q} empty="No orders yet. Choose New Order to buy for an approved request." rowTestID={(po) => `po-${po.number}`} onRowPress={open}
        phoneRow={(po) => ({ title: po.number, sub: [po.vendor?.name, projectId ? null : po.projectName].filter(Boolean).join(', '), right: <Text style={badText(po)}>{whereIsIt(po).text}</Text> })} /> : null}
    </AppScreen>
  );
}
