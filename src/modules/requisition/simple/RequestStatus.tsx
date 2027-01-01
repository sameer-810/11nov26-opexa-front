import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { Notice } from '../../../shared/ui/simple';
import type { Requisition, RequisitionLine } from '../types';

type Tone = 'info' | 'good' | 'wait' | 'problem';

// What is happening with the request, in one plain sentence (Simple Mode).
export function statusSentence(req: Requisition): { tone: Tone; text: string } {
  const lines = req.lines.filter((l) => l.status !== 'rejected');
  const received = lines.reduce((n, l) => n + (l.received ?? 0), 0);
  const pending = lines.reduce((n, l) => n + (l.pending ?? 0), 0);
  switch (req.status) {
    case 'draft': return { tone: 'info', text: 'Not sent yet. Only you can see it.' };
    case 'pending_approval': {
      const over = req.lines.some((l) => l.variationId) ? ' Some quantities are more than planned, so a manager must approve them first.' : '';
      return { tone: 'wait', text: `Waiting for approval.${over}` };
    }
    case 'sent_back': return { tone: 'problem', text: 'Sent back to you. Change it and send it again.' };
    case 'rejected': return { tone: 'problem', text: 'Not approved.' };
    case 'cancelled': return { tone: 'info', text: `Cancelled.${req.cancelReason ? ` Why: ${req.cancelReason}` : ''}` };
    default:
      if (req.closedAt) return { tone: 'info', text: 'Closed. Nothing more will come on this request.' };
      if (lines.length && pending <= 1e-9) return { tone: 'good', text: 'Everything has arrived.' };
      if (received > 0) return { tone: 'good', text: 'Approved. Part of the material has arrived.' };
      if (req.purchaseStatus === 'ordered' || req.purchaseStatus === 'partly-ordered') return { tone: 'good', text: 'Approved. The material has been ordered.' };
      return { tone: 'good', text: 'Approved. The purchaser is arranging the material.' };
  }
}

function lineNote(req: Requisition, l: RequisitionLine): string | null {
  if (l.approvedEarlier && req.status !== 'open') return 'Approved already';
  if (l.status === 'rejected') return `Not approved${l.rejectReason ? `: ${l.rejectReason}` : ''}`;
  if (l.status === 'reduced') return `Approved ${formatNumber(l.qtyApproved ?? 0)} ${l.unit} (you asked ${formatNumber(l.qtyRequested)})`;
  if (l.newMaterial) return 'New material: the purchaser will check it';
  if (!l.workOrderItemId || l.billable === false) return 'Extra material';
  return null;
}

// The request's items as cards with three numbers: asked, arrived, still to come. No table.
export function SimpleRequestLines({ req }: { req: Requisition }) {
  return (
    <View style={styles.list} testID="simple-req-lines">
      {req.lines.map((l) => {
        const note = lineNote(req, l);
        return (
          <View key={l.id} style={[styles.card, (l.status === 'rejected' || (l.approvedEarlier && req.status !== 'open')) && styles.off]} testID={`simple-req-line-${l.serialNo}`}>
            <Text style={styles.name}>{l.description}</Text>
            {note ? <Text style={[styles.note, l.status === 'rejected' && styles.bad]}>{note}</Text> : null}
            {l.status === 'rejected' ? null : (
              <Text style={styles.qty}>
                Asked {formatNumber(l.qtyRequested)} {l.unit} · Arrived {formatNumber(l.received ?? 0)} · Still to come {formatNumber(l.pending ?? 0)}
              </Text>
            )}
            {(l.awaitingConfirmation ?? 0) > 0 ? <Text style={styles.note}>{formatNumber(l.awaitingConfirmation ?? 0)} {l.unit} arrived, waiting for the store to confirm</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

export function SimpleRequestStatus({ req }: { req: Requisition }) {
  const s = statusSentence(req);
  return <Notice tone={s.tone} testID="simple-req-status">{s.text}</Notice>;
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 4 },
  off: { opacity: 0.7 },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  qty: { fontSize: 17, color: colors.text },
  note: { fontSize: 16, color: '#92400E', fontWeight: '600' },
  bad: { color: colors.danger },
});
