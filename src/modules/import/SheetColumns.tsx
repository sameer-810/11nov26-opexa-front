import { useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, palette, radius } from '../../shared/designSystem';
import { formatNumber } from '../../shared/format';
import { CellMenu } from '../../shared/ui/CellMenu';
import { Icon } from '../../shared/ui/Icon';
import type { ImportColumn, ImportField } from './importApi';

type Props = { columns: ImportColumn[]; rows: { row: number; cells: string[] }[]; fields: ImportField[]; fieldOf: (col: number) => string; onChange: (col: number, field: string) => void };

const isNumber = (v: string) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v); // 001 is a code, not a number
// A column with the item names is wide, the others as wide as their longest value.
const widthOf = (values: string[], head: string) => Math.min(340, Math.max(128, Math.max(head.length, ...values.map((v) => v.length)) * 7.4 + 26));

const ROW = 32; // one choice in the list
type KeyEvent = { nativeEvent: { key: string }; preventDefault?: () => void; stopPropagation?: () => void };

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
  const total = widths.reduce((a, b) => a + b, 0);
  const height = options.length * ROW + 10;
  const [at, setAt] = useState(0);
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const typed = useRef({ text: '', time: 0 });

  const show = (i: number, index?: number) => { setOpen(i); setAt(index ?? Math.max(0, options.findIndex((o) => o.value === fieldOf(columns[i].col)))); };
  const pick = (i: number, value: string) => { onChange(columns[i].col, value); setOpen(null); };
  const move = (index: number) => {
    const next = Math.max(0, Math.min(index, options.length - 1));
    setAt(next);
    // On a small screen the list scrolls: keep the highlighted choice in sight.
    if (Platform.OS === 'web' && open !== null) document.querySelector(`[data-testid="map-col-${columns[open].col}-${options[next].value}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  const onKey = (i: number) => (e: KeyEvent) => {
    const k = e.nativeEvent.key;
    const isOpen = open === i;
    const now = Date.now();
    const typing = now - typed.current.time < 600;
    if (k === 'Tab') { setOpen(null); return; }
    if (k === 'Escape') { if (isOpen) { e.stopPropagation?.(); setOpen(null); } return; }
    if (k === 'Enter' || (k === ' ' && !typing)) { e.preventDefault?.(); if (isOpen) pick(i, options[at].value); else show(i); return; }
    if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End') {
      e.preventDefault?.();
      if (!isOpen) show(i);
      else move(k === 'Home' ? 0 : k === 'End' ? options.length - 1 : at + (k === 'ArrowDown' ? 1 : -1));
      return;
    }
    if (k.length !== 1) return;
    e.preventDefault?.();
    typed.current = { text: (typing ? typed.current.text : '') + k.toLowerCase(), time: now };
    const q = typed.current.text;
    const starts = options.findIndex((o) => o.label.toLowerCase().startsWith(q));
    const found = starts >= 0 ? starts : options.findIndex((o) => o.label.toLowerCase().includes(q));
    if (!isOpen) show(i, found >= 0 ? found : undefined);
    else if (found >= 0) move(found);
  };

  return (
    <ScrollView horizontal style={s.sheet} onLayout={(e) => setRoom(e.nativeEvent.layout.width - 2)} testID="import-mapping">
      {/* On a phone the list hangs inside the table, so the table grows to hold it. On the web it floats above the page. */}
      <View style={open === null || Platform.OS === 'web' ? undefined : { minHeight: 80 + height }}>
        <View style={[s.tr, s.goes]}>
          {columns.map((c, i) => {
            const field = fields.find((f) => f.key === fieldOf(c.col));
            // The key handler is a web prop that the native types do not carry.
            const keys = { onKeyDown: onKey(i), 'aria-activedescendant': open === i ? `map-opt-${c.col}-${at}` : undefined } as object;
            return (
              <View key={c.col} style={[s.pick, { width: widths[i] }, i > 0 && s.line, open === i && s.pickOn]}>
                <Text style={s.small}>Goes to</Text>
                <View>
                  {/* Enter reaches onPress too, as a key event: the key handler has dealt with it already. */}
                  <Pressable ref={open === i ? anchor : undefined} {...keys} onBlur={() => setOpen((n) => (n === i ? null : n))}
                    onPress={(e) => { const press = e as unknown as { key?: string; nativeEvent?: { key?: string } } | undefined; if (press?.key ?? press?.nativeEvent?.key) return; if (open === i) setOpen(null); else show(i); }}
                    accessibilityRole="combobox" accessibilityLabel={`${c.header} goes to`} aria-expanded={open === i} style={[s.box, open === i && s.boxOn]} testID={`map-col-${c.col}`}>
                    <Text style={[s.text, field ? s.b : s.muted, s.flex]} numberOfLines={1}>{field?.label ?? 'Not used'}</Text>
                    <Icon name="chevronDown" size={15} color={colors.textMuted} />
                  </Pressable>
                  {open === i ? (
                    <CellMenu anchorRef={anchor} testID={`map-menu-${c.col}`} height={height} alignRight={widths.slice(0, i).reduce((a, b) => a + b, 0) + 230 > total}>
                      <View style={s.list} {...({ role: 'listbox' } as object)}>
                        {options.map((o, n) => (
                          <Pressable key={o.value || 'none'} onPress={() => pick(i, o.value)} onHoverIn={() => setAt(n)} focusable={false} role="option" nativeID={`map-opt-${c.col}-${n}`} aria-selected={fieldOf(c.col) === o.value} style={[s.option, n === at && s.optionOn]} testID={`map-col-${c.col}-${o.value}`}>
                            <Text style={[s.text, !o.value && s.muted, fieldOf(c.col) === o.value && s.b]}>{o.label}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </CellMenu>
                  ) : null}
                </View>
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
  box: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 9, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  boxOn: { borderWidth: 2, borderColor: palette.orange },
  cell: { paddingHorizontal: 7, paddingVertical: 8, fontSize: 13.5, lineHeight: 18, color: colors.text },
  right: { textAlign: 'right' },
  text: { fontSize: 14, lineHeight: 19, color: colors.text },
  b: { fontWeight: '600', color: colors.text },
  muted: { color: colors.textMuted },
  pickOn: { zIndex: 5 },
  list: { padding: 4 },
  option: { height: ROW, justifyContent: 'center', paddingHorizontal: 11, borderRadius: radius.sm },
  optionOn: { backgroundColor: colors.primarySoft },
});
