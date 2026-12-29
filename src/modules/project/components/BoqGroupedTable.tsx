import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import { Tabs } from '../../../shared/ui/page';
import { Strip } from './BoqFrame';
import type { BoqSummary, BoqViewLine } from '../types';
import { BoqSheet, sheetText, type SheetCol, type SheetEdit, type SheetGroup } from './BoqSheet';

// Below this width the sheet becomes one card per line (and the BOQ panel edits in its own form instead).
export const BOQ_WIDE_MIN = 700;

// under: what stands between the sheet and its totals. cardExtra: what a phone card shows at its end. sheet: the sheet
// itself, also on a phone. units={false}: the page shows the quantities per unit somewhere else.
type Props = {
  lines: BoqViewLine[]; summary?: BoqSummary; onPressItem?: (line: BoqViewLine) => void; edit?: SheetEdit; onStatus?: (s: { saving: number; failed: number }) => void;
  onCell?: (line: BoqViewLine, key: SheetCol['key']) => void; onExecution?: (line: BoqViewLine) => void; note?: string; under?: ReactNode; cardExtra?: (line: BoqViewLine) => ReactNode; sheet?: boolean; maxHeight?: string; units?: boolean; split?: boolean;
};

// The client's BOQ sheet: Tendering (the BOQ as awarded) | Variation (approved plus / minus) | Execution (approved measurement).
const PRICE: SheetCol[] = [{ key: 'rate', label: 'Unit Price', width: 96, kind: 'money' }];
const SPLIT_PRICE: SheetCol[] = [{ key: 'supplyRate', label: 'Supply Rate', width: 96, kind: 'money' }, { key: 'installationRate', label: 'Installation Rate', width: 110, kind: 'money' }];
const groupsFor = (split: boolean): SheetGroup[] => [
  { key: 'tender', label: 'TENDERING', tone: '#D6EEF5', cols: [
    { key: 'serialNo', label: 'Sr. No.', width: 56, kind: 'text' }, { key: 'description', label: 'Description', width: 176, kind: 'text' },
    { key: 'specification', label: 'Specification', width: 130, kind: 'text' },
    { key: 'unit', label: 'Unit', width: 46, kind: 'text' }, { key: 'quantity', label: 'Tender Qty', width: 80, kind: 'qty' },
    ...(split ? SPLIT_PRICE : PRICE), { key: 'itemCode', label: 'BOQ No.', width: 68, kind: 'text' },
    { key: 'amount', label: 'Total Amount', width: 104, kind: 'money' },
  ] },
  { key: 'variation', label: 'VARIATION', tone: '#FDF0C4', cols: [
    { key: 'variationQty', label: 'Variation Qty', width: 96, kind: 'qty' },
    { key: 'variationAmount', label: 'Variation Total', width: 190, kind: 'money' },
    { key: 'variationRemark', label: 'Variation Remark', width: 122, kind: 'text' },
  ] },
  { key: 'execution', label: 'EXECUTION', tone: '#DDF5E4', cols: [
    { key: 'executionQty', label: 'Execution Qty', width: 96, kind: 'qty' },
    { key: 'executionAmount', label: 'Execution Total', width: 106, kind: 'money' },
    { key: 'executionRemark', label: 'Execution Remark', width: 122, kind: 'text' },
  ] },
  { key: 'notes', label: 'NOTES', tone: '#ECEEF2', cols: [{ key: 'remarks', label: 'Remarks', width: 70, kind: 'text' }] },
];

