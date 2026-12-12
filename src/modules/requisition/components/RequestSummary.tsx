import { StyleSheet, Text, View } from 'react-native';
import { formatNumber } from '../../../shared/format';
import { colors, radius, spacing } from '../../../shared/designSystem';

// One line of the request as it will be sent: BOQ material, or extra / non-BOQ material for execution.
export type SummaryLine = { key: string; label: string; kind: 'boq' | 'extra'; qty: number; unit: string; over: number };

// Totals per unit: quantities in different units are never added together.
const byUnit = (lines: SummaryLine[]) => {
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.unit, (m.get(l.unit) ?? 0) + l.qty);
  return [...m].map(([u, q]) => `${formatNumber(q)} ${u}`).join(' + ') || '—';
};

// What is about to be sent. `review` lists every line, so the requester checks it before submitting.
export function RequestSummary({ lines, review = false }: { lines: SummaryLine[]; review?: boolean }) {
  const boq = lines.filter((l) => l.kind === 'boq');
  const extra = lines.filter((l) => l.kind === 'extra');
  const over = boq.filter((l) => l.over > 0);
  const rows: Array<[string, string, string]> = [
    ['BOQ items selected', String(boq.length), 'sum-boq-count'],
    ['BOQ quantity requested', byUnit(boq), 'sum-boq-qty'],
    ['Extra / non-BOQ items', String(extra.length), 'sum-extra-count'],
    ['Extra quantity requested', byUnit(extra), 'sum-extra-qty'],
    ['Lines awaiting approval once sent', String(lines.length), 'sum-total'],
  ];
  return (
    <View style={[styles.box, review && styles.reviewBox]} testID={review ? 'req-review' : 'req-summary'}>
      <Text style={styles.title}>{review ? 'Check your request before sending' : 'Request summary'}</Text>
      <View style={styles.grid}>
        {rows.map(([label, v, id]) => (
          <View key={id} style={styles.cell}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.value} testID={id}>{v}</Text>
          </View>
        ))}
      </View>
      {over.length ? <Text style={styles.over} testID="sum-over">{over.length} item{over.length === 1 ? '' : 's'} beyond the BOQ balance: sent as a BOQ variation for the MD's approval.</Text> : null}
      {review ? (
        <View style={styles.lines}>
          {lines.map((l) => (
            <View key={l.key} style={[styles.line, l.kind === 'extra' && styles.extraLine]} testID={`review-${l.key}`}>
              <Text style={[styles.lineText, styles.flex]}>{l.label}</Text>
              <Text style={[styles.kind, l.kind === 'extra' ? styles.kindExtra : styles.kindBoq]}>{l.kind === 'extra' ? 'Extra / non-BOQ' : 'BOQ'}</Text>
              <Text style={styles.qty}>{formatNumber(l.qty)} {l.unit}{l.over > 0 ? ` (${formatNumber(l.over)} over BOQ)` : ''}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  reviewBox: { borderColor: colors.primary, borderWidth: 2 },
  title: { fontSize: 16, fontWeight: '800', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { flexGrow: 1, flexBasis: 150, padding: 8, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  label: { fontSize: 12, color: colors.textMuted },
  value: { fontSize: 15, fontWeight: '700', color: colors.text },
  over: { fontSize: 13, fontWeight: '700', color: colors.danger },
  lines: { gap: 4 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, paddingVertical: 6, paddingHorizontal: 8, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  extraLine: { backgroundColor: '#FFFBEB' },
  flex: { flexGrow: 1, flexBasis: 180 },
  lineText: { fontSize: 14, color: colors.text },
  kind: { fontSize: 12, fontWeight: '700', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  kindBoq: { color: '#003B5C', backgroundColor: '#CCE9F2' },
  kindExtra: { color: '#92400E', backgroundColor: '#FEF3C7' },
  qty: { fontSize: 14, fontWeight: '700', color: colors.text },
});
