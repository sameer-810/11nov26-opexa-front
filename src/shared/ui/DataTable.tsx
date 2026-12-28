import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type TextStyle, type ViewStyle } from 'react-native';
import { downloadCsv, printGrid } from '../tableExport';
import { colors, glass, radius, spacing } from '../designSystem';
import { Button } from './Button';
import { lit } from './Glass';

export type Column<T> = {
  key: string;
  label: string;
  width?: number;
  align?: 'left' | 'right';
  hidden?: boolean;
  render: (row: T) => ReactNode;
  // Header tap sorts on this value; omit for an unsortable column.
  sort?: (row: T) => string | number | null | undefined;
  // Text matched by the search box; omit for a column that never matches.
  search?: (row: T) => string | null | undefined;
  textStyle?: (row: T) => TextStyle | undefined;
  total?: (rows: T[]) => ReactNode;
  // Excel / print text when the cell is not plain text; `noExport` leaves an action column out.
  csv?: (row: T) => string | number | null | undefined;
  noExport?: boolean;
};
type Props<T> = {
  columns: Column<T>[];
  rows: T[];
  keyOf: (row: T) => string;
  testID?: string;
  empty?: string;
  compactBelow?: number;
  // S.No column.
  serial?: boolean;
  search?: string;
  toolbar?: ReactNode;
  onRowPress?: (row: T) => void;
  rowStyle?: (row: T) => ViewStyle | undefined;
  rowTestID?: (row: T) => string;
  footLabel?: string;
  hasMore?: boolean;
  onLoadMore?: () => void;
  loadingMore?: boolean;
  // Narrow-screen cards: their container testID (defaults to testID) and an extra line per card.
  cardTestID?: string;
  cardExtra?: (row: T) => ReactNode;
  // Shows Excel and Print / PDF buttons (web) for the rows on screen; the name titles the file and the print.
  exportName?: string;
};

const W = 120;
const PAGE = 50;
const text = (v: ReactNode, align?: 'left' | 'right', bold = false, extra?: TextStyle) =>
  typeof v === 'string' || typeof v === 'number' ? <Text style={[st.text, align === 'right' && st.right, bold && st.bold, extra]} numberOfLines={2}>{v}</Text> : v;