// The columns share the width of the page. A number or price is never cut: its column is at least as wide as its
// longest text. When there is not room for all of them the sheet slides sideways.
function fit(groups: SheetGroup[], lines: BoqViewLine[], room: number): SheetGroup[] {
  const need = (c: SheetCol) => (c.kind === 'text' ? c.width : Math.max(c.width, 16 + 7.4 * Math.max(0, ...lines.map((l) => sheetText(l, c).length))));
  const all = groups.flatMap((g) => g.cols);
  const wide = new Map(all.map((c) => [c.key, Math.ceil(need(c))]));
  const total = [...wide.values()].reduce((a, b) => a + b, 0);
  const spare = Math.max(0, room - 2 - total);
  return groups.map((g) => ({ ...g, cols: g.cols.map((c) => { const w = wide.get(c.key) ?? c.width; return { ...c, width: Math.floor(w + (spare * w) / total) }; }) }));
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${formatNumber(n)}`;
const cell = (l: BoqViewLine, c: SheetCol) => sheetText(l, c);

// One screen, three groups (decision D1: execution = approved measurement). Wide screens get the spreadsheet (its own
// scrolling, cells edited in place), phones one card per line. Money columns are left out for people who may not see
// rates (the server removes them).
export function BoqGroupedTable({ lines, summary, onPressItem, edit, onStatus, onCell, onExecution, note, under, cardExtra, sheet, maxHeight, units = true, split = false }: Props) {
  const { width } = useWindowDimensions();
  const money = lines.some((l) => l.rate !== undefined);
  const [room, setRoom] = useState(0);
  const groups = useMemo(() => fit(groupsFor(split).map((g) => ({ ...g, cols: g.cols.filter((c) => money || c.kind !== 'money') })), lines, room), [split, money, lines, room]);

  // Phone: all three parts of a line, or one part at a time so a long BOQ is quick to read down.
  const [part, setPart] = useState('all');
  const body = width < BOQ_WIDE_MIN && !sheet ? (
    <View style={styles.cards} testID="boq-grouped-cards">
      <Tabs label="Part of the BOQ" value={part} onChange={setPart} testID="boqg-part" options={[{ value: 'all', label: 'All' }, { value: 'tender', label: 'Tendering' }, { value: 'variation', label: 'Variation' }, { value: 'execution', label: 'Execution' }]} />
      {lines.map((l) => (
        <Pressable key={l.id} onPress={onPressItem ? () => onPressItem(l) : undefined} disabled={!onPressItem} style={({ pressed }) => [styles.card, pressed && styles.pressed]} testID={`boqg-row-${l.serialNo}`}>
          <Text style={styles.cardTitle}>{l.serialNo}. {l.description}</Text>
          {l.specification ? <Text style={styles.spec}>{l.specification}</Text> : null}
          {groups.filter((g) => g.key !== 'notes' && (part === 'all' || part === g.key)).map((g) => (
            <View key={g.key} style={[styles.cardGroup, { backgroundColor: g.tone }]}>
              <Text style={styles.groupLabel}>{g.label}</Text>
              {g.cols.filter((c) => !['serialNo', 'description', 'specification', 'unit'].includes(c.key) && (c.key === 'quantity' || cell(l, c) !== '—')).map((c) => (
                <View key={c.key} style={styles.pair}>
                  <Text style={styles.pairLabel}>{c.label}</Text>
                  <Text style={styles.pairValue}>{cell(l, c)}{c.kind === 'qty' && cell(l, c) !== '—' ? ` ${l.unit}` : ''}</Text>
                </View>
              ))}
            </View>
          ))}
          {l.remarks ? <Text style={styles.pairLabel}>Remarks: {l.remarks}</Text> : null}
          {cardExtra?.(l)}
        </Pressable>
      ))}
    </View>
  ) : <BoqSheet lines={lines} groups={groups} edit={edit} onStatus={onStatus} onCell={onCell} onExecution={onExecution} note={note} maxHeight={maxHeight} />;

  return (
    <View style={styles.gap} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      {body}
      {under}
      {summary ? <BoqSummaryCard summary={summary} lines={lines} money={money} units={units} /> : null}
    </View>
  );
}

type SumKey = keyof BoqSummary;
const SUM: Array<[string, Exclude<SumKey, 'pending'>]> = [['Tendering Total', 'tender'], ['Variation Total', 'variation'], ['Revised BOQ Total', 'revised'], ['Execution Total', 'execution'], ['Remaining', 'remaining']];

const qtyText = (key: SumKey, n: number) => (key === 'variation' || key === 'pending' ? signed(n) : formatNumber(n));
const oneUnit = (lines: BoqViewLine[]) => (new Set(lines.map((l) => l.unit)).size === 1 ? lines[0].unit : '');

// Totals under the sheet, as the server works them out. A quantity is shown only when the whole BOQ has one unit.
function BoqSummaryCard({ summary, lines, money, units }: { summary: BoqSummary; lines: BoqViewLine[]; money: boolean; units: boolean }) {
  const unit = oneUnit(lines);
  // What waits for approval is shown only while something does.
  const waiting = summary.pending && (summary.pending.qty || summary.pending.amount);
  const shown: Array<[string, SumKey]> = waiting ? [...SUM.slice(0, 2), ['Pending (not approved)', 'pending'], ...SUM.slice(2)] : SUM;
  return (
    <View style={styles.gap} testID="boq-summary">
      {money || unit ? (
        <Strip items={shown.map(([label, key]) => {
          const sum = summary[key] ?? { qty: 0 };
          const qty = unit ? `${qtyText(key, sum.qty)} ${unit}` : '';
          const amount = money ? (sum.amount === undefined ? '—' : formatMoney(sum.amount)) : '';
          return { label, value: amount || qty, sub: amount && qty ? qty : undefined, testID: `boq-sum-${key}` };
        })} />
      ) : null}
      {units ? <BoqUnitTotals lines={lines} /> : null}
    </View>
  );
}

// Quantities per unit, because adding Nos to metres gives a number that means nothing.
export function BoqUnitTotals({ lines }: { lines: BoqViewLine[] }) {
  const phone = useWindowDimensions().width < 600;
  if (oneUnit(lines) || !lines.length) return null;
  const units = new Map<string, Record<Exclude<SumKey, 'pending'>, number>>();
  lines.forEach((l) => {
    const u = units.get(l.unit) ?? { tender: 0, variation: 0, revised: 0, execution: 0, remaining: 0 };
    u.tender += l.quantity; u.variation += l.netVariationQty ?? l.variationQty ?? 0; u.revised += l.revisedQty ?? l.quantity; u.execution += l.executionQty ?? 0; u.remaining += Math.max(0, l.balanceQty ?? 0);
    units.set(l.unit, u);
  });
  const rows = [...units.entries()];
  const shown = rows.slice(0, 8);
  const table = (
    <>
      <View style={[styles.unitRow, styles.unitHead]}>
        <Text style={[styles.unitCell, styles.unitName, styles.unitTh]}>Quantity by unit</Text>
        {SUM.map(([label]) => <Text key={label} style={[styles.unitCell, styles.unitTh, styles.right]}>{label.replace(' Total', '').replace(' BOQ', '')}</Text>)}
      </View>
      {shown.map(([unit, u]) => (
        <View key={unit} style={styles.unitRow}>
          <Text style={[styles.unitCell, styles.unitName]}>{unit}</Text>
          {SUM.map(([, key]) => <Text key={key} style={[styles.unitCell, styles.right]}>{qtyText(key, u[key])}</Text>)}
        </View>
      ))}
    </>
  );
  return (
    <View style={styles.units} testID="boq-sum-units">
      {phone ? <ScrollView horizontal><View style={styles.unitWide}>{table}</View></ScrollView> : table}
      {rows.length > shown.length ? <Text style={styles.note}>and {rows.length - shown.length} more units. The Excel file has all of them.</Text> : null}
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
  cardGroup: { borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  groupLabel: { fontSize: 12, fontWeight: '800', color: colors.text, letterSpacing: 1 },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  pairLabel: { fontSize: 13, color: colors.textMuted, flexShrink: 1 },
  pairValue: { fontSize: 14, color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  units: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: radius.sm, overflow: 'hidden' },
  unitRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#EEF0F3' },
  unitHead: { backgroundColor: colors.surfaceAlt },
  unitCell: { flex: 1, fontSize: 13, color: colors.text, paddingVertical: 6, paddingHorizontal: 10 },
  unitName: { flex: 1.4, fontWeight: '600' },
  unitWide: { width: 520 }, // on a phone the table slides sideways in its own box
  unitTh: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  note: { fontSize: 12, color: colors.textMuted },
});
