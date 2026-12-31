import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate, formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import type { Revision } from '../../projectFinance/projectFinanceApi';
import { variationChip, type Variation } from '../../variation/types';

type State = 'done' | 'now' | 'bad' | 'later';
type Step = [name: string, sub: string, state: State];
const TONE: Record<State, { text: string; bg: string }> = {
  done: { text: colors.success, bg: '#ECF6EF' },
  now: { text: colors.warning, bg: '#FFFBEB' },
  bad: { text: colors.danger, bg: '#FBEDEA' },
  later: { text: colors.textMuted, bg: colors.surface },
};

type Props = {
  boqStatus: 'draft' | 'submitted' | 'approved' | 'rejected' | 'revision_required';
  lineCount: number;
  baseline?: Revision; // the tender BOQ's own approval (revision 0)
  waitingFor: string; // known to the owner only
  variations: Variation[]; // of this BOQ's lines
  unsent: boolean; // typed in the sheet, not sent yet
  changeWaits: boolean; // a change to the approved BOQ is waiting
  onOpenApprovals?: () => void;
};

// Where the BOQ stands, in three steps. Pressing a step opens its details.
export function BoqStatusLine({ boqStatus, lineCount, baseline, waitingFor, variations, unsent, changeWaits, onOpenApprovals }: Props) {
  const [open, setOpen] = useState(0);
  const approved = boqStatus === 'approved';
  const back = baseline?.decision?.action === 'sent_back' ? 'Sent back' : baseline?.decision?.action === 'rejected' || boqStatus === 'rejected' ? 'Rejected' : '';
  const live = variations.filter((v) => v.status !== 'cancelled');

  const tender: Step = boqStatus === 'draft' || boqStatus === 'rejected' ? ['Tendering', 'Draft', 'now'] : ['Tendering', 'Done', 'done'];
  const approval: Step = approved ? ['Tender Approval', 'Approved', 'done']
    : boqStatus === 'submitted' ? ['Tender Approval', 'Waiting for approval', 'now']
      : boqStatus === 'revision_required' ? ['Tender Approval', 'Reapproval required', 'now']
        : back ? ['Tender Approval', back, 'bad'] : ['Tender Approval', 'Not sent', 'later'];
  const variation: Step = !approved ? ['Variation', 'After approval', 'later']
    : unsent || live.some((v) => v.status === 'draft') ? ['Variation', 'Not sent', 'now']
      : live.some((v) => v.status === 'sent_back') ? ['Variation', 'Sent back', 'bad']
        : changeWaits || live.some((v) => v.status === 'pending_approval' || v.reapprovalRequired) ? ['Variation', 'Waiting for approval', 'now']
          : live.some((v) => v.status === 'approved') ? ['Variation', 'Approved', 'done']
            : live.length ? ['Variation', 'Rejected', 'bad'] : ['Variation', 'None', 'later'];

  const line = (text: string) => <Text style={styles.text}>{text}</Text>;
  const details: ReactNode[] = [
    line(`${lineCount} line${lineCount === 1 ? '' : 's'} in this BOQ.`),
    <>
      {line(approval[1] === 'Waiting for approval' && waitingFor ? `Waiting for ${waitingFor}.` : `${approval[1]}.`)}
      {baseline ? line(`Sent ${formatDate(baseline.createdAt)}.`) : null}
      {baseline?.decision ? line(`${{ approved: 'Approved', rejected: 'Rejected', sent_back: 'Sent back' }[baseline.decision.action]} by ${baseline.decision.by ?? '—'} on ${formatDate(baseline.decision.at)}${baseline.decision.comment ? `: ${baseline.decision.comment}` : ''}`) : null}
      {boqStatus === 'submitted' && onOpenApprovals ? <Button title="Open Approvals" variant="outline" onPress={onOpenApprovals} style={styles.self} testID="boq-line-approvals" /> : null}
    </>,
    <>
      {changeWaits ? line('A change to the approved BOQ is waiting for approval.') : null}
      {live.length ? live.map((v) => {
        const chip = variationChip(v);
        return (
          <View key={v.id} style={styles.row}>
            <Text style={styles.text}>{v.number} · Sr. {v.serialNo} · {v.description} · {v.extraQty > 0 ? '+' : ''}{formatNumber(v.extraQty)} {v.unit}</Text>
            <StatusChip label={chip.label} tone={chip.tone} />
          </View>
        );
      }) : line(approved ? 'No variations yet.' : 'Variations open after the tender is approved.')}
    </>,
  ];

  return (
    <View style={styles.wrap} testID="boq-status-line">
      <View style={styles.steps}>
        {[tender, approval, variation].map(([name, sub, state], i) => (
          <Pressable key={name} onPress={() => setOpen(open === i + 1 ? 0 : i + 1)} accessibilityRole="button" accessibilityState={{ expanded: open === i + 1 }} testID={`boq-step-${i + 1}`}
            style={[styles.step, { backgroundColor: TONE[state].bg }, open === i + 1 && { borderColor: TONE[state].text, borderWidth: 2 }]}>
            <Text style={styles.name}>{i + 1}. {name}</Text>
            <Text style={[styles.sub, { color: TONE[state].text }]}>{sub}</Text>
          </Pressable>
        ))}
      </View>
      {open ? <View style={styles.details} testID="boq-step-details">{details[open - 1]}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  steps: { flexDirection: 'row', gap: spacing.sm },
  step: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 },
  name: { fontSize: 14, fontWeight: '600', color: colors.text },
  sub: { fontSize: 13 },
  details: { gap: spacing.xs, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  text: { fontSize: 14, color: colors.text },
  self: { alignSelf: 'flex-start' },
});
