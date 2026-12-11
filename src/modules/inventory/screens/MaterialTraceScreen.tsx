import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatMoneyOpt, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { inventoryApi } from '../api/inventoryApi';
import type { TraceRow } from '../types';
import { s, useData } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'MaterialTrace'>;
const label = (t: string) => t.replace(/_/g, ' ');
const origin = (r: TraceRow) => r.origins.map((o) => [o.supplier || o.source, o.document, typeof o.rate === 'number' ? `@ ${formatMoneyOpt(o.rate)}` : '', o.firstProject ? `first ${o.firstProject}` : '', r.origins.length > 1 ? `(${formatNumber(o.qty)})` : ''].filter(Boolean).join(' · ')).join('; ');

// P9: one product followed through every project and store, oldest first, with the running balance of the chosen
// view and, on each row, where that stock originally came from.
export function MaterialTraceScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const [project, setProject] = useState('');
  const fetcher = useCallback(() => inventoryApi.trace(id, project ? { projectId: project } : {}), [id, project]);
  const { data, error, reload } = useData(fetcher);
  const back = () => navigation.navigate('MaterialHistory', { id });
  const unit = data?.material.unit ?? '';
  const columns: Column<TraceRow>[] = [
    { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.date) },
    { key: 'txn', label: 'Transaction', width: 200, render: (r) => `${r.txnNo} · ${label(r.type)}` },
    { key: 'project', label: 'Project', width: 200, render: (r) => r.project || (r.location.kind === 'warehouse' ? 'Main store' : '—') },
    { key: 'where', label: 'Location', width: 180, render: (r) => r.location.name },
    { key: 'in', label: 'In', width: 90, align: 'right', render: (r) => (r.inQty ? `${formatNumber(r.inQty)} ${unit}` : '') },
    { key: 'out', label: 'Out', width: 90, align: 'right', render: (r) => (r.outQty ? `${formatNumber(r.outQty)} ${unit}` : '') },
    { key: 'bal', label: 'Balance', width: 100, align: 'right', render: (r) => `${formatNumber(r.balance)} ${unit}` },
    { key: 'ref', label: 'Reference', width: 170, render: (r) => [r.refNo, r.note].filter(Boolean).join(' · ') },
    { key: 'origin', label: 'Origin (supplier · document · rate · first project)', width: 320, render: (r) => origin(r) },
  ];
  return (
    <AppScreen title={data ? `${data.material.name} - traceability` : 'Traceability'} subtitle={data ? `${data.material.code} · ${unit}` : undefined} onBack={back} testID="material-trace" crumbs={[{ label: 'Store', onPress: () => navigation.navigate('Store') }, { label: 'Product history', onPress: back }, { label: 'Traceability' }]}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {data ? (
        <View style={s.list}>
          <ChoiceChips label="Project" options={[{ value: '', label: 'All (company balance)' }, ...data.projects.map((p) => ({ value: p.id, label: p.name }))]} value={project} onChange={setProject} testID="trace-project" />
          <Text style={s.muted}>Balance is the running quantity of the chosen view: the whole company, or one project's sites. Origin follows the stock first-in first-out through returns, stores and transfers.</Text>
          <Text style={s.title} testID="trace-count">{data.rows.length} movement(s)</Text>
          <DataTable exportName="Material trace" columns={columns} rows={data.rows} keyOf={(r) => r.id} testID="trace" empty="No movements for this product yet." />
        </View>
      ) : null}
    </AppScreen>
  );
}
