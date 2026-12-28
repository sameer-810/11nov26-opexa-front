import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../shared/designSystem';

export type CheckedColumn<R> = { key: string; label: string; width: number; right?: boolean; soft?: boolean; check?: boolean; render: (row: R) => ReactNode };
type Props<R> = { rows: R[]; columns: CheckedColumn<R>[]; group: string; result: (row: R) => { text: string; tone: 'good' | 'bad' | 'muted' } };

// The rows read from a file in the look of the sheet they go to, each with its result at the end.
export function CheckedRows<R extends { row: number; errors: string[] }>({ rows, columns, group, result }: Props<R>) {
  const all = [...columns, { key: 'result', label: 'Result', width: 190, check: true, render: () => null } as CheckedColumn<R>];
  const share = (c: CheckedColumn<R>) => ({ flexGrow: c.width, flexBasis: c.width, width: c.width });
  const total = (check: boolean) => all.filter((c) => Boolean(c.check) === check).reduce((n, c) => n + c.width, 0);
  return (
    <ScrollView horizontal style={s.sheet} contentContainerStyle={s.full}>
      <View style={s.table}>
        <View style={s.tr}>
          {[[group, false, '#D5EEF7'], ['CHECK', true, '#E9EBEF']].map(([label, check, color]) => <Text key={String(label)} style={[s.group, { flexGrow: total(Boolean(check)), flexBasis: total(Boolean(check)), backgroundColor: String(color) }]}>{label}</Text>)}
        </View>
        <View style={[s.tr, s.head]}>{all.map((c, i) => <Text key={c.key} style={[s.cell, s.b, share(c), i > 0 && s.line, c.right && s.right]}>{c.label}</Text>)}</View>
        {rows.map((r) => {
          const res = result(r);
          return (
            <View key={r.row} style={[s.tr, res.tone === 'bad' && s.badRow]} testID={`import-row-${r.row}`}>
              {all.map((c, i) => <Text key={c.key} style={[s.cell, share(c), i > 0 && s.line, c.right && s.right, c.soft && s.soft, c.key === 'result' && s[res.tone]]} numberOfLines={c.key === 'result' ? undefined : 2}>{c.key === 'result' ? res.text : c.render(r) || '—'}</Text>)}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  sheet: { flexGrow: 0, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  full: { minWidth: '100%' },
  table: { flex: 1 },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border },
  group: { paddingVertical: 7, textAlign: 'center', fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.primaryDark },
  head: { backgroundColor: '#F1F3F6' },
  cell: { paddingHorizontal: 7, paddingVertical: 8, fontSize: 13.5, lineHeight: 18, color: colors.text },
  line: { borderLeftWidth: 1, borderColor: colors.border },
  right: { textAlign: 'right' },
  soft: { backgroundColor: '#F6F8FB', color: colors.textMuted },
  b: { fontWeight: '600' },
  good: { color: colors.success, fontWeight: '600' },
  bad: { color: colors.danger, fontWeight: '600' },
  muted: { color: colors.textMuted },
  badRow: { backgroundColor: '#FEF2F2' },
});
