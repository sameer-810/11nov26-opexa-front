import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, palette, radius } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Icon } from '../../../shared/ui/Icon';
import { StatusChip } from '../../../shared/ui/StatusChip';
import type { ApprovalLine } from '../../approval/api/approvalApi';
import type { Decision } from '../../approval/useDecision';
import type { StockPlanLine } from '../../stockPlan/stockPlanApi';
import { nonBoqLast } from './mrLines';

// Extra material for a BOQ item (package) stays with the BOQ lines; only material outside the BOQ is Non-BOQ.
const nonBoq = (l: ApprovalLine) => (l.kind ? l.kind === 'non_boq' : l.inBoq === false);

// Approve or reject each line of a request. The figures say what the main store can send and what must be bought.
export function RequestAnswer({ x, stock }: { x: Decision; stock: StockPlanLine[] }) {
  const [changing, setChanging] = useState<string[]>([]);
  const lines = x.detail?.details?.lines ?? [];
  const of = (l: ApprovalLine) => x.drafts[l.id] ?? { qty: String(l.qtyApproved), rejectReason: null };
  const plan = (l: ApprovalLine) => stock.find((p) => p.requisitionLineId === l.id && p.stockLink);
  const qty = (v?: number) => (v === undefined ? '—' : v ? formatNumber(v) : 'None');
  const cols: Column<ApprovalLine>[] = [
    { key: 'item', label: 'Item', width: 250, render: (l) => (
      <View style={s.item}>
        <Text style={s.text}>{l.description}</Text>
        {l.specification || l.reason ? <Text style={s.small}>{[l.specification, l.reason && `Why extra: ${l.reason}`].filter(Boolean).join('. ')}</Text> : null}
        {nonBoq(l) || l.kind === 'package' ? <Text style={s.small}>Approving it does not change the BOQ quantity or rate.</Text> : null}
        {nonBoq(l) || l.kind === 'package' || l.overBy || l.newMaterial ? (
          <View style={s.row}>
            {nonBoq(l) || l.kind === 'package' ? <StatusChip label={l.kind === 'package' ? 'Extra For A BOQ Item' : 'Non-BOQ'} tone="warning" testID={`approve-extra-${l.serialNo}`} /> : null}
            {l.overBy ? <StatusChip label={`${formatNumber(l.overBy)} ${l.unit} More Than BOQ`} tone="warning" /> : null}
            {l.newMaterial ? <StatusChip label="New Material, Check It" tone="warning" testID={`approve-new-${l.serialNo}`} /> : null}
          </View>
        ) : null}
      </View>
    ) },
    { key: 'boq', label: 'BOQ', width: 150, render: (l) => (
      <Text style={s.small} testID={`approve-figures-${l.serialNo}`}>
        {nonBoq(l) || l.kind === 'package' ? '—' : [l.balance !== undefined ? `${formatNumber(l.balance)} left in BOQ` : '', l.boqQty !== undefined && l.previouslyRequested ? `${formatNumber(l.previouslyRequested)} of ${formatNumber(l.boqQty)} in the BOQ asked before` : ''].filter(Boolean).join(', ') || '—'}
      </Text>
    ) },
    { key: 'asked', label: 'Asked', width: 90, align: 'right', render: (l) => `${formatNumber(l.qtyRequested)} ${l.unit}` },
    { key: 'store', label: 'From Store', width: 90, align: 'right', render: (l) => qty(plan(l)?.toIssue) },
    { key: 'buy', label: 'To Buy', width: 80, align: 'right', render: (l) => qty(plan(l)?.toPurchase) },
    { key: 'reason', label: 'Reason If Rejected', width: 200, render: (l) => {
      const d = of(l);
      if (l.status === 'rejected') return l.rejectReason ?? '';
      if (d.rejectReason !== null) return <TextInput value={d.rejectReason} onChangeText={(v) => x.setDraft(l.id, { ...d, rejectReason: v })} maxLength={300} placeholder="Write the reason" placeholderTextColor={colors.textMuted} accessibilityLabel={`Reason for rejecting ${l.description}`} autoFocus style={[s.input, s.now]} testID={`reject-reason-${l.serialNo}`} />;
      if (changing.includes(l.id)) return <TextInput value={d.qty} onChangeText={(v) => x.setDraft(l.id, { ...d, qty: v })} inputMode="decimal" accessibilityLabel={`Quantity to approve for ${l.description}, ${l.unit}`} autoFocus style={[s.input, s.now]} testID={`approve-qty-${l.serialNo}`} />;
      return <Pressable onPress={() => setChanging((c) => [...c, l.id])} accessibilityRole="button" accessibilityLabel={`Change quantity of ${l.description}`} testID={`approve-change-${l.serialNo}`}><Text style={s.link}>Change Quantity</Text></Pressable>;
    } },
    { key: 'answer', label: 'Answer', width: 210, align: 'right', render: (l) => {
      if (l.status === 'rejected') return <StatusChip label="Rejected" tone="danger" />;
      const d = of(l);
      const no = d.rejectReason !== null;
      return (
        <View style={s.pair}>
          <Pressable onPress={() => x.setDraft(l.id, { ...d, ok: false, rejectReason: no ? null : '' })} accessibilityRole="button" aria-pressed={no} accessibilityLabel={`Reject ${l.description}`} style={[s.choice, no && s.no]} testID={`reject-line-${l.serialNo}`}>
            <Text style={[s.cross, no && s.noText]}>×</Text><Text style={[s.b, no && s.noText]}>{no ? 'Rejected' : 'Reject'}</Text>
          </Pressable>
          <Pressable onPress={() => x.setDraft(l.id, { ...d, ok: !d.ok, rejectReason: null })} accessibilityRole="button" aria-pressed={Boolean(d.ok)} accessibilityLabel={`Approve ${l.description}`} style={[s.choice, d.ok && s.yes]} testID={`ok-line-${l.serialNo}`}>
            <Icon name="check" size={14} color={d.ok ? colors.success : colors.text} /><Text style={[s.b, d.ok && s.yesText]}>{d.ok ? 'Approved' : 'Approve'}</Text>
          </Pressable>
        </View>
      );
    } },
  ];
  return <DataTable serial compactBelow={0} columns={cols} rows={nonBoqLast(lines, nonBoq)} keyOf={(l) => l.id} rowTestID={(l) => `approve-line-${l.serialNo}`} />;
}

const s = StyleSheet.create({
  item: { gap: 4, flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  text: { fontSize: 15, lineHeight: 20, color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  link: { fontSize: 14, fontWeight: '600', color: colors.primary, paddingVertical: 12 },
  input: { width: '100%', minHeight: 44, paddingHorizontal: 10, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, fontSize: 15, color: colors.text, backgroundColor: colors.surface },
  now: { borderWidth: 2, borderColor: palette.orange },
  pair: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 11, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  cross: { fontSize: 17, lineHeight: 19, color: colors.text },
  b: { fontSize: 14, fontWeight: '600', color: colors.text },
  yes: { backgroundColor: '#E3F1E8', borderColor: colors.success }, yesText: { color: colors.success },
  no: { backgroundColor: '#FBE5E1', borderColor: colors.danger }, noText: { color: colors.danger },
});
