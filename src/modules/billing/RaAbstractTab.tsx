import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatDate, formatMoney, formatNumber } from '../../shared/format';
import { ErrorState } from '../../shared/ui/ErrorState';
import { StatusChip } from '../../shared/ui/StatusChip';
import { colors, radius } from '../../shared/designSystem';
import { s, useData } from '../inventory/ui';
import { billingApi, type PaymentStatus } from './billingApi';

export const PAYMENT_BADGE: Record<PaymentStatus, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  paid: { label: 'Paid', tone: 'success' }, part_paid: { label: 'Part paid', tone: 'warning' }, unpaid: { label: 'Unpaid', tone: 'danger' },
};
const HEAD = ['S.No', 'Item', 'Unit', 'Revised qty', 'Previous', 'This bill', 'Cumulative', 'Remaining', 'Previous ₹', 'This bill ₹', 'Cumulative ₹', 'Remaining ₹'];
const W = [60, 220, 56, 90, 80, 80, 90, 90, 110, 110, 120, 120];

// Phase 5: the running-account abstract for the project, as on the RA bill print.
export function RaAbstractTab({ projectId, onInvoice }: { projectId: string; onInvoice: (id: string) => void }) {
  const fetcher = useCallback(() => billingApi.raAbstract(projectId), [projectId]);
  const { data, error, reload } = useData(fetcher);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;
  const billedLines = data.lines.filter((l) => l.cumulativeQty > 0 || l.currentQty > 0);
  return (
    <View style={s.list} testID="ra-tab">
      <Text style={s.title}>{data.current ? `This bill: ${data.current.label} (${data.current.status === 'draft' ? 'draft' : 'issued'}) · ${formatDate(data.current.invoiceDate)}` : 'No RA bill yet.'}</Text>
      <ScrollView horizontal>
        <View style={st.table} testID="ra-lines">
          <View style={[st.tr, st.head]}>{HEAD.map((h, i) => <Text key={h} style={[st.th, { width: W[i] }, i > 2 && st.right]}>{h}</Text>)}</View>
          {billedLines.map((l) => {
            const cells = [l.serialNo, l.description, l.unit, formatNumber(l.revisedQty), formatNumber(l.previousQty), formatNumber(l.currentQty), formatNumber(l.cumulativeQty), formatNumber(l.remainingQty),
              formatMoney(l.previousAmount), formatMoney(l.currentAmount), formatMoney(l.cumulativeAmount), formatMoney(l.remainingAmount)];
            return (
              <View key={l.workOrderItemId} style={st.tr} testID={`ra-line-${l.serialNo}`}>
                {cells.map((c, i) => <Text key={HEAD[i]} style={[st.td, { width: W[i] }, i > 2 && st.right, i === 5 && st.bold, i === 7 && l.remainingQty < 0 && st.over]}>{c}</Text>)}
              </View>
            );
          })}
        </View>
      </ScrollView>
      {billedLines.length === 0 ? <Text style={s.muted}>No BOQ quantity billed yet.</Text> : null}
      {data.milestones.length ? (
        <View style={s.list} testID="ra-slabs">
          <Text style={s.title}>Payment-term slabs</Text>
          {data.milestones.map((m) => (
            <Text key={m.milestoneId} style={s.muted} testID={`ra-slab-${m.name}`}>{m.name}: value {formatMoney(m.planAmount)} · previous {formatMoney(m.previousAmount)} · this bill {formatMoney(m.currentAmount)} · cumulative {formatMoney(m.cumulativeAmount)} · remaining {formatMoney(m.remainingAmount)}</Text>
          ))}
        </View>
      ) : null}
      <Text style={s.title}>Bills issued</Text>
      {data.bills.map((b) => (
        <Pressable key={b.id} onPress={() => onInvoice(b.id)} style={s.card} testID={`ra-bill-${b.label}`}>
          <View style={s.row}><Text style={s.number}>{b.label}</Text><StatusChip label={PAYMENT_BADGE[b.paymentStatus].label} tone={PAYMENT_BADGE[b.paymentStatus].tone} testID={`ra-pay-${b.label}`} /></View>
          <Text style={s.muted}>{formatDate(b.invoiceDate)} · total {formatMoney(b.total)} · outstanding {formatMoney(b.outstanding)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, alignItems: 'center' },
  head: { backgroundColor: colors.surfaceAlt },
  th: { fontSize: 13, fontWeight: '700', padding: 8, color: colors.text },
  td: { fontSize: 14, padding: 8, color: colors.text },
  right: { textAlign: 'right' },
  bold: { fontWeight: '700' },
  over: { color: colors.danger, fontWeight: '700' },
});
