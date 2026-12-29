import { useCallback, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatNumber } from '../../../shared/format';
import { useSearchText } from '../../../shared/hooks/useDebouncedValue';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { Bar, Lines, SearchBox, Tabs, Two } from '../../../shared/ui/page';
import { procurementApi } from '../api/procurementApi';
import type { PendingGroup, PendingQuantities, PendingRow } from '../types';
import { Loading, useLoad } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'PendingQuantities'>;
const VIEWS = [{ value: 'rows', label: 'Items' }, { value: 'byProject', label: 'Project' }, { value: 'bySupplier', label: 'Supplier' }, { value: 'byMaterial', label: 'Material' }, { value: 'byDepartment', label: 'Department' }, { value: 'byExpectedDate', label: 'Date' }];
const num = <T,>(label: string, key: string, f: (r: T) => number, width = 100): Column<T> => ({ key, label, width, align: 'right', render: (r) => formatNumber(f(r)), csv: f, sort: f });
const ROWS: Column<PendingRow>[] = [
  { key: 'item', label: 'Item', width: 280, render: (r) => <Two title={r.description} sub={`${r.requisitionNumber}, S.No ${r.serialNo}`} />, csv: (r) => `${r.description}, ${r.requisitionNumber}`, sort: (r) => r.description },
  { key: 'project', label: 'Project', width: 170, render: (r) => r.projectName ?? '', sort: (r) => r.projectName },
  { key: 'unit', label: 'Unit', width: 70, render: (r) => r.unit },
  num('Approved', 'approved', (r) => r.approved), num('Ordered', 'ordered', (r) => r.ordered), num('Came', 'accepted', (r) => r.accepted), num('To Order', 'toOrder', (r) => r.toOrder),
];
const groups = (label: string): Column<PendingGroup>[] => [
  { key: 'key', label, width: 260, render: (g) => g.key, sort: (g) => g.key },
  num('Items', 'lines', (g) => g.lines, 80), num('Approved', 'approved', (g) => g.approved), num('Ordered', 'ordered', (g) => g.ordered), num('Came', 'accepted', (g) => g.accepted), num('To Order', 'toOrder', (g) => g.toOrder), num('Still To Come', 'pending', (g) => g.pending, 120),
];
const STEPS: [string, keyof PendingRow][] = [['Asked for', 'requested'], ['Approved', 'approved'], ['Asked prices for', 'rfq'], ['Prices came for', 'quoted'], ['Supplier chosen for', 'selected'], ['Ordered', 'ordered'], ['Came', 'received'], ['Good', 'accepted'], ['Not good', 'rejected'], ['Cancelled', 'cancelled'], ['To order', 'toOrder'], ['Still to come', 'pending']];

export function PendingQuantitiesScreen({ navigation }: Props) {
  const [view, setView] = useState('rows');
  const [material, setMaterial] = useState('');
  const [open, setOpen] = useState<PendingRow | null>(null);
  const typed = useSearchText(material);
  const search = typed.length > 1 ? typed : '';
  const fetcher = useCallback(() => procurementApi.pendingQuantities(search ? { material: search } : {}), [search]);
  const { data, error, reload } = useLoad<PendingQuantities>(fetcher);
  const name = VIEWS.find((v) => v.value === view)?.label ?? '';

  return (
    <AppScreen title="Still To Come" onBack={() => navigation.navigate('Procurement')} testID="pending-screen">
      <Bar>
        <Tabs label="View" options={VIEWS} value={view} onChange={setView} testID="pq-view" />
        {material || (data?.rows.length ?? 0) > 8 ? <SearchBox label="Search by material" value={material} onChange={setMaterial} placeholder="Material" testID="pq-material" /> : null}
      </Bar>
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {data && view === 'rows' ? (
        <DataTable columns={ROWS} rows={data.rows} keyOf={(r) => r.requisitionLineId} testID="pq-table" rowTestID={(r) => `pq-${r.requisitionNumber}-${r.serialNo}`} onRowPress={setOpen} exportName="Still to come" empty="No open material request."
          phoneRow={(r) => ({ title: r.description, sub: `${r.requisitionNumber}, approved ${formatNumber(r.approved)}, ordered ${formatNumber(r.ordered)}, came ${formatNumber(r.accepted)}`, right: `${formatNumber(r.pending)} ${r.unit}` })} />
      ) : null}
      {data && view !== 'rows' ? (
        <DataTable key={view} columns={groups(name)} rows={data[view as 'byProject']} keyOf={(g) => g.key} testID="pq-groups" exportName={`Still to come by ${name.toLowerCase()}`} empty="Nothing here."
          phoneRow={(g) => ({ title: g.key, sub: `${g.lines} items, ordered ${formatNumber(g.ordered)}, came ${formatNumber(g.accepted)}, to order ${formatNumber(g.toOrder)}`, right: formatNumber(g.pending) })} />
      ) : null}
      {open ? (
        <Dialog title={open.description} onClose={() => setOpen(null)} testID="pq-item">
          <Lines items={[
            { label: 'Material request', value: open.requisitionNumber, onPress: () => navigation.navigate('RequisitionDetail', { id: open.requisitionId }) },
            ...(open.projectName ? [{ label: 'Project', value: open.projectName }] : []), ...(open.department ? [{ label: 'Department', value: open.department }] : []),
            ...(open.suppliers.length ? [{ label: 'Supplier', value: open.suppliers.join(', ') }] : []), ...(open.expectedDate ? [{ label: 'Coming on', value: formatDate(open.expectedDate) }] : []),
            ...STEPS.map(([label, key]) => ({ label, value: `${formatNumber(open[key] as number)} ${open.unit}` })),
          ]} />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}
