import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatNumber, parseNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Icon } from '../../../shared/ui/Icon';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { colors, palette, radius } from '../../../shared/designSystem';
import type { ApprovalLine, LineDecision } from '../api/approvalApi';

// Per line: the quantity to approve (less than asked = reduced), or a reason to reject it. `ok` = approved by hand.
export type LineDraft = { qty: string; rejectReason: string | null; ok?: boolean };

export const draftsFor = (lines: ApprovalLine[]): Record<string, LineDraft> => Object.fromEntries(lines.map((l) => [l.id, { qty: String(l.qtyApproved), rejectReason: null }]));

// Only what changed is sent. Returns an error message instead when a rejected line has no reason.
export function decisionsFor(lines: ApprovalLine[], drafts: Record<string, LineDraft>): LineDecision[] | string {
  const out: LineDecision[] = [];
  for (const l of lines) {
    const d = drafts[l.id];
    if (!d || l.status === 'rejected' || l.approvedEarlier) continue;
    if (d.rejectReason !== null) {
      if (d.rejectReason.trim().length < 3) return `Write the reason for rejecting ${l.description}`;
      out.push({ lineId: l.id, reject: true, rejectReason: d.rejectReason.trim() });
      continue;
    }
    const q = parseNumber(d.qty);
    if (q === l.qtyApproved) continue;
    if (q === null || q < 0) return `Write a correct quantity for ${l.description}`;
    if (q === 0) return `To approve none of ${l.description}, reject it with a reason`;
    out.push({ lineId: l.id, qtyApproved: q });
  }
  return out;
}

type Props = {
  lines: ApprovalLine[]; drafts: Record<string, LineDraft>; onChange: (id: string, d: LineDraft) => void;
  plan?: Record<string, string>; // line id → "60 from store, 140 to buy"
  readOnly?: boolean;
  boq?: boolean; // the lines of a BOQ: approved or rejected, never reduced
};

const isNonBoq = (l: ApprovalLine) => (l.kind ? l.kind === 'non_boq' : l.inBoq === false);
const isExtra = (l: ApprovalLine) => (l.kind ? l.kind !== 'boq' : l.inBoq === false);

