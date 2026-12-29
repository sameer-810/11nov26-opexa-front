import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { colors, palette, radius } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { downloadCsv, printGrid } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, Panel, QuickLinks } from '../../../shared/ui/page';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { errText } from '../../inventory/ui';
import { materialApi } from '../api/materialApi';
import { ExecutionSources } from '../components/ExecutionSources';
import { GiveMaterial } from '../components/GiveMaterial';
import type { ProjectStore, StoreItem } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectStore'>;

function Share({ i }: { i: StoreItem }) {
  const all = i.given + i.inStore;
  return (
    <View style={styles.share} accessibilityRole="image" accessibilityLabel={`${formatNumber(i.given)} given, ${formatNumber(i.inStore)} in store`}>
      {i.given > 0 ? <View style={[styles.given, { flex: i.given / (all || 1) }]} /> : null}
      {i.inStore > 0 ? <View style={[styles.left, { flex: i.inStore / (all || 1) }]} /> : null}
    </View>
  );
}
const Who = ({ i }: { i: StoreItem }) => (i.lastGiven ? <View><Text style={styles.person} numberOfLines={1}>{i.lastGiven.person || 'Name not written'}</Text>{i.lastGiven.contractor ? <Text style={styles.small} numberOfLines={1}>{i.lastGiven.contractor}</Text> : null}</View> : <Text style={styles.small}>Not given yet</Text>);

