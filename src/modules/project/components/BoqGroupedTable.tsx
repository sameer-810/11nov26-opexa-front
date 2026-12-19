import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import type { BoqSummary, BoqViewLine } from '../types';

type Props = { lines: BoqViewLine[]; summary?: BoqSummary; onPressItem?: (line: BoqViewLine) => void };
type Col = { key: keyof BoqViewLine; label: string; width: number; kind: 'text' | 'qty' | 'money' };
type Group = { key: 'tender' | 'variation' | 'execution'; label: string; tone: string; cols: Col[] };

// The client's BOQ sheet: Tendering (the BOQ as awarded) | Variation (approved plus / minus) | Execution (approved measurement).
const GROUPS: Group[] = [
  { key: 'tender', label: 'TENDERING', tone: '#CCE9F2', cols: [
    { key: 'serialNo', label: 'Sr. No.', width: 64, kind: 'text' }, { key: 'description', label: 'Description', width: 280, kind: 'text' },
    { key: 'unit', label: 'Unit', width: 64, kind: 'text' }, { key: 'quantity', label: 'Quantity', width: 90, kind: 'qty' },
    { key: 'rate', label: 'Unit Price', width: 110, kind: 'money' }, { key: 'itemCode', label: 'BOQ No.', width: 90, kind: 'text' },
    { key: 'amount', label: 'Total Amount', width: 130, kind: 'money' },
  ] },
  { key: 'variation', label: 'VARIATION', tone: '#FEF3C7', cols: [
    { key: 'variationQty', label: 'Variation Qty', width: 100, kind: 'qty' },
    { key: 'variationAmount', label: 'Variation Total', width: 130, kind: 'money' },
    { key: 'variationRemark', label: 'Variation Remark', width: 220, kind: 'text' },
  ] },
  { key: 'execution', label: 'EXECUTION', tone: '#DCFCE7', cols: [
    { key: 'executionQty', label: 'Execution Qty', width: 100, kind: 'qty' },
    { key: 'executionAmount', label: 'Execution Total', width: 130, kind: 'money' },
    { key: 'executionRemark', label: 'Execution Remark', width: 220, kind: 'text' },
  ] },
];

const signed = (n: number) => `${n > 0 ? '+' : ''}${formatNumber(n)}`;
function cell(l: BoqViewLine, c: Col): string {
  const v = l[c.key];
  if (v === null || v === undefined || v === '') return '—';
  if (c.key === 'variationQty') return Number(v) === 0 ? '—' : signed(Number(v));
  if (c.kind === 'qty') return formatNumber(Number(v));
  if (c.kind === 'money') return formatMoney(Number(v));
  return String(v);
}

