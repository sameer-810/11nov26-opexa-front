import { useCallback } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { formatDate, formatMoney } from '../../../shared/format';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { inventoryApi } from '../api/inventoryApi';
import { noCode, plain } from '../blocks';
import { s, useData } from '../ui';

const ACTION: Record<string, string> = {
  issued: 'Given out', returned: 'Returned', condition: 'Condition changed', missing: 'Lost', damaged: 'Broken', scrapped: 'Thrown away',
  repair_sent: 'Sent for repair', repaired: 'Repaired', maintenance: 'Service',
};

// A tool's history: issues and returns with conditions, lost / damaged with responsibility, repairs and services.
export function ToolHistoryPanel({ id }: { id: string }) {
  const fetcher = useCallback(() => inventoryApi.tool(id), [id]);
  const { data, error, reload } = useData(fetcher);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <ActivityIndicator />;
  return (
    <View style={s.form} testID="tool-history">
      {data.nextServiceDue ? <Text style={data.serviceDue ? s.warn : s.muted}>Next service due {formatDate(data.nextServiceDue)}</Text> : null}
      <Text style={s.title}>Repairs And Service</Text>
      {data.maintenance.length === 0 ? <Text style={s.muted}>None yet.</Text> : null}
      {data.maintenance.map((m) => (
        <Text key={m.id} style={s.muted} testID={`tool-maint-${m.id}`}>
          {[formatDate(m.date), `${plain(m.type)}${m.status === 'open' ? ', still away' : ''}`, m.vendor, formatMoney(m.cost), noCode(m.project) || 'Office', m.notes, m.nextDueDate && `next ${formatDate(m.nextDueDate)}`].filter(Boolean).join(', ')}
        </Text>
      ))}
      <Text style={s.title}>History</Text>
      {data.history.map((h, i) => (
        <Text key={`${h.date}-${i}`} style={s.muted}>
          {[formatDate(h.date), ACTION[h.action] ?? h.action, h.holderName, noCode(h.project), h.condition && plain(h.condition).toLowerCase(), h.responsible && `responsible ${h.responsible.name}`, h.recoveryAmount && `to recover ${formatMoney(h.recoveryAmount)}`, h.note, h.by && `written by ${h.by}`].filter(Boolean).join(', ')}
        </Text>
      ))}
    </View>
  );
}
