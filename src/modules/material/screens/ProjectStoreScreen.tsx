import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, glass, palette, radius } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { downloadCsv, printGrid } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { QuickLinks } from '../../../shared/ui/page';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { errText } from '../../inventory/ui';
import { materialApi } from '../api/materialApi';
import { ExecutionSources } from '../components/ExecutionSources';
import { GiveMaterial } from '../components/GiveMaterial';
import { IssueActions } from '../components/IssueActions';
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
  const [open, setOpen] = useState('');
  const [stamp, setStamp] = useState(0);
  const load = useCallback(async () => { try { setStore(await materialApi.store(projectId)); setError(''); } catch (e) { setError(errText(e)); } }, [projectId]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const items = store?.items ?? [];
  const can = Boolean(store?.canGive);
  const grid = () => ({ title: 'Project Store', head: ['Item', 'Unit', 'Came', 'Given', 'In Store', 'Last Given To', 'Contractor'], rows: items.map((i) => [`${i.serialNo} ${i.description}`, i.unit, i.came, i.given, i.inStore, i.lastGiven?.person ?? '', i.lastGiven?.contractor ?? '']) });
  const give = can ? <Button title="Give Material" onPress={() => setGiving({})} disabled={!items.some((i) => i.inStore > 0)} style={wide ? undefined : styles.flex} testID="store-give" /> : null;
  const back = can ? <Button title={wide ? 'Return To Main Store' : 'Return'} icon={wide ? 'undo' : undefined} variant="outline" onPress={() => navigation.navigate('NewReturn', { id: projectId, type: 'store' })} style={wide ? undefined : styles.flex} testID="store-return" /> : null;
  const giveOne = (i: StoreItem) => (can && i.inStore > 0 ? <Button title="Give" variant="outline" onPress={() => setGiving({ itemId: i.workOrderItemId })} testID={`store-give-${i.serialNo}`} /> : null);

  return (
    <AppScreen title="Project Store" onBack={() => navigation.navigate('ProjectWorkspace', { id: projectId })} testID="project-store-screen"
      right={wide ? <>{back}{give}</> : null}
      footer={!wide && can ? <>{back}{give}</> : undefined}>
      {done ? <View style={styles.done} accessibilityLiveRegion="polite"><Text style={styles.doneText} testID="store-done">{done}</Text></View> : null}
      {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!store && !error ? <Skeleton /> : null}
      {store && !items.length ? <EmptyState title="Nothing in this store yet" body="Material shows here after a delivery is counted at site." /> : null}
      {items.length ? (
        <View style={wide ? styles.table : styles.cards}>
          <View style={[styles.head, !wide && styles.headPhone]}>
            {wide ? <Text style={styles.title}>Only This Project’s Material</Text> : null}
            <View style={styles.legend}><View style={[styles.key, { backgroundColor: palette.blue }]} /><Text style={styles.small}>Given</Text><View style={[styles.key, { backgroundColor: palette.sky }]} /><Text style={styles.small}>In Project Store</Text></View>
          </View>
          {wide ? <View style={styles.row}>{[['Item', styles.item], ['Came', styles.num], ['Given', styles.num], ['In Store', styles.num], ['Given And In Store', styles.bar], ['Last Given To', styles.who], ['', styles.act]].map(([t, st], n) => <Text key={n} style={[styles.th, st as object]}>{t as string}</Text>)}</View> : null}
          {items.map((i) => (wide ? (
            <View key={i.workOrderItemId} style={styles.row} testID={`store-item-${i.serialNo}`}>
              <Text style={[styles.td, styles.item]}>{i.serialNo} {i.description}</Text>
              <Text style={[styles.td, styles.num]}>{formatNumber(i.came)} {i.unit}</Text>
              <Text style={[styles.td, styles.num]}>{formatNumber(i.given)}</Text>
              <Text style={[styles.td, styles.num, styles.bold]}>{formatNumber(i.inStore)}</Text>
              <View style={styles.bar}><Share i={i} /></View>
              <View style={styles.who}><Who i={i} /></View>
              <View style={styles.act}>{giveOne(i)}</View>
            </View>
          ) : (
            <View key={i.workOrderItemId} style={styles.card} testID={`store-item-${i.serialNo}`}>
              <View style={styles.between}><Text style={[styles.person, styles.flex]}>{i.serialNo} {i.description}</Text><Text style={styles.person}>{formatNumber(i.inStore)} In Store</Text></View>
              <Share i={i} />
              <View style={styles.between}>
                <Text style={[styles.small, styles.flex]}>{formatNumber(i.came)} {i.unit} came, {formatNumber(i.given)} given{i.lastGiven?.person ? `, last to ${i.lastGiven.person}${i.lastGiven.contractor ? `, ${i.lastGiven.contractor}` : ''}` : ''}</Text>
                {giveOne(i)}
              </View>
            </View>
          )))}
        </View>
      ) : null}
      {store ? (
        <QuickLinks label="More for this store" items={[
          ...(can ? [{ label: 'Count Store', onPress: () => navigation.navigate('StockCount', { id: projectId }), testID: 'store-count' }] : []),
          { label: 'Not Counted Yet', onPress: () => setUncounted(true), testID: 'store-uncounted' },
          { label: 'Work Done', onPress: () => navigation.navigate('Usage', { id: projectId }), testID: 'store-usage' },
          ...(items.length ? [{ label: 'Download Excel', onPress: () => { downloadCsv('project-store.csv', grid()); }, testID: 'store-excel' }, { label: 'Print PDF', onPress: () => { printGrid(grid()); }, testID: 'store-pdf' }] : []),
        ]} />
      ) : null}
      {uncounted ? <ExecutionSources projectId={projectId} title="Not Counted Yet" stamp={stamp} onClose={() => setUncounted(false)} onOpen={(u) => { setUncounted(false); setOpen(u); }} /> : null}
      {open ? <IssueActions projectId={projectId} usageId={open} onClose={() => setOpen('')} onChanged={() => { setStamp((n) => n + 1); void load(); }} onReturned={(returnId) => { setOpen(''); navigation.navigate('ReturnDetail', { id: returnId }); }} /> : null}
      {giving ? <GiveMaterial projectId={projectId} itemId={giving.itemId} onClose={() => setGiving(null)} onGiven={(m) => { setGiving(null); setDone(m); void load(); }} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  table: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: 16 },
  headPhone: { minHeight: 0, paddingHorizontal: 0 },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  key: { width: 11, height: 11, borderRadius: 2, marginLeft: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: 1, borderColor: glass.line },
  th: { fontSize: 14, color: colors.textMuted },
  td: { fontSize: 15, color: colors.text },
  bold: { fontWeight: '700' },
  item: { flex: 1.6, minWidth: 160 },
  num: { width: 86, textAlign: 'right' },
  bar: { flex: 1, minWidth: 100 },
  who: { flex: 1, minWidth: 110 },
  act: { width: 78 },
  share: { flexDirection: 'row', gap: 2, height: 10, borderRadius: 2, overflow: 'hidden', backgroundColor: '#E6EBF1' },
  given: { backgroundColor: palette.blue },
  left: { backgroundColor: palette.sky },
  person: { fontSize: 15, fontWeight: '600', color: colors.text },
  small: { fontSize: 13.5, color: colors.textMuted },
  cards: { gap: 10 },
  card: { gap: 9, padding: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  done: { padding: 12, borderRadius: radius.md, backgroundColor: '#E3F1E8' },
  doneText: { fontSize: 15, fontWeight: '600', color: colors.success },
});
