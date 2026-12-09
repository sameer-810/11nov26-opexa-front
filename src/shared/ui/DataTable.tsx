import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, radius, spacing } from '../designSystem';

export type Column<T> = { key: string; label: string; width?: number; align?: 'left' | 'right'; render: (row: T) => ReactNode; total?: (rows: T[]) => ReactNode };
type Props<T> = { columns: Column<T>[]; rows: T[]; keyOf: (row: T) => string; testID?: string; empty?: string; compactBelow?: number };

const text = (v: ReactNode, align?: 'left' | 'right', bold = false) => (typeof v === 'string' || typeof v === 'number' ? <Text style={[st.text, align === 'right' && st.right, bold && st.bold]} numberOfLines={2}>{v}</Text> : v);

// Excel-style grid: header row, zebra rows, optional totals; one card per row on narrow screens.
export function DataTable<T>({ columns, rows, keyOf, testID, empty = 'Nothing to show.', compactBelow = 700 }: Props<T>) {
  const { width } = useWindowDimensions();
  if (!rows.length) return <Text style={st.empty} testID={testID ? `${testID}-empty` : undefined}>{empty}</Text>;
  if (width < compactBelow) {
    const [first, ...rest] = columns;
    return (
      <View style={st.cards} testID={testID}>
        {rows.map((r) => (
          <View key={keyOf(r)} style={st.card} testID={testID ? `${testID}-row-${keyOf(r)}` : undefined}>
            {text(first.render(r), 'left', true)}
            {rest.map((c) => <View key={c.key} style={st.pair}><Text style={st.label}>{c.label}</Text>{text(c.render(r), 'right')}</View>)}
          </View>
        ))}
      </View>
    );
  }
  const totals = columns.some((c) => c.total);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={st.grid} testID={testID}>
      <View>
        <View style={[st.row, st.head]}>{columns.map((c) => <View key={c.key} style={[st.cell, { width: c.width ?? 120 }]}><Text style={[st.headText, c.align === 'right' && st.right]}>{c.label}</Text></View>)}</View>
        {rows.map((r, i) => (
          <View key={keyOf(r)} style={[st.row, i % 2 ? st.zebra : null]} testID={testID ? `${testID}-row-${keyOf(r)}` : undefined}>
            {columns.map((c) => <View key={c.key} style={[st.cell, { width: c.width ?? 120 }]}>{text(c.render(r), c.align)}</View>)}
          </View>
        ))}
        {totals ? <View style={[st.row, st.foot]}>{columns.map((c) => <View key={c.key} style={[st.cell, { width: c.width ?? 120 }]}>{text(c.total ? c.total(rows) : '', c.align, true)}</View>)}</View> : null}
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  grid: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  head: { backgroundColor: colors.surfaceAlt },
  foot: { backgroundColor: colors.surfaceAlt, borderBottomWidth: 0 },
  zebra: { backgroundColor: '#FAFBFD' },
  cell: { paddingVertical: 6, paddingHorizontal: spacing.sm, justifyContent: 'center' },
  headText: { fontSize: 12, fontWeight: '700', color: colors.text, textTransform: 'uppercase' },
  text: { fontSize: 13, color: colors.text },
  right: { textAlign: 'right' },
  bold: { fontWeight: '700' },
  empty: { fontSize: 13, color: colors.textMuted },
  cards: { gap: spacing.sm },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 4 },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  label: { fontSize: 12, color: colors.textMuted },
});
