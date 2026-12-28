import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { Icon } from '../../../shared/ui/Icon';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { useWide } from '../../../shared/ui/page';
import { colors, glass, radius } from '../../../shared/designSystem';
import type { ApprovalLine, LineDecision } from '../api/approvalApi';

// Per line: the quantity to approve (less than asked = reduced), or a reason to reject it. `ok` = approved by hand.
export type LineDraft = { qty: string; rejectReason: string | null; ok?: boolean };

export const draftsFor = (lines: ApprovalLine[]): Record<string, LineDraft> => Object.fromEntries(lines.map((l) => [l.id, { qty: String(l.qtyApproved), rejectReason: null }]));

// Only what changed is sent. Returns an error message instead when a rejected line has no reason.
export function decisionsFor(lines: ApprovalLine[], drafts: Record<string, LineDraft>): LineDecision[] | string {
  const out: LineDecision[] = [];
  for (const l of lines) {
    const d = drafts[l.id];
    if (!d || l.status === 'rejected') continue;
    if (d.rejectReason !== null) {
      if (d.rejectReason.trim().length < 3) return `Write the reason for rejecting ${l.description}`;
      out.push({ lineId: l.id, reject: true, rejectReason: d.rejectReason.trim() });
      continue;
    }
    const q = parseNumber(d.qty);
    if (q === null || q < 0) return `Write a correct quantity for ${l.description}`;
    if (q === 0) return `To approve none of ${l.description}, reject it with a reason`;
    if (q !== l.qtyApproved) out.push({ lineId: l.id, qtyApproved: q });
  }
  return out;
}

type Props = {
  lines: ApprovalLine[]; drafts: Record<string, LineDraft>; onChange: (id: string, d: LineDraft) => void;
  plan?: Record<string, string>; // line id → "60 from store, 140 to buy"
  readOnly?: boolean; limit?: number;
};

export function RequisitionLineDecisions({ lines, drafts, onChange, plan = {}, readOnly, limit }: Props) {
  const phone = !useWide(600);
  const [changing, setChanging] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const shown = limit && !all && lines.length > limit + 1 ? lines.slice(0, limit) : lines;
  return (
    <View style={phone && styles.cards}>
      {shown.map((l, i) => {
        const d = drafts[l.id] ?? { qty: String(l.qtyApproved), rejectReason: null };
        const rejecting = d.rejectReason !== null;
        const extra = l.kind ? l.kind !== 'boq' : l.inBoq === false;
        const qty = `${formatNumber(l.qtyRequested)} ${l.unit}`;
        const sub = [phone ? '' : qty, plan[l.id], !extra && l.balance !== undefined ? `${formatNumber(l.balance)} left in BOQ` : ''].filter(Boolean).join(', ');
        const asked = !extra && l.boqQty !== undefined && l.previouslyRequested ? `${formatNumber(l.previouslyRequested)} of ${formatNumber(l.boqQty)} in the BOQ asked before` : '';
        return (
          <View key={l.id} style={phone ? styles.card : [styles.line, i > 0 && styles.rule]} testID={`approve-line-${l.serialNo}`}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.name}>{l.description}</Text>
                <Text style={styles.sub} testID={`approve-figures-${l.serialNo}`}>{sub}</Text>
              </View>
              {phone ? <Text style={styles.name}>{qty}</Text> : null}
              {!phone && !readOnly && l.status !== 'rejected' ? <Choice l={l} d={d} onChange={onChange} /> : null}
            </View>
            {asked ? <Text style={styles.sub}>{asked}</Text> : null}
            {extra || l.newMaterial || l.overBy || l.status === 'rejected' ? (
              <View style={styles.row}>
                {extra ? <StatusChip label={l.kind === 'package' ? 'Extra For A BOQ Item' : 'Not In BOQ'} tone="warning" testID={`approve-extra-${l.serialNo}`} /> : null}
                {l.overBy ? <StatusChip label={`${formatNumber(l.overBy)} ${l.unit} More Than BOQ`} tone="warning" /> : null}
                {l.newMaterial ? <StatusChip label="New Material, Check It" tone="warning" testID={`approve-new-${l.serialNo}`} /> : null}
                {l.status === 'rejected' ? <StatusChip label="Rejected" tone="danger" /> : null}
              </View>
            ) : null}
            {extra ? <Text style={styles.sub}>Approving it does not change the BOQ quantity or rate.</Text> : null}
            {l.reason ? <Text style={styles.sub}>Why extra: {l.reason}</Text> : null}
            {l.specification ? <Text style={styles.sub}>Details: {l.specification}</Text> : null}
            {l.status === 'rejected' && l.rejectReason ? <Text style={styles.sub}>{l.rejectReason}</Text> : null}
            {readOnly || l.status === 'rejected' ? null : (
              <>
                <View style={[styles.row, phone && styles.between]}>
                  {rejecting || changing.includes(l.id) ? null : (
                    <Pressable onPress={() => setChanging((x) => [...x, l.id])} accessibilityRole="button" style={styles.link} testID={`approve-change-${l.serialNo}`}><Text style={styles.linkText}>Change Quantity</Text></Pressable>
                  )}
                  {phone ? <Choice l={l} d={d} onChange={onChange} /> : null}
                </View>
                {rejecting ? <TextField label="Reason" value={d.rejectReason ?? ''} onChangeText={(v) => onChange(l.id, { ...d, rejectReason: v })} maxLength={300} placeholder="50 are enough for floor 2" testID={`reject-reason-${l.serialNo}`} />
                  : changing.includes(l.id) ? <TextField label={`Quantity To Approve (${l.unit})`} value={d.qty} onChangeText={(v) => onChange(l.id, { ...d, qty: v })} keyboardType="decimal-pad" testID={`approve-qty-${l.serialNo}`} /> : null}
              </>
            )}
          </View>
        );
      })}
      {shown.length < lines.length ? <Button title={`See All ${lines.length} Lines`} variant="ghost" onPress={() => setAll(true)} style={styles.start} testID="approve-see-all" /> : null}
    </View>
  );
}

