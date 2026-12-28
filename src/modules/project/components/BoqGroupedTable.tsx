import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, radius, spacing, touch } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import type { BoqSummary, BoqViewLine } from '../types';
import { BoqSheet, sheetText, type SheetCol, type SheetEdit, type SheetGroup } from './BoqSheet';

// Below this width the sheet becomes one card per line (and the BOQ panel edits in its own form instead).
export const BOQ_WIDE_MIN = 700;

type Props = { lines: BoqViewLine[]; summary?: BoqSummary; onPressItem?: (line: BoqViewLine) => void; edit?: SheetEdit; onStatus?: (s: { saving: number; failed: number }) => void };

// The client's BOQ sheet: Tendering (the BOQ as awarded) | Variation (approved plus / minus) | Execution (approved measurement).
const GROUPS: SheetGroup[] = [
  { key: 'tender', label: 'TENDERING', tone: '#D6EEF5', cols: [
    { key: 'serialNo', label: 'Sr. No.', width: 70, kind: 'text' }, { key: 'description', label: 'Description', width: 300, kind: 'text' },
    { key: 'unit', label: 'Unit', width: 70, kind: 'text' }, { key: 'quantity', label: 'Quantity', width: 96, kind: 'qty' },
    { key: 'rate', label: 'Unit Price', width: 116, kind: 'money' }, { key: 'itemCode', label: 'BOQ No.', width: 96, kind: 'text' },
    { key: 'amount', label: 'Total Amount', width: 136, kind: 'money' },
  ] },
  { key: 'variation', label: 'VARIATION', tone: '#FDF0C4', cols: [
    { key: 'variationQty', label: 'Variation Qty', width: 110, kind: 'qty' },
    { key: 'variationAmount', label: 'Variation Total', width: 136, kind: 'money' },
    { key: 'variationRemark', label: 'Variation Remark', width: 220, kind: 'text' },
  ] },
  { key: 'execution', label: 'EXECUTION', tone: '#DDF5E4', cols: [
    { key: 'executionQty', label: 'Execution Qty', width: 110, kind: 'qty' },
    { key: 'executionAmount', label: 'Execution Total', width: 136, kind: 'money' },
    { key: 'executionRemark', label: 'Execution Remark', width: 220, kind: 'text' },
  ] },
  { key: 'notes', label: 'NOTES', tone: '#ECEEF2', cols: [{ key: 'remarks', label: 'Remarks', width: 240, kind: 'text' }] },
];

const signed = (n: number) => `${n > 0 ? '+' : ''}${formatNumber(n)}`;
const cell = (l: BoqViewLine, c: SheetCol) => sheetText(l, c);

