import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { useWide } from '../../../shared/ui/page';
import type { Requisition, RequisitionLine } from '../types';

type Props = { req: Requisition; lotsOf: (lineId: string) => string[]; canCorrect: boolean; images: (l: RequisitionLine) => ReactNode };

const answer = (req: Requisition, l: RequisitionLine): [string, 'success' | 'danger' | 'warning' | 'neutral'] =>
  l.status === 'rejected' || req.status === 'rejected' ? ['Rejected', 'danger'] : l.status === 'reduced' ? [`Approved ${formatNumber(l.qtyApproved ?? 0)}`, 'warning'] : l.status === 'approved' || req.status === 'open' ? ['Approved', 'success']
    : req.status === 'draft' ? ['Not Sent', 'neutral'] : req.status === 'sent_back' ? ['Sent Back', 'warning'] : req.status === 'cancelled' ? ['Cancelled', 'neutral'] : ['Waiting', 'warning'];
const now = (req: Requisition, l: RequisitionLine, canCorrect: boolean) => {
  if (l.status === 'rejected') return canCorrect ? 'Correct It' : 'Will Not Be Bought';
  if (req.status !== 'open') return '—';
  if ((l.pending ?? 0) <= 0) return 'All Came';
  if (req.closedAt) return 'Closed Short';
  if ((l.received ?? 0) > 0) return 'Part Came';
  return (l.dispatched ?? 0) > 0 ? 'On The Way' : (l.ordered ?? 0) > 0 ? 'Ordered' : 'Going To Buy';
};

// Every line of the request with its answer, the reason when it was rejected, and where the material is now.
export function RequestLines({ req, lotsOf, canCorrect, images }: Props) {
  const phone = !useWide(600);
  const boqLine = (l: RequisitionLine) => (!l.workOrderItemId ? <Text testID={`req-extra-${l.serialNo}`} style={s.text}>Extra</Text> : l.billable === false ? `Extra for ${l.serialNo}` : l.serialNo);
  const chip = (l: RequisitionLine) => { const [label, tone] = answer(req, l); return <StatusChip label={label} tone={tone} testID={`req-line-status-${l.serialNo}`} />; };
  const why = (l: RequisitionLine) => l.rejectReason ?? (l.status === 'rejected' ? '' : l.overrideReason ? `More than the BOQ: ${l.overrideReason}` : '');
  const more = (l: RequisitionLine) => {
    const lots = lotsOf(l.id);
    const facts = [l.specification, l.boqQty ? `BOQ ${formatNumber(l.boqQty)}, asked before ${formatNumber(l.previouslyRequested)}` : ''].filter(Boolean).join('. ');
    return (
      <>
        {facts ? <Text style={s.small}>{facts}</Text> : null}
        {l.make ? <Text style={s.small} testID={`req-make-${l.serialNo}`}>Make: {l.make}</Text> : null}
        {l.remark ? <Text style={s.small} testID={`req-remark-${l.serialNo}`}>Remark: {l.remark}</Text> : null}
        {l.newMaterial ? <StatusChip label="New Material, Check It" tone="warning" testID={`req-new-${l.serialNo}`} /> : null}
        {l.overBy > 0 ? <Text style={s.bad}>{formatNumber(l.overBy)} {l.unit} more than the BOQ</Text> : null}
        {(l.awaitingConfirmation ?? 0) > 0 ? <Text style={s.wait} testID={`req-awaiting-${l.serialNo}`}>{formatNumber(l.awaitingConfirmation ?? 0)} {l.unit} received, waiting for confirmation</Text> : null}
        {lots.length ? <Text style={s.small} testID={`req-lots-${l.serialNo}`}>Lots: {lots.join(', ')}</Text> : null}
        {images(l)}
      </>
    );
  };
  const where = (l: RequisitionLine) => (
    <View style={s.gap}>
      <Text style={[s.text, l.status === 'rejected' && s.bad]}>{now(req, l, canCorrect)}</Text>
      {l.status === 'rejected' || req.status !== 'open' ? null : (
        <Text style={s.small}>Ordered {formatNumber(l.ordered ?? 0)}, sent {formatNumber(l.dispatched ?? 0)}, came {formatNumber(l.received ?? 0)}, left <Text testID={`req-pending-${l.serialNo}`}>{formatNumber(l.pending ?? 0)}</Text></Text>
      )}
      {(l.shortClosedQty ?? 0) > 0 ? <Text style={s.small}>{formatNumber(l.shortClosedQty ?? 0)} {l.unit} did not come</Text> : null}
    </View>
  );
  if (phone) {
    return (
      <View style={s.cards}>
        {req.lines.map((l) => (
          <View key={l.id} style={s.card} testID={`req-line-${l.serialNo}`}>
            <View style={s.head}><Text style={[s.b, s.flex]}>{l.workOrderItemId ? `${l.serialNo} ` : ''}{l.description}</Text>{chip(l)}</View>
            <Text style={s.small}>{formatNumber(l.qtyRequested)} {l.unit}{l.workOrderItemId ? '' : ', extra'}</Text>
            {more(l)}
            {why(l) ? <View style={s.rule}><Text style={s.small}>Reason</Text><Text style={s.text}>{why(l)}</Text></View> : null}
            {req.status === 'open' ? <View style={s.rule}>{where(l)}</View> : null}
          </View>
        ))}
      </View>
    );
  }
  const cols: Column<RequisitionLine>[] = [
    { key: 'item', label: 'Item', width: 250, render: (l) => <View style={[s.gap, s.flex]}><Text style={s.text}>{l.description}</Text>{more(l)}</View> },
    { key: 'boq', label: 'BOQ Line', width: 80, render: boqLine },
    { key: 'asked', label: 'Asked', width: 90, align: 'right', render: (l) => `${formatNumber(l.qtyRequested)} ${l.unit}` },
    { key: 'answer', label: 'Answer', width: 120, render: chip },
    { key: 'why', label: 'Reason From The Approver', width: 210, render: (l) => (why(l) ? <Text style={s.b}>{why(l)}</Text> : '—') },
    { key: 'now', label: 'Now', width: 190, render: where },
  ];
  return <DataTable columns={cols} rows={req.lines} keyOf={(l) => l.id} rowTestID={(l) => `req-line-${l.serialNo}`} />;
}

const s = StyleSheet.create({
  cards: { gap: 10 },
  card: { gap: 4, padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rule: { borderTopWidth: 1, borderColor: colors.border, marginTop: 6, paddingTop: 8 },
  gap: { gap: 3 },
  flex: { flex: 1 },
  text: { fontSize: 15, lineHeight: 20, color: colors.text },
  b: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  bad: { fontSize: 14.5, lineHeight: 20, fontWeight: '600', color: colors.danger },
  wait: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: '#8A3F0C' },
});
