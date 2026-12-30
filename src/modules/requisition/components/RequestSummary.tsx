import { StyleSheet, Text, View } from 'react-native';
import { formatNumber } from '../../../shared/format';
import { colors, radius } from '../../../shared/designSystem';
import { DataTable, type Column } from '../../../shared/ui/DataTable';

// One line of the request as it will be sent: BOQ material, extra material for a BOQ item, or Non-BOQ material.
export type SummaryLine = { key: string; label: string; kind: 'boq' | 'package' | 'extra'; qty: number; unit: string; over: number };

// Totals per unit: quantities in different units are never added together.
const byUnit = (lines: SummaryLine[]) => {
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.unit, (m.get(l.unit) ?? 0) + l.qty);
  return [...m].map(([u, q]) => `${formatNumber(q)} ${u}`).join(' + ') || '—';
};

const TYPE = { boq: 'BOQ', package: 'Extra For BOQ Item', extra: 'Non-BOQ' } as const;
const COLS: Column<SummaryLine>[] = [
  { key: 'item', label: 'Item', width: 200, render: (l) => l.label },
  { key: 'type', label: 'Type', width: 100, render: (l) => TYPE[l.kind] },
  { key: 'qty', label: 'Quantity', width: 90, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
  { key: 'over', label: 'More Than BOQ', width: 100, align: 'right', render: (l) => (l.over > 0 ? <Text style={[styles.over, styles.right]}>{formatNumber(l.over)} more than the BOQ</Text> : '—') },
];

// What is about to be sent, line by line, for the last look before it goes for approval.
export function RequestSummary({ lines }: { lines: SummaryLine[] }) {
  const boq = lines.filter((l) => l.kind === 'boq');
  const extra = lines.filter((l) => l.kind !== 'boq');
  const over = boq.filter((l) => l.over > 0);
  const fact = (label: string, value: string, id: string) => <View style={[styles.row, id !== 'sum-boq-count' && styles.rule]}><Text style={styles.text}>{label}</Text><Text style={styles.b} testID={id}>{value}</Text></View>;
  return (
    <View style={styles.gap} testID="req-review">
      <DataTable serial compactBelow={0} columns={COLS} rows={lines} keyOf={(l) => l.key} rowTestID={(l) => `review-${l.key}`} />
      <View style={styles.box}>
        {fact('BOQ Items', String(boq.length), 'sum-boq-count')}
        {fact('BOQ Quantity', byUnit(boq), 'sum-boq-qty')}
        {fact('Extra Items', String(extra.length), 'sum-extra-count')}
        {extra.length ? fact('Extra Quantity', byUnit(extra), 'sum-extra-qty') : null}
      </View>
      {over.length ? <Text style={styles.over} testID="sum-over">{over.length} item{over.length === 1 ? ' goes' : 's go'} beyond the BOQ balance. A BOQ change is asked for {over.length === 1 ? 'it' : 'them'} too.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9 },
  rule: { borderTopWidth: 1, borderColor: colors.border },
  right: { textAlign: 'right' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'right', color: colors.text },
  over: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: colors.danger },
});