// Material lying at one project: what came, what was given and to whom, what is left. Give opens the window that also
// writes the next issue on the material request.
export function ProjectStoreScreen({ navigation, route }: Props) {
  const { projectId } = route.params;
  const wide = useWindowDimensions().width >= 900;
  const [store, setStore] = useState<ProjectStore | null>(null);
  const [error, setError] = useState('');
  const [giving, setGiving] = useState<{ itemId?: string } | null>(null);
  const [done, setDone] = useState('');
  const [uncounted, setUncounted] = useState(false);
  const row = useRowPage(navigation, route); // a row opens the item's own page
  const [stamp, setStamp] = useState(0);
  const load = useCallback(async () => { try { setStore(await materialApi.store(projectId)); setError(''); } catch (e) { setError(errText(e)); } }, [projectId]);
  useFocusEffect(useCallback(() => { setStamp((n) => n + 1); void load(); }, [load])); // also after a change on an entry's page

  const items = store?.items ?? [];
  const can = Boolean(store?.canGive);
  const grid = () => ({ title: 'Project Store', head: ['Item', 'Unit', 'Came', 'Given', 'In Store', 'Last Given To', 'Contractor'], rows: items.map((i) => [`${i.serialNo} ${i.description}`, i.unit, i.came, i.given, i.inStore, i.lastGiven?.person ?? '', i.lastGiven?.contractor ?? '']) });
  const give = can ? <Button title="Give Material" onPress={() => setGiving({})} disabled={!items.some((i) => i.inStore > 0)} style={wide ? undefined : styles.flex} testID="store-give" /> : null;
  const back = can ? <Button title={wide ? 'Return To Main Store' : 'Return'} icon={wide ? 'undo' : undefined} variant="outline" onPress={() => navigation.navigate('NewReturn', { id: projectId, type: 'store' })} style={wide ? undefined : styles.flex} testID="store-return" /> : null;
  const giveOne = (i: StoreItem) => (can && i.inStore > 0 ? <Button title="Give" variant="outline" onPress={() => setGiving({ itemId: i.workOrderItemId })} testID={`store-give-${i.serialNo}`} /> : null);

  const item = items.find((i) => i.workOrderItemId === row.open);
  const openEntry = (usageId: string) => navigation.navigate('Usage', { id: projectId, open: usageId });
  const gift = giving ? <GiveMaterial projectId={projectId} itemId={giving.itemId} onClose={() => setGiving(null)} onGiven={(m) => { setGiving(null); setDone(m); setStamp((n) => n + 1); void load(); }} /> : null;
  if (row.open) {
    return (
      <ExecutionSources page projectId={projectId} workOrderItemId={row.open} title={item ? `${item.serialNo} ${item.description}` : 'Store Item'} stamp={stamp} onClose={row.hide} onOpen={openEntry}>
        {done ? <View style={styles.done} accessibilityLiveRegion="polite"><Text style={styles.doneText} testID="store-done">{done}</Text></View> : null}
        {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
        {item ? (
          <Panel>
            <Lines items={[
              { label: 'Came', value: `${formatNumber(item.came)} ${item.unit}` },
              { label: 'Given', value: formatNumber(item.given) },
              { label: 'Returned', value: formatNumber(item.returned) },
              { label: 'In Store', value: formatNumber(item.inStore) },
              { label: 'In BOQ', value: formatNumber(item.boqQty) },
              { label: 'Last Given To', value: [item.lastGiven?.person, item.lastGiven?.contractor].filter(Boolean).join(', ') || '-' },
            ]} />
            {giveOne(item)}
          </Panel>
        ) : null}
        {gift}
      </ExecutionSources>
    );
  }
  const columns: Column<StoreItem>[] = [
    { key: 'item', label: 'Item', width: 240, render: (i) => `${i.serialNo} ${i.description}`, sort: (i) => i.serialNo },
    { key: 'came', label: 'Came', width: 100, align: 'right', render: (i) => `${formatNumber(i.came)} ${i.unit}`, sort: (i) => i.came },
    { key: 'given', label: 'Given', width: 90, align: 'right', render: (i) => formatNumber(i.given), sort: (i) => i.given },
    { key: 'left', label: 'In Store', width: 90, align: 'right', render: (i) => formatNumber(i.inStore), sort: (i) => i.inStore, textStyle: () => ({ fontWeight: '700' }) },
    { key: 'share', label: 'Given And In Store', width: 150, noExport: true, render: (i) => <Share i={i} /> },
    { key: 'who', label: 'Last Given To', width: 160, render: (i) => <Who i={i} />, csv: (i) => i.lastGiven?.person ?? '' },
    { key: 'act', label: '', width: 100, align: 'right', noExport: true, render: giveOne },
  ];

  return (
    <AppScreen title="Project Store" onBack={() => navigation.navigate('ProjectWorkspace', { id: projectId })} testID="project-store-screen"
      right={wide ? <>{back}{give}</> : null}
      footer={!wide && can ? <>{back}{give}</> : undefined}>
      {done ? <View style={styles.done} accessibilityLiveRegion="polite"><Text style={styles.doneText} testID="store-done">{done}</Text></View> : null}
      {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!store && !error ? <Skeleton /> : null}
      {store && !items.length ? <EmptyState title="Nothing in this store yet" body="Material shows here after a delivery is counted at site." /> : null}
      {items.length ? (
        <>
          <View style={styles.legend}><View style={[styles.key, { backgroundColor: palette.blue }]} /><Text style={styles.small}>Given</Text><View style={[styles.key, { backgroundColor: palette.sky }]} /><Text style={styles.small}>In Project Store</Text></View>
          <DataTable testID="store-items" columns={columns} rows={items} keyOf={(i) => i.workOrderItemId} rowTestID={(i) => `store-item-${i.serialNo}`} onRowPress={(i) => row.show(i.workOrderItemId)} />
        </>
      ) : null}
      {store ? (
        <QuickLinks label="More for this store" items={[
          ...(can ? [{ label: 'Count Store', onPress: () => navigation.navigate('StockCount', { id: projectId }), testID: 'store-count' }] : []),
          { label: 'Not Counted Yet', onPress: () => setUncounted(true), testID: 'store-uncounted' },
          { label: 'Work Done', onPress: () => navigation.navigate('Usage', { id: projectId }), testID: 'store-usage' },
          ...(items.length ? [{ label: 'Download Excel', onPress: () => { downloadCsv('project-store.csv', grid()); }, testID: 'store-excel' }, { label: 'Print PDF', onPress: () => { printGrid(grid()); }, testID: 'store-pdf' }] : []),
        ]} />
      ) : null}
      {uncounted ? <ExecutionSources projectId={projectId} title="Not Counted Yet" stamp={stamp} onClose={() => setUncounted(false)} onOpen={(u) => { setUncounted(false); openEntry(u); }} /> : null}
      {gift}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  key: { width: 11, height: 11, borderRadius: 2, marginLeft: 6 },
  share: { flexDirection: 'row', gap: 2, height: 10, borderRadius: 2, overflow: 'hidden', backgroundColor: '#E6EBF1' },
  given: { backgroundColor: palette.blue },
  left: { backgroundColor: palette.sky },
  person: { fontSize: 15, fontWeight: '600', color: colors.text },
  small: { fontSize: 13.5, color: colors.textMuted },
  done: { padding: 12, borderRadius: radius.md, backgroundColor: '#E3F1E8' },
  doneText: { fontSize: 15, fontWeight: '600', color: colors.success },
});
