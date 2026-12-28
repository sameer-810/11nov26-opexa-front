import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatMoneyOpt, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Two, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { inventoryApi } from '../api/inventoryApi';
import { b, Fit, noCode, plain } from '../blocks';
import type { TraceRow } from '../types';
import { useData } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'MaterialTrace'>;
// Who supplied it, on which paper, at what rate, and the project that had it first.
const origin = (r: TraceRow) => r.origins.map((o) => [o.supplier || o.source, o.document, typeof o.rate === 'number' ? formatMoneyOpt(o.rate) : '', o.firstProject ? `first at ${noCode(o.firstProject)}` : '', r.origins.length > 1 ? formatNumber(o.qty) : ''].filter(Boolean).join(', ')).join('; ');

// One product followed through every project and store, oldest first, with the quantity left after each step.
export function MaterialTraceScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const wide = useWide(768);
  const [project, setProject] = useState('');
  const { data, error, reload } = useData(useCallback(() => inventoryApi.trace(id, project ? { projectId: project } : {}), [id, project]));
  const back = () => navigation.navigate('MaterialHistory', { id });
  const columns: Column<TraceRow>[] = [
    { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.date) },
    { key: 'what', label: 'What Happened', width: 170, render: (r) => <Fit><Two title={plain(r.type)} sub={[r.txnNo, r.refNo, r.note].filter(Boolean).join(', ')} /></Fit>, csv: (r) => `${plain(r.type)}, ${r.txnNo}` },
    { key: 'where', label: 'Place', width: 140, render: (r) => noCode(r.project) || r.location.name },
    { key: 'in', label: 'In', width: 65, align: 'right', render: (r) => (r.inQty ? formatNumber(r.inQty) : '') },
    { key: 'out', label: 'Out', width: 65, align: 'right', render: (r) => (r.outQty ? formatNumber(r.outQty) : '') },
    { key: 'left', label: 'Left', width: 65, align: 'right', render: (r) => formatNumber(r.balance) },
    { key: 'origin', label: 'Came From', width: 230, render: (r) => <Fit><Text style={b.text}>{origin(r)}</Text></Fit>, csv: origin },
  ];
  return (
    <AppScreen title={data ? data.material.name : 'Where It Came From'} onBack={back} testID="material-trace">
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {data ? (
        <>
          <View style={wide ? { width: 320 } : undefined}><SelectField label="Project" options={[{ value: '', label: 'All Projects' }, ...data.projects.map((p) => ({ value: p.id, label: noCode(p.name) }))]} value={project} onChange={setProject} testID="trace-project" /></View>
          <Text style={b.small} testID="trace-count">{data.rows.length === 1 ? '1 movement' : `${data.rows.length} movements`}, counted in {data.material.unit}</Text>
          <DataTable exportName="Material trace" columns={columns} rows={data.rows} keyOf={(r) => r.id} phoneRow={(r) => ({ title: plain(r.type), sub: [formatDate(r.date), noCode(r.project) || r.location.name, r.txnNo, origin(r) && `from ${origin(r)}`].filter(Boolean).join(', '), right: <Text style={r.outQty ? b.bold : b.good}>{r.outQty ? `-${formatNumber(r.outQty)}` : `+${formatNumber(r.inQty)}`}</Text>, extra: <Text style={b.small}>{formatNumber(r.balance)} left</Text> })} testID="trace" empty="No movements for this product yet." />
        </>
      ) : null}
    </AppScreen>
  );
}
