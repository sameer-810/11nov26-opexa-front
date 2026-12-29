import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Text, View } from 'react-native';
import { formatDate, formatNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { inventoryApi } from '../api/inventoryApi';
import type { Transfer } from '../types';
import { s, useData, type RowPage } from '../ui';
import { HandoverActions } from './HandoverActions';

const LABEL: Record<string, string> = { dispatched: 'On The Way', partially_received: 'Partly Received', received: 'Received', discrepancy: 'Does Not Match', closed: 'Closed' };
const TONE: Record<string, 'success' | 'warning' | 'info' | 'neutral' | 'danger'> = { dispatched: 'info', partially_received: 'warning', received: 'success', discrepancy: 'danger', closed: 'neutral' };

// Workflow Phase D: material issued from the store to this site; the named engineer confirms it here.
export function StoreIssuesPanel({ projectId, row }: { projectId: string; row: RowPage }) {
  const fetcher = useCallback(() => inventoryApi.transfers({ projectId, status: 'dispatched,partially_received,discrepancy,received,closed' }), [projectId]);
  const { data, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  if (!data?.length) return null;
  const no = (t: Transfer) => t.issueNo || t.number;
  const chip = (t: Transfer) => <StatusChip label={LABEL[t.status] ?? t.status} tone={TONE[t.status] ?? 'neutral'} />;
  const sent = (t: Transfer) => [t.dispatchedAt && `Sent ${formatDate(t.dispatchedAt)}`, t.gatePassNo && `gate pass ${t.gatePassNo}`].filter(Boolean).join(', ');
  const material = (t: Transfer) => t.lines.map((l) => `${l.name}: sent ${formatNumber(l.qtyDispatched)}, received ${formatNumber(l.qtyReceived)} ${l.unit}`);
  const sel = data.find((t) => t.id === row.open);
  const columns: Column<Transfer>[] = [
    { key: 'no', label: 'Issue', width: 120, render: no, sort: no },
    { key: 'sent', label: 'Sent', width: 200, render: sent, sort: (t) => t.dispatchedAt },
    { key: 'material', label: 'Material', width: 300, render: (t) => material(t).join('; ') },
    { key: 'status', label: 'Status', width: 150, csv: (t) => LABEL[t.status] ?? t.status, render: chip },
  ];
  return (
    <View style={s.list} testID="store-issues">
      <Text style={s.title}>From The Main Store</Text>
      {sel ? (
        <View style={s.card} testID={`store-issue-${no(sel)}`}>
          <View style={s.row}><Text style={s.number}>{no(sel)}</Text>{chip(sel)}</View>
          <Text style={s.muted}>{sent(sel)}</Text>
          {material(sel).map((line, n) => <Text key={sel.lines[n].id} style={s.muted}>{line}</Text>)}
          <HandoverActions t={sel} onDone={() => void reload()} />
        </View>
      ) : <DataTable columns={columns} rows={data} keyOf={(t) => t.id} testID="store-issue-list" rowTestID={(t) => `store-issue-${no(t)}`} onRowPress={(t) => row.show(t.id)} />}
    </View>
  );
}
