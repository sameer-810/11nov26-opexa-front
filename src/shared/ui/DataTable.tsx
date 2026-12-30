import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type TextStyle, type ViewStyle } from 'react-native';
import { downloadCsv, printGrid } from '../tableExport';
import { colors, radius, spacing } from '../designSystem';
import { Button } from './Button';
import { List } from './page';
import { lit } from './Glass';
import { useHeaderTools } from './headerTools';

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
  // On a phone: the row as a name, a small line and one thing on the right, all rows in one card (instead of a card each).
  phoneRow?: (row: T) => { title: string; sub?: string | null; right?: ReactNode; extra?: ReactNode };
  // Shows Excel and Print / PDF buttons (web) for the rows on screen; the name titles the file and the print.
  exportName?: string;
};

const W = 120;
const PAGE = 50;
// Every list is a sheet, on a phone too: the first column stays in place and the rest scrolls sideways.
// false brings back the short rows (phoneRow) and cards on phones.
const PHONE_SHEET = true;
const text = (v: ReactNode, align?: 'left' | 'right', bold = false, extra?: TextStyle) =>
  typeof v === 'string' || typeof v === 'number' ? <Text style={[st.text, align === 'right' && st.right, bold && st.bold, extra]} numberOfLines={2}>{v}</Text> : v;

