import { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../shared/designSystem';
import { formatDate, formatNumber } from '../../shared/format';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Two } from '../../shared/ui/page';
import { StatusChip } from '../../shared/ui/StatusChip';
import { useData } from '../inventory/ui';
import { Fill } from '../invoice/components/Fill';
import { rupees } from '../invoice/money';
import { billingApi, type PaymentStatus, type RaLine, type RaSlab } from './billingApi';

export const PAYMENT_BADGE: Record<PaymentStatus, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  paid: { label: 'Paid', tone: 'success' }, part_paid: { label: 'Part paid', tone: 'warning' }, unpaid: { label: 'Not paid', tone: 'danger' },
};
// Quantity with its money below.
const both = (key: string, label: string, qty: (l: RaLine) => number, amount: (l: RaLine) => number): Column<RaLine> => ({
  key, label, width: 110, align: 'right', render: (l) => <View style={st.right}><Text style={[st.text, qty(l) < 0 && st.over]}>{formatNumber(qty(l))}</Text><Text style={st.muted}>{rupees(amount(l))}</Text></View>, total: (ls) => rupees(ls.reduce((n, l) => n + amount(l), 0)),
});
const LINES: Column<RaLine>[] = [
  { key: 'item', label: 'Item', width: 190, render: (l) => <Fill><Two title={`${l.serialNo} ${l.description}`} sub={l.unit} /></Fill> },
  { key: 'boq', label: 'BOQ', width: 70, align: 'right', render: (l) => formatNumber(l.revisedQty) },
  both('before', 'Billed Before', (l) => l.previousQty, (l) => l.previousAmount),
  both('now', 'This Bill', (l) => l.currentQty, (l) => l.currentAmount),
  both('total', 'Billed In All', (l) => l.cumulativeQty, (l) => l.cumulativeAmount),
  both('left', 'Left', (l) => l.remainingQty, (l) => l.remainingAmount),
];
const money = (key: string, label: string, f: (m: RaSlab) => number): Column<RaSlab> => ({ key, label, width: 120, align: 'right', render: (m) => rupees(f(m)) });
const TERMS: Column<RaSlab>[] = [
  { key: 'name', label: 'Payment Term', width: 180, render: (m) => <Two title={m.name} /> },
  money('value', 'Amount', (m) => m.planAmount), money('before', 'Billed Before', (m) => m.previousAmount), money('now', 'This Bill', (m) => m.currentAmount), money('total', 'Billed In All', (m) => m.cumulativeAmount), money('left', 'Left', (m) => m.remainingAmount),
];

// The running bill of the project item by item: billed before, in this bill, in all, and left.
export function RaAbstractTab({ projectId, onInvoice }: { projectId: string; onInvoice: (id: string) => void }) {
  const { data, error, reload } = useData(useCallback(() => billingApi.raAbstract(projectId), [projectId]));
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <ActivityIndicator />;
  const billed = data.lines.filter((l) => l.cumulativeQty > 0 || l.currentQty > 0);
  return (
    <View style={st.gap} testID="ra-tab">
      <Text style={st.text}>{data.current ? `This bill: ${data.current.label} (${data.current.status === 'draft' ? 'draft' : 'sent'}), ${formatDate(data.current.invoiceDate)}` : 'No RA bill yet.'}</Text>
      <DataTable columns={LINES} rows={billed} keyOf={(l) => l.workOrderItemId} testID="ra-lines" rowTestID={(l) => `ra-line-${l.serialNo}`} empty="No BOQ quantity is billed yet." footLabel="Total"
        phoneRow={(l) => ({ title: `${l.serialNo} ${l.description}`, sub: `BOQ ${formatNumber(l.revisedQty)} ${l.unit}, billed ${formatNumber(l.cumulativeQty)}, left ${formatNumber(l.remainingQty)}`, right: rupees(l.cumulativeAmount) })} />
      {data.milestones.length ? <DataTable columns={TERMS} rows={data.milestones} keyOf={(m) => m.milestoneId} testID="ra-slabs" rowTestID={(m) => `ra-slab-${m.name}`}
        phoneRow={(m) => ({ title: m.name, sub: `Billed ${rupees(m.cumulativeAmount)} of ${rupees(m.planAmount)}`, right: rupees(m.remainingAmount) })} /> : null}
      <DataTable testID="ra-bills" rows={data.bills} keyOf={(b) => b.id} rowTestID={(b) => `ra-bill-${b.label}`} onRowPress={(b) => onInvoice(b.id)} empty="No bill is sent yet." columns={[
        { key: 'bill', label: 'Bills Sent', width: 180, render: (b) => b.label },
        { key: 'date', label: 'Date', width: 130, render: (b) => formatDate(b.invoiceDate), sort: (b) => b.invoiceDate },
        { key: 'total', label: 'Amount', width: 140, align: 'right', render: (b) => rupees(b.total), sort: (b) => b.total },
        { key: 'due', label: 'To Come', width: 140, align: 'right', render: (b) => (b.outstanding ? rupees(b.outstanding) : '') },
        { key: 'status', label: 'Status', width: 130, render: (b) => <StatusChip label={PAYMENT_BADGE[b.paymentStatus].label} tone={PAYMENT_BADGE[b.paymentStatus].tone} testID={`ra-pay-${b.label}`} /> },
      ]} />
    </View>
  );
}

const st = StyleSheet.create({
  gap: { gap: 14 },
  right: { alignItems: 'flex-end' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  over: { color: colors.danger, fontWeight: '600' },
});
