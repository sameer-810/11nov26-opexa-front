import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { formatDate, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Tabs, Two } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { StoreIssuesPanel } from '../../inventory/components/StoreIssuesPanel';
import { b, Fit } from '../../inventory/blocks';
import { errText } from '../../inventory/ui';
import { receivingApi } from '../../receiving/api/receivingApi';
import { LOT_LABEL, LOT_TONE, type Lot } from '../../receiving/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectLots'>;
const LATE = 2; // days on the way after which it is said
const items = (l: Lot) => l.lines.map((x) => `${x.description}, ${formatNumber(x.qty)} ${x.unit}${x.qtyShort ? `, ${formatNumber(x.qtyShort)} short` : ''}${x.qtyDamaged ? `, ${formatNumber(x.qtyDamaged)} damaged` : ''}`).join('; ');
const sent = (l: Lot) => `Sent ${formatDate(l.dispatchDate)}${l.status === 'in-transit' && (l.daysInTransit ?? 0) > LATE ? `, ${l.daysInTransit} days ago` : ''}`;

// Every delivery to this project; open one to count it in.
export function ProjectLotsScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const [lots, setLots] = useState<Lot[] | null>(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setLots(await receivingApi.lots(id)); } catch (e) { setError(errText(e)); }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const row = useRowPage(navigation, route);
  if (row.open) return <AppScreen title="From The Main Store" onBack={row.hide} testID="project-lots-screen"><StoreIssuesPanel projectId={id} row={row} /></AppScreen>;

  const pending = lots?.filter((l) => l.status === 'in-transit').length ?? 0;
  const shown = (lots ?? []).filter((l) => filter === 'all' || (filter === 'pending') === (l.status === 'in-transit')).reverse();
  const open = (l: Lot) => navigation.navigate('LotDetail', { projectId: id, lotId: l.id });
  const chip = (l: Lot) => <StatusChip label={LOT_LABEL[l.status]} tone={LOT_TONE[l.status]} testID={`lot-status-${l.lotNo}`} />;
  const columns: Column<Lot>[] = [
    { key: 'from', label: 'From', width: 190, render: (l) => <Two title={l.vendorName ?? ''} sub={`Challan ${l.challanNo}`} /> },
    { key: 'items', label: 'Material', width: 300, render: (l) => <Fit><Text style={b.text}>{items(l)}</Text></Fit> },
    { key: 'date', label: 'Date', width: 150, render: (l) => <Two title={sent(l)} sub={l.poNumber ? `Order ${l.poNumber}` : undefined} /> },
    { key: 'status', label: 'Status', width: 140, render: chip },
    { key: 'open', label: '', width: 110, align: 'right', render: (l) => <Button title={l.status === 'in-transit' ? 'Receive' : 'Open'} variant="outline" onPress={() => open(l)} /> },
  ];
  return (
    <AppScreen title="Deliveries" onBack={() => navigation.navigate('ProjectDetail', { id })} testID="project-lots-screen">
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!lots && !error ? <Skeleton /> : null}
      {lots?.length ? <Tabs label="Deliveries" value={filter} onChange={setFilter} testID="lots-filter" options={[{ value: 'all', label: 'All' }, { value: 'pending', label: pending ? `On The Way (${pending})` : 'On The Way' }, { value: 'done', label: 'Received' }]} /> : null}
      {lots ? <DataTable columns={columns} rows={shown} keyOf={(l) => l.id} onRowPress={open} rowTestID={(l) => `project-lot-${l.lotNo}`} phoneRow={(l) => ({ title: l.vendorName ?? '', sub: `${items(l)}. ${sent(l)}`, right: chip(l) })} empty={lots.length ? 'No deliveries here.' : 'No deliveries yet. A delivery shows here when the supplier sends the material.'} testID="project-lots" /> : null}
      <StoreIssuesPanel projectId={id} row={row} />
    </AppScreen>
  );
}
