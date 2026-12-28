import { useCallback, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { Bar, Tabs, Two } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { dayMonth, plural, rupees } from '../../purchaseOrder/where';
import { procurementApi } from '../api/procurementApi';
import { FollowUpForm } from '../components/FollowUpForm';
import type { BoardRow } from '../types';
import { Loading, TwoLines, useLoad } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'FollowUps'>;
const METHOD: Record<string, string> = { call: 'Call', email: 'E-mail', whatsapp: 'WhatsApp', visit: 'Visit', other: 'Other' };
const lastCall = (r: BoardRow) => (r.lastFollowUp ? `${METHOD[r.lastFollowUp.method] ?? r.lastFollowUp.method}, ${dayMonth(r.lastFollowUp.followUpDate)}` : 'Not called yet');
const said = (r: BoardRow) => r.lastFollowUp?.supplierResponse || r.lastFollowUp?.remarks || undefined;
const late = (r: BoardRow) => (r.overdue ? `${plural(r.daysOverdue, 'day')} late` : 'On time');

// Orders still to come: when they were due and what the supplier said last.
export function FollowUpsScreen({ navigation }: Props) {
  const [filter, setFilter] = useState('');
  const [calling, setCalling] = useState<BoardRow | null>(null);
  const fetcher = useCallback(() => procurementApi.followUpBoard({ overdue: filter === 'overdue' ? 'true' : undefined }), [filter]);
  const { data, error, reload } = useLoad(fetcher);
  const add = (r: BoardRow) => <Button title="Add Call" icon="phone" variant="outline" onPress={() => setCalling(r)} testID={`fu-add-${r.number}`} />;
  const cols: Column<BoardRow>[] = [
    { key: 'order', label: 'Order', width: 190, render: (r) => <Two title={r.vendor?.name ?? ''} sub={r.number} />, csv: (r) => `${r.vendor?.name ?? ''}, ${r.number}`, sort: (r) => r.vendor?.name },
    { key: 'project', label: 'Project', width: 170, render: (r) => r.projectName ?? '', sort: (r) => r.projectName },
    { key: 'due', label: 'Coming On', width: 130, render: (r) => (r.expectedDate ? <TwoLines title={dayMonth(r.expectedDate)} sub={late(r)} bad={r.overdue} /> : 'No date'), csv: (r) => (r.expectedDate ? `${formatDate(r.expectedDate)}, ${late(r)}` : ''), sort: (r) => r.expectedDate },
    { key: 'left', label: 'Still To Come', width: 130, align: 'right', render: (r) => <TwoLines title={formatNumber(r.pendingQty)} sub={rupees(r.pendingValue)} right />, csv: (r) => r.pendingQty, sort: (r) => r.pendingValue },
    { key: 'last', label: 'Last Call', width: 220, render: (r) => <Two title={lastCall(r)} sub={said(r)} />, csv: (r) => [lastCall(r), said(r)].filter(Boolean).join(', ') },
    { key: 'next', label: 'Call Again', width: 130, render: (r) => (r.followUpDue ? <StatusChip label="Call Today" tone="warning" /> : r.nextFollowUpDate ? dayMonth(r.nextFollowUpDate) : 'No date'), csv: (r) => (r.nextFollowUpDate ? formatDate(r.nextFollowUpDate) : ''), sort: (r) => r.nextFollowUpDate },
    { key: 'act', label: '', width: 160, align: 'right', noExport: true, render: add },
  ];
  return (
    <AppScreen title="Late Deliveries" onBack={() => navigation.navigate('Procurement')} testID="followups-screen">
      <Bar><Tabs label="Show" options={[{ value: '', label: 'All Orders To Come' }, { value: 'overdue', label: 'Only Late' }]} value={filter} onChange={setFilter} testID="fu-filter" /></Bar>
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {data ? (
        <DataTable columns={cols} rows={data} keyOf={(r) => r.purchaseOrderId} testID="fu-table" rowTestID={(r) => `fu-${r.number}`} exportName="Late deliveries" empty={filter ? 'Nothing is late.' : 'Everything ordered has come.'} onRowPress={(r) => navigation.navigate('PurchaseOrderDetail', { id: r.purchaseOrderId })}
          phoneRow={(r) => ({ title: `${r.vendor?.name ?? ''}, ${r.number}`, sub: [r.expectedDate ? `${dayMonth(r.expectedDate)}, ${late(r).toLowerCase()}` : 'No date', `${formatNumber(r.pendingQty)} to come`, lastCall(r)].join(', '), right: r.overdue ? <StatusChip label="Late" tone="danger" /> : null, extra: add(r) })} />
      ) : null}
      {calling ? <Dialog title={`Call About ${calling.number}`} width={720} onClose={() => setCalling(null)}><FollowUpForm purchaseOrderId={calling.purchaseOrderId} onSaved={() => { setCalling(null); void reload(); }} onCancel={() => setCalling(null)} /></Dialog> : null}
    </AppScreen>
  );
}
