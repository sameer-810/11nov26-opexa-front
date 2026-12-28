import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, palette, radius } from '../../shared/designSystem';
import { formatNumber } from '../../shared/format';
import { Icon } from '../../shared/ui/Icon';
import type { ImportColumn, ImportField } from './importApi';

type Props = { columns: ImportColumn[]; rows: { row: number; cells: string[] }[]; fields: ImportField[]; fieldOf: (col: number) => string; onChange: (col: number, field: string) => void };

const isNumber = (v: string) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v); // 001 is a code, not a number
// A column with the item names is wide, the others as wide as their longest value.
const widthOf = (values: string[], head: string) => Math.min(340, Math.max(128, Math.max(head.length, ...values.map((v) => v.length)) * 7.4 + 26));

// The uploader's own sheet with a "Goes to" choice above each column: the field of the page it fills, or not used.
export function SheetColumns({ columns, rows, fields, fieldOf, onChange }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const [room, setRoom] = useState(0);
  const cells = columns.map((_, i) => rows.map((r) => r.cells[i] ?? ''));
  const right = cells.map((v, i) => i > 0 && v.some(Boolean) && v.every((x) => !x || isNumber(x)));
  const own = cells.map((v, i) => widthOf(v, columns[i].header));
  const spare = Math.max(0, room - own.reduce((a, b) => a + b, 0));
  const widest = own.indexOf(Math.max(...own));
  const widths = own.map((w, i) => (i === widest ? w + spare : w));
  const options = [...fields.map((f) => ({ value: f.key, label: f.label })), { value: '', label: 'Not used' }];
  const left = open === null ? 0 : widths.slice(0, open).reduce((a, b) => a + b, 0);
  return (
    <ScrollView horizontal style={s.sheet} onLayout={(e) => setRoom(e.nativeEvent.layout.width - 2)} testID="import-mapping">
      <View style={open === null ? undefined : { minHeight: 92 + options.length * 37 }}>
        <View style={[s.tr, s.goes]}>
          {columns.map((c, i) => {
            const field = fields.find((f) => f.key === fieldOf(c.col));
            return (
              <View key={c.col} style={[s.pick, { width: widths[i] }, i > 0 && s.line]}>
                <Text style={s.small}>Goes to</Text>
                <Pressable onPress={() => setOpen(open === i ? null : i)} accessibilityRole="combobox" accessibilityLabel={`${c.header} goes to`} aria-expanded={open === i} style={[s.box, open === i && s.boxOn]} testID={`map-col-${c.col}`}>
                  <Text style={[s.text, field ? s.b : s.muted, s.flex]} numberOfLines={1}>{field?.label ?? 'Not used'}</Text>
                  <Icon name="chevronDown" size={15} color={colors.textMuted} />
                </Pressable>
              </View>
            );
          })}
        </View>
        <View style={[s.tr, s.head]}>{columns.map((c, i) => <Text key={c.col} style={[s.cell, s.b, { width: widths[i] }, i > 0 && s.line]} numberOfLines={1}>{c.header}</Text>)}</View>
        {rows.map((r) => (
          <View key={r.row} style={s.tr} testID={`import-raw-${r.row}`}>
            {columns.map((c, i) => <Text key={c.col} style={[s.cell, { width: widths[i] }, i > 0 && s.line, right[i] && s.right]} numberOfLines={1}>{r.cells[i] ? (right[i] ? formatNumber(Number(r.cells[i])) : r.cells[i]) : '—'}</Text>)}
          </View>
        ))}
        {open !== null ? (
          <View style={[s.menu, { left: Math.max(0, Math.min(left, widths.reduce((a, b) => a + b, 0) - 230)) }]}>
            {options.map((o) => (
              <Pressable key={o.value || 'none'} onPress={() => { onChange(columns[open].col, o.value); setOpen(null); }} accessibilityRole="button" style={[s.option, fieldOf(columns[open].col) === o.value && s.optionOn]} testID={`map-col-${columns[open].col}-${o.value}`}>
                <Text style={[s.text, !o.value && s.muted, fieldOf(columns[open].col) === o.value && s.b]}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  sheet: { flexGrow: 0, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border },
  goes: { backgroundColor: colors.primarySoft },
  head: { backgroundColor: '#F1F3F6' },
  pick: { gap: 5, paddingHorizontal: 7, paddingTop: 8, paddingBottom: 14 },
  line: { borderLeftWidth: 1, borderColor: colors.border },
  small: { fontSize: 13, lineHeight: 17, color: colors.textMuted },
  box: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 9, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  boxOn: { borderWidth: 2, borderColor: palette.orange },
  cell: { paddingHorizontal: 7, paddingVertical: 8, fontSize: 13.5, lineHeight: 18, color: colors.text },
  right: { textAlign: 'right' },
  text: { fontSize: 14, lineHeight: 19, color: colors.text },
  b: { fontWeight: '600', color: colors.text },
  muted: { color: colors.textMuted },
  menu: { position: 'absolute', top: 72, width: 230, padding: 5, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface, boxShadow: '0px 8px 24px rgba(18,32,58,0.18)' },
  option: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 11, borderRadius: radius.sm },
  optionOn: { backgroundColor: colors.primarySoft },
});