// One screen, three groups (decision D1: execution = approved measurement). Wide screens get the sheet (scrolls sideways),
// phones one card per line. Money columns are left out for people who may not see rates (the server removes them).
export function BoqGroupedTable({ lines, summary, onPressItem }: Props) {
  const { width } = useWindowDimensions();
  const money = lines.some((l) => l.rate !== undefined);
  const groups = GROUPS.map((g) => ({ ...g, cols: g.cols.filter((c) => money || c.kind !== 'money') }));

  const body = width < 700 ? (
    <View style={styles.cards} testID="boq-grouped-cards">
      {lines.map((l) => (
        <Pressable key={l.id} onPress={onPressItem ? () => onPressItem(l) : undefined} disabled={!onPressItem} style={({ pressed }) => [styles.card, pressed && styles.pressed]} testID={`boqg-row-${l.serialNo}`}>
          <Text style={styles.cardTitle}>{l.serialNo}. {l.description}</Text>
          {groups.map((g) => (
            <View key={g.key} style={[styles.cardGroup, { backgroundColor: g.tone }]}>
              <Text style={styles.groupLabel}>{g.label}</Text>
              {g.cols.filter((c) => !['serialNo', 'description'].includes(c.key)).map((c) => (
                <View key={c.key} style={styles.pair}>
                  <Text style={styles.pairLabel}>{c.label}</Text>
                  <Text style={styles.pairValue}>{cell(l, c)}{c.kind === 'qty' && cell(l, c) !== '—' ? ` ${l.unit}` : ''}</Text>
                </View>
              ))}
            </View>
          ))}
        </Pressable>
      ))}
    </View>
  ) : (
    <ScrollView horizontal testID="boq-grouped-table">
      <View style={styles.table}>
        <View style={styles.row}>
          {groups.map((g) => (
            <Text key={g.key} style={[styles.groupHead, { width: g.cols.reduce((s, c) => s + c.width, 0), backgroundColor: g.tone }]} testID={`boqg-group-${g.key}`}>{g.label}</Text>
          ))}
        </View>
        <View style={[styles.row, styles.head]}>
          {groups.flatMap((g) => g.cols.map((c) => (
            <Text key={c.key} style={[styles.th, { width: c.width }, c.kind !== 'text' && styles.right]} testID={`boqg-col-${c.key}`}>{c.label}</Text>
          )))}
        </View>
        {lines.map((l) => (
          <Pressable key={l.id} onPress={onPressItem ? () => onPressItem(l) : undefined} disabled={!onPressItem} style={({ pressed }) => [styles.row, pressed && styles.pressed]} testID={`boqg-row-${l.serialNo}`}>
            {groups.flatMap((g) => g.cols.map((c) => (
              <Text key={c.key} style={[styles.td, { width: c.width }, c.kind !== 'text' && styles.right, c.key === 'variationQty' && Number(l.variationQty) < 0 && styles.minus]} numberOfLines={2}>{cell(l, c)}</Text>
            )))}
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );

  return (
    <View style={styles.gap}>
      {body}
      {summary ? <BoqSummaryTable summary={summary} money={money} /> : null}
    </View>
  );
}

// Totals at the bottom: tender, approved variation, revised (tender + variation), execution, and what remains to execute.
function BoqSummaryTable({ summary, money }: { summary: BoqSummary; money: boolean }) {
  const rows: Array<[string, { qty: number; amount?: number }, string]> = [
    ['Tendering Total', summary.tender, 'tender'], ['Variation Total', summary.variation, 'variation'], ['Revised BOQ Total', summary.revised, 'revised'],
    ['Execution Total', summary.execution, 'execution'], ['Remaining', summary.remaining, 'remaining'],
  ];
  return (
    <View style={styles.summary} testID="boq-summary">
      <View style={[styles.row, styles.head]}>
        <Text style={[styles.th, styles.sumLabel]}>Summary</Text>
        <Text style={[styles.th, styles.sumNum, styles.right]}>Quantity</Text>
        {money ? <Text style={[styles.th, styles.sumNum, styles.right]}>Amount</Text> : null}
      </View>
      {rows.map(([label, v, key]) => (
        <View key={key} style={[styles.row, key === 'revised' && styles.strong]} testID={`boq-sum-${key}`}>
          <Text style={[styles.td, styles.sumLabel]}>{label}</Text>
          <Text style={[styles.td, styles.sumNum, styles.right]}>{key === 'variation' ? signed(v.qty) : formatNumber(v.qty)}</Text>
          {money ? <Text style={[styles.td, styles.sumNum, styles.right]}>{v.amount === undefined ? '—' : formatMoney(v.amount)}</Text> : null}
        </View>
      ))}
      <Text style={styles.note}>Quantities add up all lines (mixed units). Execution is the approved measurement; billing never changes it.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  table: { borderWidth: 1, borderRightWidth: 0, borderColor: colors.border, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surface },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, minHeight: 38, alignItems: 'center' },
  head: { backgroundColor: colors.surfaceAlt },
  groupHead: { fontSize: 13, fontWeight: '800', color: colors.text, textAlign: 'center', paddingVertical: 6, letterSpacing: 1, borderRightWidth: 1, borderColor: colors.border },
  pressed: { backgroundColor: '#E6F4F8' },
  th: { fontSize: 13, fontWeight: '700', color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 8, borderRightWidth: 1, borderColor: colors.border, alignSelf: 'stretch' },
  td: { fontSize: 14, color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 8, borderRightWidth: 1, borderColor: colors.border, alignSelf: 'stretch' },
  right: { textAlign: 'right' },
  minus: { color: colors.danger, fontWeight: '700' },
  cards: { gap: spacing.sm },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  cardGroup: { borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  groupLabel: { fontSize: 12, fontWeight: '800', color: colors.text, letterSpacing: 1 },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  pairLabel: { fontSize: 13, color: colors.textMuted, flexShrink: 1 },
  pairValue: { fontSize: 14, color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  summary: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', maxWidth: 560 },
  sumLabel: { flex: 2 },
  sumNum: { flex: 1 },
  strong: { backgroundColor: colors.surfaceAlt },
  note: { fontSize: 12, color: colors.textMuted, padding: spacing.sm },
});