// The lines of a request or a BOQ as one sheet, the same on phone and desktop. Non-BOQ material last.
export function RequisitionLineDecisions({ lines, drafts, onChange, plan = {}, readOnly, boq }: Props) {
  const [changing, setChanging] = useState<string[]>([]);
  const rows = [...lines].sort((a, b) => Number(isNonBoq(a)) - Number(isNonBoq(b)));
  const of = (l: ApprovalLine) => drafts[l.id] ?? { qty: String(l.qtyApproved), rejectReason: null };
  const open = (l: ApprovalLine) => !readOnly && l.status !== 'rejected' && !l.approvedEarlier;
  const anyRejected = lines.some((l) => l.status === 'rejected');
  const cols: Column<ApprovalLine>[] = [
    { key: 'item', label: 'Item', width: 230, render: (l) => (
      <View style={styles.item}>
        <Text style={styles.name}>{l.description}</Text>
        {isExtra(l) || l.newMaterial || l.overBy ? (
          <View style={styles.row}>
            {isExtra(l) ? <StatusChip label={l.kind === 'package' ? 'Extra For A BOQ Item' : 'Non-BOQ'} tone="warning" testID={`approve-extra-${l.serialNo}`} /> : null}
            {l.overBy ? <StatusChip label={`${formatNumber(l.overBy)} ${l.unit} More Than BOQ`} tone="warning" /> : null}
            {l.newMaterial ? <StatusChip label="New Material, Check It" tone="warning" testID={`approve-new-${l.serialNo}`} /> : null}
          </View>
        ) : null}
        {isExtra(l) ? <Text style={styles.sub}>Approving it does not change the BOQ quantity or rate.</Text> : null}
        {l.reason ? <Text style={styles.sub}>Why extra: {l.reason}</Text> : null}
        {l.specification ? <Text style={styles.sub}>Details: {l.specification}</Text> : null}
      </View>
    ) },
    { key: 'asked', label: boq ? 'BOQ Qty' : 'Asked', width: 90, align: 'right', render: (l) => `${formatNumber(l.qtyRequested)} ${l.unit}` },
    { key: 'qty', label: readOnly ? 'Approved Qty' : 'To Approve', width: 150, hidden: boq, render: (l) => {
      const d = of(l);
      if (l.status === 'rejected') return '';
      if (readOnly || l.approvedEarlier) return `${formatNumber(l.qtyApproved)} ${l.unit}`;
      if (changing.includes(l.id) && d.rejectReason === null) return <TextInput value={d.qty} onChangeText={(v) => onChange(l.id, { ...d, qty: v })} inputMode="decimal" accessibilityLabel={`Quantity to approve for ${l.description}, ${l.unit}`} autoFocus style={styles.input} testID={`approve-qty-${l.serialNo}`} />;
      if (d.rejectReason !== null) return '';
      return <Pressable onPress={() => setChanging((x) => [...x, l.id])} accessibilityRole="button" accessibilityLabel={`Change quantity of ${l.description}`} style={styles.link} testID={`approve-change-${l.serialNo}`}><Text style={styles.linkText}>Change Quantity</Text></Pressable>;
    } },
    { key: 'approve', label: 'Approved', width: 150, render: (l) => {
      if (l.approvedEarlier) return <Text style={styles.sub} testID={`approved-already-${l.serialNo}`}>Approved already</Text>;
      if (l.status === 'rejected') return '';
      if (readOnly) return l.status ? <StatusChip label="Approved" tone="success" /> : '';
      return <Choice l={l} d={of(l)} yes onChange={onChange} />;
    } },
    { key: 'reject', label: 'Rejected', width: 130, hidden: readOnly && !anyRejected, render: (l) => (
      l.status === 'rejected' ? <StatusChip label="Rejected" tone="danger" /> : open(l) ? <Choice l={l} d={of(l)} onChange={onChange} /> : ''
    ) },
    { key: 'reason', label: 'Reason If Rejected', width: 220, hidden: readOnly && !anyRejected, render: (l) => {
      const d = of(l);
      if (l.status === 'rejected') return l.rejectReason ?? '';
      return open(l) && d.rejectReason !== null ? <TextInput value={d.rejectReason} onChangeText={(v) => onChange(l.id, { ...d, rejectReason: v })} maxLength={300} placeholder="50 are enough for floor 2" placeholderTextColor={colors.textMuted} accessibilityLabel={`Reason for rejecting ${l.description}`} autoFocus style={styles.input} testID={`reject-reason-${l.serialNo}`} /> : '';
    } },
    { key: 'plan', label: 'Store And Buy', width: 150, hidden: !lines.some((l) => plan[l.id]), render: (l) => plan[l.id] ?? '' },
    { key: 'boq', label: 'BOQ', width: 170, hidden: !lines.some((l) => !isExtra(l) && (l.balance !== undefined || (l.boqQty !== undefined && l.previouslyRequested))), render: (l) => (isExtra(l) ? '' : (
      <View testID={`approve-figures-${l.serialNo}`}>
        {l.balance !== undefined ? <Text style={styles.sub}>{formatNumber(l.balance)} left in BOQ</Text> : null}
        {l.boqQty !== undefined && l.previouslyRequested ? <Text style={styles.sub}>{formatNumber(l.previouslyRequested)} of {formatNumber(l.boqQty)} in the BOQ asked before</Text> : null}
      </View>
    )) },
  ];
  return <DataTable columns={cols} rows={rows} keyOf={(l) => l.id} serial compactBelow={0} rowStyle={(l) => (l.approvedEarlier ? styles.done : undefined)} rowTestID={(l) => `approve-line-${l.serialNo}`} />;
}

// The Approve or the Reject button of one line. Pressing the chosen one again takes it back.
function Choice({ l, d, yes = false, onChange }: { l: ApprovalLine; d: LineDraft; yes?: boolean; onChange: Props['onChange'] }) {
  const on = yes ? Boolean(d.ok) : d.rejectReason !== null;
  const onPress = () => onChange(l.id, yes ? { ...d, ok: !on, rejectReason: null } : { ...d, ok: false, rejectReason: on ? null : '' });
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} accessibilityLabel={`${yes ? 'Approve' : 'Reject'} ${l.description}`} style={[styles.choice, on && (yes ? styles.yes : styles.no)]} testID={`${yes ? 'ok' : 'reject'}-line-${l.serialNo}`}>
      {yes ? <Icon name="check" size={15} color={on ? colors.success : colors.text} /> : <Text style={[styles.x, on && styles.noText]}>×</Text>}
      <Text style={[styles.choiceText, on && (yes ? styles.yesText : styles.noText)]}>{yes ? (on ? 'Approved' : 'Approve') : on ? 'Rejected' : 'Reject'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: { gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  name: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  sub: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  input: { width: '100%', minHeight: 44, paddingHorizontal: 10, borderWidth: 2, borderColor: palette.orange, borderRadius: radius.md, fontSize: 15, color: colors.text, backgroundColor: colors.surface },
  done: { backgroundColor: '#ECEEF2', opacity: 0.65 },
  choice: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 11, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  choiceText: { fontSize: 14, fontWeight: '600', color: colors.text },
  x: { fontSize: 18, lineHeight: 20, color: colors.text },
  yes: { backgroundColor: '#E3F1E8', borderColor: colors.success }, yesText: { color: colors.success },
  no: { backgroundColor: '#FBE5E1', borderColor: colors.danger }, noText: { color: colors.danger },
});