// Excel-style grid with full borders: header row (tap to sort), optional S.No, search, totals, column show / hide,
// 50 rows per page and Load more; one card per row on narrow screens. Screens in Simple Mode should not render it.
// ponytail: client-side sort and search over the loaded page; server sort when a list outgrows a few pages.
export function DataTable<T>(p: Props<T>) {
  const { columns, rows, keyOf, testID, empty = 'Nothing to show.', compactBelow = 700, serial, search, toolbar, onRowPress, rowStyle, rowTestID, footLabel, hasMore, onLoadMore, loadingMore, cardTestID, cardExtra, exportName } = p;
  const { width } = useWindowDimensions();
  const [sortKey, setSortKey] = useState('');
  const [desc, setDesc] = useState(false);
  const [off, setOff] = useState<string[]>([]);
  const [pickCols, setPickCols] = useState(false);
  const [page, setPage] = useState(0);
  const cols = useMemo(() => {
    const visible = columns.filter((c) => !c.hidden && !off.includes(c.key));
    return serial ? [{ key: '__sno', label: 'S.No', width: 62, render: () => '' } as Column<T>, ...visible] : visible;
  }, [columns, serial, off]);
  const shown = useMemo(() => {
    const q = search?.trim().toLowerCase();
    let out = q ? rows.filter((r) => cols.some((c) => (c.search ? c.search(r) ?? '' : typeof c.render(r) === 'string' || typeof c.render(r) === 'number' ? String(c.render(r)) : '').toLowerCase().includes(q))) : rows;
    const sc = cols.find((c) => c.key === sortKey && c.sort);
    if (sc && sc.sort) {
      const f = sc.sort;
      out = [...out].sort((a, b) => {
        const x = f(a) ?? '';
        const y = f(b) ?? '';
        const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        return desc ? -r : r;
      });
    }
    return out;
  }, [rows, cols, search, sortKey, desc]);
  useEffect(() => setPage(0), [search, sortKey, desc, rows.length]);
  const pages = Math.ceil(shown.length / PAGE);
  const at = Math.min(page, Math.max(0, pages - 1));
  const pageRows = pages > 1 ? shown.slice(at * PAGE, (at + 1) * PAGE) : shown;
  const tap = (c: Column<T>) => {
    if (!c.sort) return;
    if (sortKey === c.key) setDesc((d) => !d);
    else { setSortKey(c.key); setDesc(false); }
  };
  // Numbers and amounts stay on one line: a right-hand column grows to fit its longest value.
  const widthOf = (c: Column<T>) => {
    const base = c.width ?? W;
    if (c.align !== 'right') return base;
    const longest = [...pageRows.map((r) => c.render(r)), c.total?.(shown)].reduce<number>((n, v) => Math.max(n, typeof v === 'string' || typeof v === 'number' ? String(v).length : 0), 0);
    return longest > 18 ? base : Math.max(base, longest * 9 + 24);
  };
  const id = (s: string) => (testID ? `${testID}-${s}` : undefined);
  const rid = (r: T) => (rowTestID ? rowTestID(r) : id(`row-${keyOf(r)}`));
  const cell = (c: Column<T>, r: T, i: number) => (c.key === '__sno' ? String(at * PAGE + i + 1) : c.render(r));
  const grid = () => {
    const ex = cols.filter((c) => !c.noExport);
    const val = (c: Column<T>, r: T, i: number) => {
      if (c.key === '__sno') return i + 1;
      const v = c.csv?.(r) ?? c.render(r);
      return typeof v === 'string' || typeof v === 'number' ? v : c.sort?.(r) ?? '';
    };
    return { title: exportName ?? '', head: ex.map((c) => c.label), rows: shown.map((r, i) => ex.map((c) => val(c, r, i))) };
  };
  const choosable = columns.filter((c) => !c.hidden && c.label && !c.noExport);
  const exportBar = (exportName && Platform.OS === 'web') || choosable.length > 4 ? (
    <View style={st.gapCol}>
      <View style={st.bar}>
        {exportName && Platform.OS === 'web' ? <Button title="Excel" variant="outline" onPress={() => downloadCsv(`${exportName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, grid())} testID={id('excel')} /> : null}
        {exportName && Platform.OS === 'web' ? <Button title="Print / PDF" variant="outline" onPress={() => printGrid(grid())} testID={id('print')} /> : null}
        {choosable.length > 4 ? <Button title={off.length ? `Show / hide columns (${off.length} hidden)` : 'Show / hide columns'} variant="ghost" onPress={() => setPickCols((x) => !x)} testID={id('showcols')} /> : null}
      </View>
      {pickCols ? (
        <View style={st.bar} testID={id('showcols-list')}>
          {choosable.map((c) => {
            const on = !off.includes(c.key);
            return (
              <Pressable key={c.key} onPress={() => setOff((o) => (on ? [...o, c.key] : o.filter((k) => k !== c.key)))} style={[st.colChip, on && st.colOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} testID={id(`colvis-${c.key}`)}>
                <Text style={[st.text, on && st.bold]}>{on ? '✓ ' : ''}{c.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  ) : null;
  const pager = pages > 1 ? (
    <View style={[st.bar, st.center]}>
      <Button title="‹ Previous" variant="outline" onPress={() => setPage(at - 1)} disabled={at === 0} testID={id('prev')} />
      <Text style={st.text} testID={id('page')}>Page {at + 1} of {pages} · {shown.length} rows</Text>
      <Button title="Next ›" variant="outline" onPress={() => setPage(at + 1)} disabled={at >= pages - 1} testID={id('next')} />
    </View>
  ) : null;
  const more = hasMore && onLoadMore ? <Button title="Load more" variant="ghost" onPress={onLoadMore} loading={loadingMore} testID={id('more')} /> : null;

  if (!rows.length) return <View style={st.gapCol}>{toolbar}<Text style={st.empty} testID={id('empty')}>{empty}</Text></View>;
  const totals = cols.some((c) => c.total);
  if (width < compactBelow) {
    const [first, ...rest] = cols.filter((c) => c.key !== '__sno');
    return (
      <View style={st.gapCol}>
        {toolbar}
        {exportBar}
        <View style={st.cards} testID={cardTestID ?? testID}>
          {pageRows.map((r) => (
            <Pressable key={keyOf(r)} onPress={onRowPress ? () => onRowPress(r) : undefined} style={[st.card, rowStyle?.(r)]} testID={rid(r)}>
              {text(first.render(r), 'left', true, first.textStyle?.(r))}
              {rest.map((c) => <View key={c.key} style={st.pair}><Text style={st.label}>{c.label}</Text>{text(c.render(r), 'right', false, c.textStyle?.(r))}</View>)}
              {cardExtra?.(r)}
            </Pressable>
          ))}
          {totals ? (
            <View style={[st.card, st.foot]}>
              <Text style={st.bold}>{footLabel ?? `Total (${shown.length})`}</Text>
              {cols.filter((c) => c.total).map((c) => <View key={c.key} style={st.pair} testID={id(`total-${c.key}`)}><Text style={st.label}>{c.label}</Text>{text(c.total ? c.total(shown) : '', 'right', true)}</View>)}
            </View>
          ) : null}
        </View>
        {pager}
        {more}
      </View>
    );
  }
  return (
    <View style={st.gapCol}>
      {toolbar}
      {exportBar}
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={st.grid} testID={testID}>
        <View>
          <View style={[st.row, st.head]}>
            {cols.map((c, ci) => (
              <Pressable key={c.key} onPress={() => tap(c)} disabled={!c.sort} style={[st.cell, ci > 0 && st.sep, { width: widthOf(c) }]} testID={id(`col-${c.key}`)}>
                <Text style={[st.headText, c.align === 'right' && st.right]}>{c.label}{sortKey === c.key ? (desc ? ' ↓' : ' ↑') : ''}</Text>
              </Pressable>
            ))}
          </View>
          {pageRows.map((r, i) => (
            <Pressable key={keyOf(r)} onPress={onRowPress ? () => onRowPress(r) : undefined} style={(s) => [st.row, onRowPress && lit(s) ? st.hover : null, rowStyle?.(r)]} testID={rid(r)}>
              {cols.map((c, ci) => <View key={c.key} style={[st.cell, ci > 0 && st.sep, { width: widthOf(c) }]}>{text(cell(c, r, i), c.align, false, c.textStyle?.(r))}</View>)}
            </Pressable>
          ))}
          {totals ? (
            <View style={[st.row, st.foot]}>
              {cols.map((c, i) => (
                <View key={c.key} style={[st.cell, i > 0 && st.sep, { width: widthOf(c) }]} testID={c.total ? id(`total-${c.key}`) : undefined}>
                  {text(c.total ? c.total(shown) : i === 0 ? footLabel ?? 'Total' : '', c.align, true)}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
      {pager}
      {more}
    </View>
  );
}

const st = StyleSheet.create({
  gapCol: { gap: spacing.sm },
  bar: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  center: { alignItems: 'center' },
  grid: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: glass.line, backgroundColor: colors.surface },
  head: { backgroundColor: colors.surfaceAlt },
  foot: { backgroundColor: colors.surfaceAlt, borderBottomWidth: 0 },
  hover: { backgroundColor: colors.primarySoft },
  cell: { paddingVertical: 10, paddingHorizontal: 12, justifyContent: 'center' },
  sep: { borderLeftWidth: 1, borderLeftColor: glass.line },
  colChip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: colors.surface },
  colOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  headText: { fontSize: 14, fontWeight: '500', color: colors.textMuted, textTransform: 'capitalize' },
  text: { fontSize: 14.5, color: colors.text },
  right: { textAlign: 'right' },
  bold: { fontWeight: '700' },
  empty: { fontSize: 15, color: colors.textMuted },
  cards: { gap: spacing.sm },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: 6, backgroundColor: colors.surface },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  label: { fontSize: 14, color: colors.textMuted, textTransform: 'capitalize' },
});
