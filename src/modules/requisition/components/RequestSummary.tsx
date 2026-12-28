import { StyleSheet, Text, View } from 'react-native';
import { formatNumber } from '../../../shared/format';
import { colors, radius } from '../../../shared/designSystem';

// One line of the request as it will be sent: BOQ material, or extra / non-BOQ material for execution.
export type SummaryLine = { key: string; label: string; kind: 'boq' | 'extra'; qty: number; unit: string; over: number };

// Totals per unit: quantities in different units are never added together.
const byUnit = (lines: SummaryLine[]) => {
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.unit, (m.get(l.unit) ?? 0) + l.qty);
  return [...m].map(([u, q]) => `${formatNumber(q)} ${u}`).join(' + ') || '—';
};

// What is about to be sent, line by line, for the last look before it goes for approval.
export function RequestSummary({ lines }: { lines: SummaryLine[] }) {
  const boq = lines.filter((l) => l.kind === 'boq');
  const extra = lines.filter((l) => l.kind === 'extra');
  const over = boq.filter((l) => l.over > 0);
  const fact = (label: string, value: string, id: string) => <View style={[styles.row, id !== 'sum-boq-count' && styles.rule]}><Text style={styles.text}>{label}</Text><Text style={styles.b} testID={id}>{value}</Text></View>;
  return (
    <View style={styles.gap} testID="req-review">
      <View style={styles.box}>
        {lines.map((l, i) => (
          <View key={l.key} style={[styles.row, i > 0 && styles.rule]} testID={`review-${l.key}`}>
            <View style={styles.flex}><Text style={styles.text}>{l.label}</Text><Text style={styles.small}>{l.kind === 'extra' ? 'Extra, not in BOQ' : 'BOQ'}</Text></View>
            <View><Text style={styles.b}>{formatNumber(l.qty)} {l.unit}</Text>{l.over > 0 ? <Text style={styles.over}>{formatNumber(l.over)} more than the BOQ</Text> : null}</View>
          </View>
        ))}
      </View>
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
  flex: { flex: 1 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'right', color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  over: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: colors.danger },
});