// A sheet as wide as the page, with a line around every cell: header row (tap to sort), optional S.No, search, totals,
// column show / hide, 50 rows per page and Load more. Pressing a row opens that record's own page.
// ponytail: client-side sort and search over the loaded page; server sort when a list outgrows a few pages.
export function DataTable<T>(p: Props<T>) {
  const { columns, rows, keyOf, testID, empty = 'Nothing to show.', compactBelow = 700, serial, search, toolbar, onRowPress, rowStyle, rowTestID, footLabel, hasMore, onLoadMore, loadingMore, cardTestID, cardExtra, exportName, phoneRow } = p;
  const { width } = useWindowDimensions();
  const phone = width < 600;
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
  // Another search, order or list starts at page 1. Older rows added under the same list leave the person where they are.
  const last = useRef({ search, sortKey, desc, first: '', count: 0 });
  useEffect(() => {
    const was = last.current;
    const first = rows.length ? keyOf(rows[0]) : '';
    const added = was.search === search && was.sortKey === sortKey && was.desc === desc && was.first === first && rows.length > was.count;
    last.current = { search, sortKey, desc, first, count: rows.length };
    if (!added) setPage(0);
  }, [search, sortKey, desc, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const stays = cols.find((c) => c.key !== '__sno')?.key;
  // Columns share the width of the page in the same proportion, and scroll sideways only when they do not fit.
  const size = (c: Column<T>): ViewStyle => { const w = phone && c.key === stays ? Math.min(widthOf(c), 160) : widthOf(c); return { flexGrow: w, flexShrink: 0, flexBasis: w }; };
  const place = (c: Column<T>, i: number) => [st.cell, size(c), i > 0 && st.line, phone && c.key === stays && st.stay];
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
  const canExport = Boolean(exportName) && Platform.OS === 'web';
  const toExcel = () => downloadCsv(`${(exportName ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, grid());
  const inHeader = useHeaderTools(canExport && rows.length > 0, testID, toExcel, () => printGrid(grid()));
  const exportBar = canExport && !inHeader ? (
      <View style={st.bar}>
        <Button title="Excel" icon="download" variant="outline" onPress={toExcel} testID={id('excel')} />
        <Button title="PDF" icon="download" variant="outline" onPress={() => printGrid(grid())} testID={id('print')} />
      </View>
  ) : null;
  // Choosing columns is for the wide lists only and stays out of the way, under the table.
  const columnBar = choosable.length > 7 ? (
    <View style={st.gapCol}>
      <View style={st.bar}>
        <Button title={off.length ? `Show / hide columns (${off.length} hidden)` : 'Show / hide columns'} variant="ghost" onPress={() => setPickCols((x) => !x)} testID={id('showcols')} />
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
  if (!PHONE_SHEET && width < compactBelow) {
    const [first, ...rest] = cols.filter((c) => c.key !== '__sno');
    return (
      <View style={st.gapCol}>
        {toolbar}
        {exportBar}
        {phoneRow ? <List testID={cardTestID ?? testID} items={pageRows.map((r) => ({ key: keyOf(r), ...phoneRow(r), onPress: onRowPress ? () => onRowPress(r) : undefined, testID: rid(r) }))} /> : null}
        <View style={st.cards} testID={phoneRow ? undefined : cardTestID ?? testID}>
          {phoneRow ? null : pageRows.map((r) => (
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
      <ScrollView horizontal showsHorizontalScrollIndicator style={[st.grid, st.tall]} contentContainerStyle={st.full} testID={testID}>
        <View style={st.table}>
          <View style={[st.row, st.head, st.pin]}>
            {cols.map((c, i) => (
              <Pressable key={c.key} onPress={() => tap(c)} disabled={!c.sort} style={place(c, i)} testID={id(`col-${c.key}`)}>
                <Text style={[st.headText, c.align === 'right' && st.right]}>{c.label}{sortKey === c.key ? (desc ? ' ↓' : ' ↑') : ''}</Text>
              </Pressable>
            ))}
          </View>
          {pageRows.map((r, i) => (
            <Pressable key={keyOf(r)} onPress={onRowPress ? () => onRowPress(r) : undefined} style={(s) => [st.row, onRowPress && lit(s) ? st.hover : null, rowStyle?.(r)]} testID={rid(r)}>
              {cols.map((c, n) => <View key={c.key} style={place(c, n)}>{text(cell(c, r, i), c.align, false, c.textStyle?.(r))}</View>)}
            </Pressable>
          ))}
          {totals ? (
            <View style={[st.row, st.foot]}>
              {cols.map((c, i) => (
                <View key={c.key} style={place(c, i)} testID={c.total ? id(`total-${c.key}`) : undefined}>
                  {text(c.total ? c.total(shown) : i === 0 ? footLabel ?? 'Total' : '', c.align, true)}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
      {pager}
      {more}
      {columnBar}
    </View>
  );
}

const LINE = '#DCE4F0';
const HEAD = '#EEF3FA';
const st = StyleSheet.create({
  gapCol: { gap: spacing.sm },
  bar: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  center: { alignItems: 'center' },
  grid: { flexGrow: 0, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, backgroundColor: colors.surface },
  // Web only: a long list scrolls inside its own box, so the heading row stays on top as it does in Excel.
  tall: Platform.OS === 'web' ? ({ maxHeight: '75vh', overflowY: 'auto' } as unknown as ViewStyle) : {},
  pin: Platform.OS === 'web' ? ({ position: 'sticky', top: 0, zIndex: 2 } as unknown as ViewStyle) : {},
  full: { minWidth: '100%', alignItems: 'flex-start' },
  table: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'stretch', minHeight: 44, borderTopWidth: 1, borderTopColor: LINE, backgroundColor: colors.surface },
  head: { borderTopWidth: 0, backgroundColor: HEAD },
  foot: { backgroundColor: colors.surfaceAlt },
  hover: { backgroundColor: colors.primarySoft },
  cell: { paddingVertical: 6, paddingHorizontal: 12, justifyContent: 'center' },
  line: { borderLeftWidth: 1, borderLeftColor: LINE },
  // Web only: a phone app has no sticky cells and simply scrolls.
  stay: Platform.OS === 'web' ? ({ position: 'sticky', left: 0, zIndex: 1, backgroundColor: 'inherit' } as unknown as ViewStyle) : {},
  colChip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: colors.surface },
  colOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  headText: { fontSize: 14, fontWeight: '600', color: '#3C4A63', textTransform: 'capitalize' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  right: { textAlign: 'right' },
  bold: { fontWeight: '600' },
  empty: { fontSize: 15, color: colors.textMuted },
  cards: { gap: spacing.sm },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: 6, backgroundColor: colors.surface },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  label: { fontSize: 14, color: colors.textMuted, textTransform: 'capitalize' },
});
