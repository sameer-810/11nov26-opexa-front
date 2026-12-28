import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Progress } from '../../../shared/ui/page';
import { useData } from '../../inventory/ui';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { vendorApi } from '../api/vendorApi';
import type { VendorPerformance } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'VendorRanking'>;
const pct = (n: number | null) => (n === null ? 'Not known' : `${n}%`);
const lead = (v: VendorPerformance) => (v.avgLeadDays === null ? 'Not known' : `${v.avgLeadDays} days`);
const COLS: Column<VendorPerformance>[] = [
  { key: 'name', label: 'Supplier', width: 220, render: (v) => v.vendorName ?? '', sort: (v) => v.vendorName ?? '', textStyle: () => ({ fontWeight: '600' }) },
  { key: 'score', label: 'Marks Of 100', width: 120, align: 'right', render: (v) => v.score ?? '', sort: (v) => v.score ?? -1 },
  { key: 'time', label: 'On Time', width: 170, render: (v) => (v.onTimePct === null ? 'Not known' : <Progress value={v.onTimePct} label={`${v.onTimePct} of 100`} />), csv: (v) => pct(v.onTimePct), sort: (v) => v.onTimePct ?? -1 },
  { key: 'lead', label: 'Comes In', width: 110, render: lead, sort: (v) => v.avgLeadDays ?? 9999 },
  { key: 'short', label: 'Short', width: 100, align: 'right', render: (v) => pct(v.shortPct), sort: (v) => v.shortPct ?? -1 },
  { key: 'damaged', label: 'Damaged', width: 100, align: 'right', render: (v) => pct(v.damagedPct), sort: (v) => v.damagedPct ?? -1 },
  { key: 'bills', label: 'Wrong Bills', width: 110, align: 'right', render: (v) => v.invoiceMismatches, sort: (v) => v.invoiceMismatches },
];

// Suppliers side by side: on time, complete and undamaged supply, and right bills.
export function VendorRankingScreen({ navigation }: Props) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [applied, setApplied] = useState<{ from?: string; to?: string }>({});
  const fetcher = useCallback(() => vendorApi.ranking(applied), [applied]);
  const { data, error, reload } = useData(fetcher);
  const valid = (!from || isDate(from)) && (!to || isDate(to));

  return (
    <AppScreen title="Compare Suppliers" subtitle={data ? `${formatDate(data.from)} to ${formatDate(data.to)}` : undefined} onBack={() => navigation.navigate('Vendors')} testID="vendor-ranking-screen">
      <View style={st.bar}>
        <View style={st.box}><DateBox label="From" value={from} onChange={setFrom} testID="rank-from" /></View>
        <View style={st.box}><DateBox label="To" value={to} onChange={setTo} testID="rank-to" /></View>
        <Button title="Show" variant="outline" disabled={!valid} onPress={() => setApplied({ from: from || undefined, to: to || undefined })} testID="rank-apply" />
      </View>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {data ? <DataTable columns={COLS} rows={data.vendors} keyOf={(v) => v.vendorId} testID="ranking" exportName="Compare suppliers" empty="No orders, deliveries or bills in these dates." rowTestID={(v) => `rank-${v.vendorName}`} onRowPress={(v) => navigation.navigate('VendorDetail', { id: v.vendorId })}
        phoneRow={(v) => ({ title: v.vendorName ?? '', sub: `On time ${pct(v.onTimePct).toLowerCase()}, comes in ${lead(v).toLowerCase()}, short ${pct(v.shortPct).toLowerCase()}, damaged ${pct(v.damagedPct).toLowerCase()}`, right: v.score === null ? undefined : `${v.score}` })} /> : null}
    </AppScreen>
  );
}

const st = StyleSheet.create({ bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }, box: { flexGrow: 1, flexBasis: 150, maxWidth: 240 } });
