import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { StatusChip } from '../../../shared/ui/StatusChip';
import type { Revision } from '../../projectFinance/projectFinanceApi';

const STATUS: Record<string, { label: string; tone: 'neutral' | 'warning' | 'success' | 'danger' }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending_approval: { label: 'Pending Approval', tone: 'warning' },
  applied: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  sent_back: { label: 'Sent Back', tone: 'warning' },
};
const num = (v: unknown) => (typeof v === 'number' ? v : null);

// One change of a revision in words: what the line was and what was asked. Rates appear only when the server sent them.
function changeText(c: Revision['changes'][number]): string {
  const a = c.after ?? {};
  const b = c.before;
  const parts: string[] = [];
  const q0 = num(b?.quantity); const q1 = num(a.quantity);
  if (q1 !== null && (!b || q0 !== q1)) parts.push(b ? `quantity ${formatNumber(q0 ?? 0)} → ${formatNumber(q1)}` : `quantity ${formatNumber(q1)}`);
  const r0 = num(b?.rate); const r1 = num(a.rate);
  if (r1 !== null && (!b || r0 !== r1)) parts.push(b ? `rate ${formatMoney(r0 ?? 0)} → ${formatMoney(r1)}` : `rate ${formatMoney(r1)}`);
  if (b && b.description !== a.description) parts.push('description changed');
  return `${b ? 'S.No' : 'New line S.No'} ${String(a.serialNo ?? '')} ${String(a.description ?? '')}: ${parts.join(', ') || 'no change'}`;
}

// Revisions of the approved tender BOQ, newest first: status, who asked, what changes, and the decision with its comment.
export function BoqRevisionsPanel({ revisions }: { revisions: Revision[] }) {
  const list = revisions.filter((r) => r.revisionNo > 0);
  if (!list.length) return null;
  return (
    <View style={styles.wrap} testID="boq-revisions">
      <Text style={styles.title}>Tender BOQ revisions</Text>
      {list.map((r) => {
        const st = STATUS[r.status] ?? { label: r.status.replace(/_/g, ' '), tone: 'neutral' as const };
        return (
          <View key={r.id} style={styles.item} testID={`boq-revision-${r.revisionNo}`}>
            <View style={styles.row}>
              <Text style={styles.name}>Revision {r.revisionNo}</Text>
              <StatusChip label={st.label} tone={st.tone} testID={`boq-revision-status-${r.revisionNo}`} />
              <Text style={styles.muted}>Requested by {r.requestedBy ?? '—'} on {formatDate(r.createdAt)}</Text>
            </View>
            <Text style={styles.text}>Reason: {r.reason}</Text>
            {r.changes.map((c, i) => <Text key={i} style={styles.muted}>• {changeText(c)}</Text>)}
            {r.decision ? (
              <Text style={styles.text} testID={`boq-revision-decision-${r.revisionNo}`}>
                {{ approved: 'Approved', rejected: 'Rejected', sent_back: 'Sent back' }[r.decision.action]} by {r.decision.by ?? '—'} on {formatDate(r.decision.at)}{r.decision.comment ? ` · “${r.decision.comment}”` : ''}
              </Text>
            ) : r.status === 'pending_approval' ? <Text style={styles.muted}>Waiting for approval. The approved BOQ and the contract value stay as they are until then.</Text>
              : r.status === 'applied' ? <Text style={styles.muted}>Applied by the company owner on {formatDate(r.appliedAt ?? r.createdAt)}.</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  title: { fontSize: 13, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.6 },
  item: { gap: 3, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: '#EEF0F3' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  text: { fontSize: 13, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
