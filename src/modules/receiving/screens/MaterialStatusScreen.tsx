import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Lines, Panel, Row, Stat, useWide } from '../../../shared/ui/page';
import { downloadCsv, printGrid, type Grid } from '../../../shared/tableExport';
import { colors } from '../../../shared/designSystem';
import { AwaitingMe } from '../../material/components/AwaitingMe';
import { receivingApi } from '../api/receivingApi';
import type { MaterialStatus } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'MaterialStatus'>;

type Item = MaterialStatus['items'][number];
const num = (key: string, label: string, get: (r: Item) => number, tone?: (r: Item) => object | null): Column<Item> => ({
  key, label, width: 74, align: 'right', sort: get, noExport: true, render: (r) => { const t = tone?.(r); return t ? <Text style={[styles.num, t]}>{formatNumber(get(r))}</Text> : formatNumber(get(r)); },
});
// What happens less often is written under the item instead of in a column of its own.
const others = (r: Item) => ([['Bought locally', r.localPurchased], ['from another store', r.transferredIn], ['returned', r.returned], ['broken', r.damaged], ['waiting to be accepted', r.awaitingAcceptance ?? 0]] as const).filter(([, q]) => q > 0).map(([t, q]) => `${t} ${formatNumber(q)}`).join(', ');
const COLS: Column<Item>[] = [
  {
    key: 'item', label: 'Item', width: 210, sort: (r) => r.description, noExport: true,
    render: (r) => <View><Text style={styles.text}>{r.serialNo} {r.description}</Text>{others(r) ? <Text style={styles.muted}>{others(r)}</Text> : null}</View>,
  },
  num('boq', 'BOQ', (r) => r.boqQty), num('asked', 'Asked', (r) => r.requested), num('buy', 'To Order', (r) => r.notOrdered), num('wait', 'Not Sent Yet', (r) => r.awaitingDispatch), num('way', 'On The Way', (r) => r.inTransit),
  num('came', 'Came', (r) => r.received), num('used', 'Used', (r) => r.installed),
  num('site', 'At Site', (r) => r.atSite), num('left', 'Still To Come', (r) => r.pending, (r) => (r.pending > 0 ? styles.warn : null)), num('boqleft', 'Left In BOQ', (r) => r.boqBalance, (r) => (r.boqBalance < 0 ? styles.danger : null)),
];

// Every figure, also the ones written under the item on the page.
const grid = (d: MaterialStatus): Grid => ({
  title: 'Material status', head: ['Item', 'Unit', 'BOQ', 'Asked', 'To Order', 'Not Sent Yet', 'On The Way', 'Came', 'Bought Locally', 'From Another Store', 'Returned', 'Used', 'At Site', 'Broken', 'Still To Come', 'Left In BOQ'],
  rows: d.items.map((r) => [`${r.serialNo} ${r.description}`, r.unit, r.boqQty, r.requested, r.notOrdered, r.awaitingDispatch, r.inTransit, r.received, r.localPurchased, r.transferredIn, r.returned, r.installed, r.atSite, r.damaged, r.pending, r.boqBalance]),
});

export function MaterialStatusScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const [data, setData] = useState<MaterialStatus | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setData(await receivingApi.material(id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const s = data?.summary;
  const pc = useWide(1024);
  const lots = s && s.lotsInTransit > 0 ? <Button title="Receive Lots" onPress={() => navigation.navigate('ProjectLots', { id })} style={pc ? undefined : { flex: 1 }} testID="ms-lots" /> : undefined;
  return (
    <AppScreen title="Material Status" onBack={() => navigation.navigate('ProjectDetail', { id })} testID="material-screen"
      right={pc ? <>{data?.items.length ? <><Button title="Excel" icon="download" variant="outline" onPress={() => { downloadCsv('material-status.csv', grid(data)); }} testID="ms-excel" /><Button title="PDF" icon="download" variant="outline" onPress={() => { printGrid(grid(data)); }} testID="ms-pdf" /></> : null}{lots}</> : undefined} footer={pc ? undefined : lots}>
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      <AwaitingMe projectId={id} usage={route.params.usage} onChanged={() => void load()} onReturned={(returnId) => navigation.navigate('ReturnDetail', { id: returnId })} />
      {s && !pc ? (
        <Panel><Lines items={[
          { label: 'Still to come', value: `${s.itemsPending} items`, testID: 'ms-pending' }, { label: 'On the way', value: `${s.lotsInTransit} lot${s.lotsInTransit === 1 ? '' : 's'}`, testID: 'ms-transit' },
          { label: 'Late', value: `${s.lotsOverdue} lot${s.lotsOverdue === 1 ? '' : 's'}`, bad: s.lotsOverdue > 0, testID: 'ms-overdue' }, { label: 'More than the BOQ', value: `${s.itemsOverBoq} items`, bad: s.itemsOverBoq > 0, testID: 'ms-over' },
        ]} /></Panel>
      ) : null}
      {s && pc ? (
        <Row>
          <Stat label="Still To Come" value={String(s.itemsPending)} sub="items" testID="ms-pending" />
          <Stat label="On The Way" value={String(s.lotsInTransit)} sub="lots" testID="ms-transit" />
          <Stat label="Late" value={String(s.lotsOverdue)} sub="lots, 2 days or more" testID="ms-overdue" />
          <Stat label="More Than The BOQ" value={String(s.itemsOverBoq)} sub="items" testID="ms-over" />
        </Row>
      ) : null}
      {data ? (
        <DataTable columns={COLS} rows={data.items} keyOf={(r) => r.workOrderItemId} testID="ms" rowTestID={(r) => `ms-row-${r.serialNo}`} empty="No BOQ items yet"
          phoneRow={(r) => ({ title: `${r.serialNo} ${r.description}`, sub: `Asked ${formatNumber(r.requested)}, came ${formatNumber(r.received)}, at site ${formatNumber(r.atSite)} ${r.unit ?? ''}`, right: <Text style={r.pending > 0 ? styles.warn : styles.text}>{r.pending > 0 ? `${formatNumber(r.pending)} To Come` : r.requested > 0 ? 'All Came' : 'Not Asked'}</Text> })} />
      ) : null}
      <Text style={styles.muted}>Still to come is what was asked minus the good quantity that came. At site is what came, minus what was returned and used.</Text>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  num: { fontSize: 14, textAlign: 'right' },
  text: { fontSize: 14, color: colors.text },
  warn: { fontSize: 14, color: '#8A3F0C', fontWeight: '600' },
  danger: { color: colors.danger, fontWeight: '600' },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