// One screen, three groups (decision D1: execution = approved measurement). Wide screens get the spreadsheet (its own
// scrolling, cells edited in place), phones one card per line. Money columns are left out for people who may not see
// rates (the server removes them).
export function BoqGroupedTable({ lines, summary, onPressItem, edit, onStatus }: Props) {
  const { width } = useWindowDimensions();
  const money = lines.some((l) => l.rate !== undefined);
  const groups = GROUPS.map((g) => ({ ...g, cols: g.cols.filter((c) => money || c.kind !== 'money') }));

  // Phone: all three parts of a line, or one part at a time so a long BOQ is quick to read down.
  const [part, setPart] = useState('all');
  const body = width < BOQ_WIDE_MIN ? (
    <View style={styles.cards} testID="boq-grouped-cards">
      <View style={styles.parts} accessibilityRole="tablist" testID="boqg-parts">
        {[['all', 'All'], ['tender', 'Tendering'], ['variation', 'Variation'], ['execution', 'Execution']].map(([key, label]) => (
          <Pressable key={key} onPress={() => setPart(key)} accessibilityRole="tab" accessibilityState={{ selected: part === key }} style={[styles.part, part === key && styles.partOn]} testID={`boqg-part-${key}`}>
            <Text style={[styles.partText, part === key && styles.partTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {lines.map((l) => (
        <Pressable key={l.id} onPress={onPressItem ? () => onPressItem(l) : undefined} disabled={!onPressItem} style={({ pressed }) => [styles.card, pressed && styles.pressed]} testID={`boqg-row-${l.serialNo}`}>
          <Text style={styles.cardTitle}>{l.serialNo}. {l.description}</Text>
          {l.specification ? <Text style={styles.spec}>{l.specification}</Text> : null}
          {groups.filter((g) => g.key !== 'notes' && (part === 'all' || part === g.key)).map((g) => (
            <View key={g.key} style={[styles.cardGroup, { backgroundColor: g.tone }]}>
              <Text style={styles.groupLabel}>{g.label}</Text>
              {g.cols.filter((c) => !['serialNo', 'description'].includes(c.key) && (c.key === 'quantity' || cell(l, c) !== '—')).map((c) => (
                <View key={c.key} style={styles.pair}>
                  <Text style={styles.pairLabel}>{c.label}</Text>
                  <Text style={styles.pairValue}>{cell(l, c)}{c.kind === 'qty' && cell(l, c) !== '—' ? ` ${l.unit}` : ''}</Text>
                </View>
              ))}
            </View>
          ))}
          {l.remarks ? <Text style={styles.pairLabel}>Remarks: {l.remarks}</Text> : null}
        </Pressable>
      ))}
    </View>
  ) : <BoqSheet lines={lines} groups={groups} edit={edit} onStatus={onStatus} />;

  return (
    <View style={styles.gap}>
      {body}
      {summary ? <BoqSummaryCard summary={summary} lines={lines} money={money} /> : null}
    </View>
  );
}

const SUM: Array<[string, keyof BoqSummary]> = [['Tendering Total', 'tender'], ['Variation Total', 'variation'], ['Revised BOQ Total', 'revised'], ['Execution Total', 'execution'], ['Remaining', 'remaining']];

// Totals under the sheet. Amounts are the server's totals. Quantities are shown per unit, because adding Nos to
// metres gives a number that means nothing; each unit's figures add up that unit's lines only.
function BoqSummaryCard({ summary, lines, money }: { summary: BoqSummary; lines: BoqViewLine[]; money: boolean }) {
  const units = new Map<string, Record<keyof BoqSummary, number>>();
  lines.forEach((l) => {
    const u = units.get(l.unit) ?? { tender: 0, variation: 0, revised: 0, execution: 0, remaining: 0 };
    u.tender += l.quantity; u.variation += l.variationQty ?? 0; u.revised += l.revisedQty ?? l.quantity; u.execution += l.executionQty ?? 0; u.remaining += Math.max(0, l.balanceQty ?? 0);
    units.set(l.unit, u);
  });
  const rows = [...units.entries()];
  const shown = rows.slice(0, 8);
  const qty = (key: keyof BoqSummary, n: number) => (key === 'variation' ? signed(n) : formatNumber(n));
  return (
    <View style={styles.summary} testID="boq-summary">
      <Text style={styles.sumTitle}>BOQ summary</Text>
      {money || rows.length === 1 ? <View style={styles.tiles}>
        {SUM.map(([label, key]) => (
          <View key={key} style={[styles.tile, key === 'revised' && styles.tileStrong]} testID={`boq-sum-${key}`}>
            <Text style={styles.tileLabel}>{label}</Text>
            {money ? <Text style={styles.tileValue}>{summary[key].amount === undefined ? '—' : formatMoney(summary[key].amount ?? 0)}</Text> : null}
            {rows.length === 1 ? <Text style={money ? styles.tileSub : styles.tileValue}>{qty(key, summary[key].qty)} {rows[0][0]}</Text> : null}
          </View>
        ))}
      </View> : null}
      {rows.length > 1 ? (
        <View style={styles.units} testID="boq-sum-units">
          <View style={[styles.unitRow, styles.unitHead]}>
            <Text style={[styles.unitCell, styles.unitName, styles.unitTh]}>Quantity by unit</Text>
            {SUM.map(([label]) => <Text key={label} style={[styles.unitCell, styles.unitTh, styles.right]}>{label.replace(' Total', '').replace(' BOQ', '')}</Text>)}
          </View>
          {shown.map(([unit, u]) => (
            <View key={unit} style={styles.unitRow}>
              <Text style={[styles.unitCell, styles.unitName]}>{unit}</Text>
              {SUM.map(([, key]) => <Text key={key} style={[styles.unitCell, styles.right]}>{qty(key, u[key])}</Text>)}
            </View>
          ))}
          {rows.length > shown.length ? <Text style={styles.note}>and {rows.length - shown.length} more unit(s); export to Excel for all of them.</Text> : null}
        </View>
      ) : null}
      <Text style={styles.note}>Revised = tendering + approved variation. Execution is the material given out of the project store; billing never changes it. Remaining is what is left to execute.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  pressed: { backgroundColor: '#EDF4FE' },
  right: { textAlign: 'right' },
  cards: { gap: spacing.sm },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: 6, backgroundColor: colors.surface },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  spec: { fontSize: 13, color: colors.textMuted },
  parts: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
  part: { flex: 1, minHeight: touch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  partOn: { backgroundColor: colors.primary },
  partText: { fontSize: 13, fontWeight: '600', color: colors.text },
  partTextOn: { color: '#FFFFFF' },
  cardGroup: { borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  groupLabel: { fontSize: 12, fontWeight: '800', color: colors.text, letterSpacing: 1 },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  pairLabel: { fontSize: 13, color: colors.textMuted, flexShrink: 1 },
  pairValue: { fontSize: 14, color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  summary: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  sumTitle: { fontSize: 13, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.6 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexGrow: 1, flexBasis: 170, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: radius.sm, paddingVertical: 10, paddingHorizontal: 12, gap: 2, backgroundColor: '#FAFBFC' },
  tileStrong: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  tileLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  tileValue: { fontSize: 17, fontWeight: '800', color: colors.text },
  tileSub: { fontSize: 12, color: colors.textMuted },
  units: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: radius.sm, overflow: 'hidden' },
  unitRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#EEF0F3' },
  unitHead: { backgroundColor: colors.surfaceAlt },
  unitCell: { flex: 1, fontSize: 13, color: colors.text, paddingVertical: 6, paddingHorizontal: 10 },
  unitName: { flex: 1.4, fontWeight: '600' },
  unitTh: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  note: { fontSize: 12, color: colors.textMuted },
});
