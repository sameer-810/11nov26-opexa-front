import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import { Lines, Panel, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { convertsTo, useUnits } from '../../../shared/units';
import type { UnitChange } from './useBoqSheetEdit';

const figures = ({ line, unit, quantity, rate }: UnitChange) => {
  const total = line.amount ?? (line.rate === undefined ? undefined : line.quantity * line.rate);
  const money = (n?: number) => (n === undefined ? '—' : formatMoney(n));
  return {
    before: { qty: `${formatNumber(line.quantity)} ${line.unit}`, rate: money(line.rate), total: money(total) },
    after: { qty: `${formatNumber(quantity)} ${unit}`, rate: money(rate), total: money(total) },
    money: line.rate !== undefined,
  };
};

// Under the sheet: the line before and after its new unit. The amount is the same in both.
export function UnitChangeTable({ change }: { change: UnitChange }) {
  const { before, after, money } = figures(change);
  const wide = useWide(700);
  const row = (name: string, x: typeof before, last = false) => (
    <View style={[styles.tr, last && styles.after]}>
      <Text style={[styles.cell, styles.first, styles.b]}>{name}</Text>
      <Text style={[styles.cell, last && styles.b]}>{x.qty}</Text>
      {money ? <Text style={styles.cell}>{x.rate}</Text> : null}
      {money ? <Text style={[styles.cell, styles.b]}>{x.total}{last ? ', Same' : ''}</Text> : null}
    </View>
  );
  return (
    <View style={styles.gap} testID="boq-unit-change">
      <View style={styles.table}>
        <View style={styles.tr}>
          <Text style={[styles.cell, styles.first, styles.head]} numberOfLines={wide ? 1 : 2}>{change.line.serialNo}. {change.line.description}</Text>
          <Text style={[styles.cell, styles.head]}>Quantity</Text>
          {money ? <><Text style={[styles.cell, styles.head]}>Unit Price</Text><Text style={[styles.cell, styles.head]}>Total Amount</Text></> : null}
        </View>
        {row('Before', before)}
        {row('After', after, true)}
      </View>
      <Text style={styles.note}><Text style={styles.b}>The quantity changes, the amount to pay does not.</Text> 1 Km is 1,000 Metre. If 1 Km costs ₹10, then 1,000 Metre also costs ₹10.</Text>
    </View>
  );
}

// The same on a phone, on its own page.
export function UnitChangeCards({ change, onUnit }: { change: UnitChange; onUnit: (unit: string) => void }) {
  const units = useUnits();
  const { before, after, money } = figures(change);
  const card = (title: string, x: typeof before) => (
    <Panel title={title}><Lines items={[{ label: 'Quantity', value: x.qty }, ...(money ? [{ label: 'Unit Price', value: x.rate }, { label: 'Total Amount', value: x.total }] : [])]} /></Panel>
  );
  return (
    <View style={styles.gap} testID="boq-unit-change">
      <SelectField label="Unit" value={change.unit} onChange={onUnit} options={units.filter((u) => u.code === change.line.unit || convertsTo(units, change.line.unit, u.code)).map((u) => ({ value: u.code, label: `${u.code}, ${u.name}` }))} testID="boq-unit-select" />
      {card('Before', before)}
      {card('After', after)}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderBottomWidth: 1, borderColor: '#E6EBF1' },
  after: { backgroundColor: colors.primarySoft, borderBottomWidth: 0 },
  cell: { flex: 1, paddingHorizontal: 20, fontSize: 15, lineHeight: 21, color: colors.text },
  first: { flex: 1.2 },
  head: { color: colors.textMuted },
  b: { fontWeight: '600' },
  note: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, paddingHorizontal: 20, paddingVertical: 14, fontSize: 15, lineHeight: 21, color: colors.text },
});
