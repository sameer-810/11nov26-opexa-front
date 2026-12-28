import { useCallback, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, SearchBox, Tabs, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { dayMonth, plural } from '../../purchaseOrder/where';
import { PickFirst, requestsToBuy } from '../components/PickFirst';
import { RFQ_LABEL, RFQ_TONE, type Rfq } from '../types';
import { Loading, rfqsWithNames, useLoad } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Rfqs'>;
const FILTERS = [{ value: '', label: 'All' }, ...(['draft', 'sent', 'closed', 'cancelled'] as const).map((value) => ({ value, label: RFQ_LABEL[value] }))];
const quotesIn = (r: Rfq) => `${r.quotedCount ?? 0} of ${r.suppliers.length} in`;
const nameOf = (r: Rfq) => r.requisitionNumber ?? r.number;

export function RfqsScreen({ navigation }: Props) {
  const wide = useWide(600);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const fetcher = useCallback(() => rfqsWithNames({ status }), [status]);
  const { data, error, reload } = useLoad(fetcher);
  const open = (r: Rfq) => (r.status === 'sent' && r.quotedCount ? navigation.navigate('RfqComparison', { id: r.id }) : navigation.navigate('RfqDetail', { id: r.id }));
  const cols: Column<Rfq>[] = [
    { key: 'for', label: 'Quotes For', width: 150, render: nameOf, sort: nameOf, search: (r) => `${nameOf(r)} ${r.number}`, textStyle: () => ({ fontWeight: '600' }) },
    { key: 'project', label: 'Project', width: 210, render: (r) => r.projectName ?? '', sort: (r) => r.projectName ?? '', search: (r) => r.projectName },
    { key: 'items', label: 'Items', width: 80, align: 'right', render: (r) => r.lines.length },
    { key: 'quotes', label: 'Quotes', width: 120, render: quotesIn, sort: (r) => r.quotedCount ?? 0 },
    { key: 'by', label: 'Quote By', width: 140, render: (r) => dayMonth(r.deadline), sort: (r) => r.deadline },
    { key: 'status', label: 'Status', width: 130, render: (r) => <StatusChip label={RFQ_LABEL[r.status]} tone={RFQ_TONE[r.status]} />, csv: (r) => RFQ_LABEL[r.status] },
    { key: 'open', label: '', width: 120, align: 'right', noExport: true, render: (r) => <Button title={r.status === 'sent' && r.quotedCount ? 'Compare' : 'Open'} variant="outline" onPress={() => open(r)} /> },
  ];
  const ask = <PickFirst title="Get Quotes" icon="plus" style={wide ? undefined : { flex: 1 }} ask="Get Quotes For Which Request?" empty="No approved request has anything left to buy." load={requestsToBuy()} onPick={(requisitionId) => navigation.navigate('NewRfq', { requisitionId })} testID="rfqs-new" />;

  return (
    <AppScreen title="Quotes" onBack={() => navigation.navigate('Procurement')} right={wide ? ask : null} footer={wide ? null : ask} testID="rfqs-screen">
      <Bar>
        <Tabs label="Status" options={FILTERS} value={status} onChange={setStatus} testID="rfqs-filter" />
        {data && data.length > 8 ? <SearchBox label="Search quotes" value={q} onChange={setQ} placeholder="Request or project" testID="rfqs-search" /> : null}
      </Bar>
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {data ? <DataTable columns={cols} rows={data} keyOf={(r) => r.id} testID="rfqs" search={q} exportName="Quotes" empty="No quotes here. Choose Get Quotes to ask suppliers for prices." rowTestID={(r) => `rfq-${r.number}`} onRowPress={(r) => navigation.navigate('RfqDetail', { id: r.id })}
        phoneRow={(r) => ({ title: nameOf(r), sub: [r.projectName, plural(r.lines.length, 'item'), quotesIn(r)].filter(Boolean).join(', '), right: <StatusChip label={RFQ_LABEL[r.status]} tone={RFQ_TONE[r.status]} /> })} /> : null}
    </AppScreen>
  );
}