// Reject | Approve of one line. Pressing the chosen one again takes it back.
function Choice({ l, d, onChange }: { l: ApprovalLine; d: LineDraft; onChange: Props['onChange'] }) {
  const rejecting = d.rejectReason !== null;
  const part = (on: boolean, yes: boolean, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} accessibilityLabel={`${yes ? 'Approve' : 'Reject'} ${l.description}`} style={[styles.choice, on && (yes ? styles.yes : styles.no)]} testID={`${yes ? 'ok' : 'reject'}-line-${l.serialNo}`}>
      {yes ? <Icon name="check" size={15} color={on ? colors.success : colors.text} /> : <Text style={[styles.x, on && styles.noText]}>×</Text>}
      <Text style={[styles.choiceText, on && (yes ? styles.yesText : styles.noText)]}>{yes ? (on ? 'Approved' : 'Approve') : on ? 'Rejected' : 'Reject'}</Text>
    </Pressable>
  );
  return (
    <View style={styles.choices}>
      {part(rejecting, false, () => onChange(l.id, { ...d, ok: false, rejectReason: rejecting ? null : '' }))}
      {part(Boolean(d.ok), true, () => onChange(l.id, { ...d, ok: !d.ok, rejectReason: null }))}
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { gap: 10 },
  card: { gap: 6, padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  line: { gap: 6, paddingVertical: 12 },
  rule: { borderTopWidth: 1, borderColor: glass.line },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  between: { justifyContent: 'space-between' },
  flex: { flexGrow: 1, flexBasis: 150, minWidth: 0 },
  start: { alignSelf: 'flex-start' },
  name: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  sub: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  choices: { flexDirection: 'row', gap: 8, marginLeft: 'auto' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 13, borderWidth: 1, borderColor: '#B9C6D8', borderRadius: radius.md, backgroundColor: colors.surface },
  choiceText: { fontSize: 14, fontWeight: '600', color: colors.text },
  x: { fontSize: 18, lineHeight: 20, color: colors.text },
  yes: { backgroundColor: '#E3F1E8', borderColor: colors.success }, yesText: { color: colors.success },
  no: { backgroundColor: '#FBE5E1', borderColor: colors.danger }, noText: { color: colors.danger },
});
