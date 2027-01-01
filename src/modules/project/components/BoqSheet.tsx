import type React from 'react';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius } from '../../../shared/designSystem';
import { formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { CellPicker, type CellOption } from '../../../shared/ui/CellPicker';
import { useUnits } from '../../../shared/units';
import type { BoqViewLine } from '../types';
import { isDraftRow } from './useBoqSheetEdit';
import { pendingMoney } from './boqSheetRows';

export type SheetKey = 'serialNo' | 'description' | 'specification' | 'unit' | 'quantity' | 'rate' | 'supplyRate' | 'installationRate' | 'itemCode' | 'remarks' | 'variationQty' | 'variationRemark';
export type SheetCol = { key: keyof BoqViewLine; label: string; width: number; kind: 'text' | 'qty' | 'money' };
export type SheetGroup = { key: string; label: string; tone: string; cols: SheetCol[] };
// How the sheet is edited. `commit` saves one cell (or keeps it for a revision); when it throws, the cell keeps what
// was typed and shows the reason. `staged` are values waiting in a revision that is not sent yet.
export type SheetEdit = {
  canEdit: (line: BoqViewLine, key: SheetKey) => boolean;
  commit: (line: BoqViewLine, key: SheetKey, value: string) => Promise<void>;
  // An extra rule for a typed value; returns what is wrong with it, or ''.
  check?: (line: BoqViewLine, key: SheetKey, value: string) => string;
  staged?: Record<string, Partial<Record<SheetKey, string>>>;
  onSelect?: (line: BoqViewLine | null) => void;
  // Start typing in this cell (a row that was just added).
  focus?: { id: string; key: SheetKey; nonce: number } | null;
  // Enter on the last cell that takes input: the table's own way of adding a row, when it has one.
  onPastEnd?: () => void;
};
// onCell: the cell that is chosen now. note: a hint on the right of the bar above the sheet, in place of the row count.
// maxHeight: how tall the sheet may be before it scrolls inside (web).
// onExecution: the Execution Qty cell was pressed (to see where the quantity came from).
type Props = { onExecution?: (line: BoqViewLine) => void; lines: BoqViewLine[]; groups: SheetGroup[]; edit?: SheetEdit; onStatus?: (s: { saving: number; failed: number }) => void; onCell?: (line: BoqViewLine, key: SheetCol['key']) => void; note?: string; maxHeight?: string };
type CellState = { value: string; saving?: boolean; error?: string };
type Editing = { row: number; col: number; value: string; before: string; select?: boolean } | null;

const EDITABLE: SheetKey[] = ['serialNo', 'description', 'specification', 'unit', 'quantity', 'rate', 'supplyRate', 'installationRate', 'itemCode', 'remarks', 'variationQty', 'variationRemark'];
const isKey = (k: string): k is SheetKey => (EDITABLE as string[]).includes(k);
const ROW_H = 34;
const WINDOW_FROM = 150; // more lines than this: only the rows on screen are drawn (web)
const web = Platform.OS === 'web';
const raw = (l: BoqViewLine, k: keyof BoqViewLine) => { const v = l[k]; return v === null || v === undefined ? '' : String(v); };

// What an edit box starts with. The Variation Remark cell shows the server's text; only the user's own is typed over.
const own = (l: BoqViewLine, k: SheetKey) => (k !== 'variationRemark' ? raw(l, k) : l.pendingStatus ? l.pendingRemark ?? '' : '');

export function sheetText(l: BoqViewLine, c: SheetCol, typed?: string): string {
  // A variation-only item has nothing under Tendering but its price.
  if (l.tendered === false && (c.key === 'quantity' || c.key === 'amount')) return '—';
  if (c.key === 'variationAmount' && typed === undefined && l.pendingStatus && typeof l.variationAmount === 'number') return pendingMoney(l.variationAmount, l.revisedAmount ?? 0);
  const v = typed ?? l[c.key];
  if (v === null || v === undefined || v === '') return '—';
  if (c.kind === 'text') return String(v);
  const n = typeof v === 'number' ? v : parseNumber(String(v));
  if (n === null || n === undefined || Number.isNaN(n)) return String(v);
  return c.kind === 'qty' ? formatNumber(n) : formatMoney(n);
}

// What is wrong with a typed value, in words; '' when it can be saved.
function problemWith(key: SheetKey, value: string): string {
  const v = value.trim();
  if (key === 'quantity' || key === 'rate' || key === 'supplyRate' || key === 'installationRate') {
    const n = parseNumber(v);
    return v === '' || n === null || n === undefined || Number.isNaN(n) || n < 0 ? 'Enter a number, 0 or more' : '';
  }
  if (key === 'description') return v.length < 2 ? 'Enter a description' : '';
  if (key === 'serialNo') return v ? '' : 'Enter the Sr. No.';
  if (key === 'unit') return v ? '' : 'Enter the unit';
  return '';
}

type RowProps = {
  line: BoqViewLine; index: number; cols: SheetCol[]; selCol: number; editing: Editing; cells?: Record<string, CellState>; staged?: Partial<Record<SheetKey, string>>; units: CellOption[];
  editable: (line: BoqViewLine, key: keyof BoqViewLine) => boolean;
  onPress: (row: number, col: number) => void; onDouble: (row: number, col: number) => void;
  onType: (v: string) => void; onKey: (e: KeyEvent) => void; onBlur: () => void;
};
type KeyEvent = { nativeEvent: { key: string; shiftKey?: boolean }; preventDefault?: () => void; shiftKey?: boolean; repeat?: boolean };

// One line of the sheet. Drawn again only when this line, its selection or one of its cells changes.
const Row = memo(function Row({ line, index, cols, selCol, editing, cells, staged, units, editable, onPress, onDouble, onType, onKey, onBlur }: RowProps) {
  const typed = (k: keyof BoqViewLine) => (isKey(k) ? cells?.[k]?.value ?? staged?.[k] : undefined);
  // Calculated cells follow the cell being typed in right away, not only once it is left.
  const openKey = editing ? cols[editing.col]?.key : undefined;
  const now = (k: keyof BoqViewLine) => (editing && openKey === k && editing.value !== raw(line, k) ? editing.value : typed(k));
  const num = (k: keyof BoqViewLine) => parseNumber(now(k) ?? raw(line, k)) ?? 0;
  const rate = () => (now('supplyRate') !== undefined || now('installationRate') !== undefined ? num('supplyRate') + num('installationRate') : num('rate'));
  // The revised amount of a total that is typed (or of a new variation row): nothing until approved.
  const revised = (): string | null => {
    const draft = isDraftRow(line);
    const qty = parseNumber(now('variationQty') ?? (draft ? raw(line, 'variationQty') : ''));
    if (line.rate === undefined || qty === null || qty === undefined || Number.isNaN(qty)) return null;
    if (draft) return `${formatMoney(qty * rate())} Pending`;
    const base = line.revisedAmount ?? 0;
    return pendingMoney(base + (qty - (line.revisedQty ?? line.quantity)) * (line.rate ?? 0), base);
  };
  return (
    <View style={[styles.row, selCol >= 0 && styles.rowSelected]} testID={`boqg-row-${line.serialNo}`}>
      {cols.map((c, ci) => {
        const state = isKey(c.key) ? cells?.[c.key] : undefined;
        const can = editable(line, c.key);
        const selected = selCol === ci;
        const base = [styles.cell, { width: c.width }, !can && styles.calc, line.review?.status === 'approved' && styles.lineDone, line.review?.status === 'rejected' && styles.lineNo, selected && styles.cellSelected, state?.error && styles.cellError, (isKey(c.key) ? staged?.[c.key] !== undefined : (c.key === 'amount' && (staged?.quantity !== undefined || staged?.rate !== undefined || staged?.supplyRate !== undefined || staged?.installationRate !== undefined)) || (c.key === 'variationAmount' && staged?.variationQty !== undefined)) && styles.cellStaged] as ViewStyle[];
        if (editing && selected && c.key === 'unit' && units.length) {
          // The company's unit list opens with the cell: Up / Down choose, Enter takes the unit and moves on.
          return (
            <View key={c.key} style={[...base, styles.cellEditing, styles.cellPicker]}>
              <CellPicker testID="boqg-input" accessibilityLabel={`${c.label}, Sr. No. ${line.serialNo}`} value={editing.value} options={units} autoFocus
                onText={onType} onPick={onType} onBlur={onBlur} style={styles.picker} inputStyle={styles.pickerInput}
                onNext={() => onKey({ nativeEvent: { key: 'Enter' } })} onTab={(_back, e) => onKey(e)} onEscape={() => onKey({ nativeEvent: { key: 'Escape' } })} />
            </View>
          );
        }
        if (editing && selected) {
          return (
            <View key={c.key} style={[...base, styles.cellEditing]}>
              <TextInput
                testID="boqg-input"
                accessibilityLabel={`${c.label}, Sr. No. ${line.serialNo}`}
                value={editing.value}
                onChangeText={onType}
                onKeyPress={onKey as never}
                // A phone app gives its keyboard's Next key here; a browser gives it as Enter above.
                {...(web ? { enterKeyHint: 'next' } : { returnKeyType: 'next', submitBehavior: 'submit', onSubmitEditing: () => onKey({ nativeEvent: { key: 'Enter' } }) })}
                onBlur={onBlur}
                autoFocus
                onFocus={editing.select ? (e) => (e.nativeEvent as unknown as { target?: { select?: () => void } }).target?.select?.() : undefined}
                keyboardType={c.kind === 'text' ? 'default' : 'decimal-pad'}
                style={[styles.input, c.kind !== 'text' && styles.right]}
              />
            </View>
          );
        }
        // Amount follows Quantity x Unit Price as soon as either is typed. Until then it is the saved amount: the figures
        // shown are rounded (a converted unit keeps more decimals), so multiplying them could show another total.
        const live = line.tendered !== false && line.rate !== undefined && (line.amount === undefined || isDraftRow(line) || (['quantity', 'rate', 'supplyRate', 'installationRate'] as const).some((k) => now(k) !== undefined));
        const text = c.key === 'amount' && live ? formatMoney(num('quantity') * rate()) : (c.key === 'variationAmount' ? revised() : null) ?? sheetText(line, c, typed(c.key));
        const web2 = web ? ({ onDoubleClick: () => onDouble(index, ci) } as object) : {};
        return (
          <Pressable key={c.key} onPress={() => onPress(index, ci)} {...web2} style={base} testID={`boqg-cell-${line.serialNo}-${c.key}`} accessibilityLabel={`${c.label}: ${text}${state?.error ? `. Not saved: ${state.error}` : ''}`}>
            <Text numberOfLines={1} style={[styles.text, c.kind !== 'text' && styles.right, !can && styles.calcText]}>{text}</Text>
            {state?.saving ? <View style={styles.dot} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
});

// The BOQ as a spreadsheet: click a cell to type in it, Enter saves and moves down, Tab moves right, Escape cancels,
// arrows move between cells. Only the cells `edit.canEdit` allows take input; totals are always calculated.
export function BoqSheet({ lines, groups, edit, onStatus, onCell, onExecution, note, maxHeight }: Props) {
  const cols = useMemo(() => groups.flatMap((g) => g.cols), [groups]);
  const units = useUnits();
  const unitOptions = useMemo(() => units.map((u) => ({ id: u.code, label: u.code, hint: u.name })), [units]);
  const [sel, setSel] = useState<{ row: number; col: number } | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [cells, setCells] = useState<Record<string, Record<string, CellState>>>({});
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(600);
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const skipBlur = useRef(false);
  const live = useRef({ lines, cols, sel, editing, cells, edit, onCell, onExecution });
  live.current = { lines, cols, sel, editing, cells, edit, onCell, onExecution };
  const dom = () => box.current as unknown as (HTMLElement & { focus: () => void }) | null;

  const editable = useCallback((line: BoqViewLine, key: keyof BoqViewLine) => {
    const e = live.current.edit;
    return Boolean(e && isKey(key) && e.canEdit(line, key));
  }, []);

  useEffect(() => {
    const all = Object.values(cells).flatMap((r) => Object.values(r));
    onStatus?.({ saving: all.filter((c) => c.saving).length, failed: all.filter((c) => c.error).length });
  }, [cells, onStatus]);

  // Web: follow the sheet's own scrolling (for drawing only the rows on screen).
  useEffect(() => {
    const el = web ? dom() : null;
    if (!el?.addEventListener) return undefined;
    let frame = 0;
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { setScrollTop(el.scrollTop); setViewH(el.clientHeight); }); };
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => { cancelAnimationFrame(frame); el.removeEventListener('scroll', onScroll); };
  }, []);

  // Keep the selected cell on screen (rows have one height and columns known widths, so this is plain arithmetic).
  const reveal = useCallback((row: number, col: number) => {
    const el = web ? dom() : null;
    if (!el?.clientHeight) return;
    const head = ROW_H * 2;
    const top = row * ROW_H;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW_H + head > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW_H + head - el.clientHeight;
    const c = live.current.cols;
    const left = c.slice(0, col).reduce((s, x) => s + x.width, 0);
    if (left < el.scrollLeft) el.scrollLeft = left;
    else if (left + c[col].width > el.scrollLeft + el.clientWidth) el.scrollLeft = left + c[col].width - el.clientWidth;
  }, []);

  const select = useCallback((row: number, col: number) => {
    const { lines: ls, cols: cs, edit: e } = live.current;
    if (row < 0 || row >= ls.length || col < 0 || col >= cs.length) return;
    setSel({ row, col });
    e?.onSelect?.(ls[row]);
    live.current.onCell?.(ls[row], cs[col].key);
    reveal(row, col);
  }, [reveal]);

  // A variation quantity or remark is only collected on screen until it is sent, so it is kept as it is typed: no Enter and no
  // click elsewhere is needed. A value that is not allowed keeps nothing.
  const keep = (line: BoqViewLine, key: SheetKey, value: string) => {
    const e = live.current.edit;
    if ((key !== 'variationQty' && key !== 'variationRemark') || !e) return;
    const v = value.trim();
    void e.commit(line, key, problemWith(key, v) || e.check?.(line, key, v) ? '' : v);
  };

  const start = useCallback((row: number, col: number, typed?: string, select = false) => {
    const { lines: ls, cols: cs, cells: cl, edit: e } = live.current;
    const line = ls[row];
    const key = cs[col]?.key;
    if (!line || !key || !isKey(key) || !e?.canEdit(line, key) || cl[line.id]?.[key]?.saving) return false;
    setSel({ row, col });
    e.onSelect?.(line);
    live.current.onCell?.(line, key);
    const before = e.staged?.[line.id]?.[key] ?? (isDraftRow(line) || key !== 'variationQty' ? own(line, key) : '');
    setEditing({ row, col, select, before, value: typed ?? cl[line.id]?.[key]?.value ?? e.staged?.[line.id]?.[key] ?? own(line, key) });
    if (typed !== undefined) keep(line, key, typed); // the key that opened the cell is already a value
    return true;
  }, []);

  const setCell = (id: string, key: string, state: CellState | null) => setCells((all) => {
    const row = { ...all[id] };
    if (state) row[key] = state; else delete row[key];
    const next = { ...all };
    if (Object.keys(row).length) next[id] = row; else delete next[id];
    return next;
  });

  // Ends the edit. An unchanged value saves nothing; a wrong one stays in the cell with its reason; a save that fails
  // keeps what was typed so it can be sent again. Returns false when the edit could not be closed.
  const finish = useCallback((save: boolean) => {
    const { editing: ed, lines: ls, cols: cs, edit: e, cells: cl } = live.current;
    if (!ed) return true;
    const line = ls[ed.row];
    const key = cs[ed.col].key as SheetKey;
    setEditing(null);
    if (!save || !line || !e) return true;
    const value = ed.value.trim();
    const before = e.staged?.[line.id]?.[key] ?? own(line, key);
    const failed = cl[line.id]?.[key]?.error;
    if (value === before.trim() && !failed) { setCell(line.id, key, null); return true; }
    const problem = problemWith(key, value) || e.check?.(line, key, value) || '';
    if (problem) { setCell(line.id, key, { value, error: problem }); return true; }
    setCell(line.id, key, { value, saving: true });
    e.commit(line, key, value).then(
      () => setCell(line.id, key, null),
      (err: unknown) => setCell(line.id, key, { value, error: err instanceof ApiError ? err.message : 'Could not save. Check the connection and press Enter on the cell to try again.' }),
    );
    return true;
  }, []);

  // Keys go back to the sheet as soon as the cell closes (before the next key can arrive).
  const refocus = useRef(false);
  const focusGrid = () => { refocus.current = true; };
  useLayoutEffect(() => {
    if (web && !editing && refocus.current) { refocus.current = false; dom()?.focus?.(); }
  }, [editing]);

  // The next cell that takes input, going right then down (or the other way with Shift+Tab).
  const nextEditable = (row: number, col: number, dir: 1 | -1) => {
    const { lines: ls, cols: cs, edit: e } = live.current;
    let r = row; let c = col;
    for (let n = 0; n < ls.length * cs.length; n += 1) {
      c += dir;
      if (c >= cs.length) { c = 0; r += 1; } else if (c < 0) { c = cs.length - 1; r -= 1; }
      if (r < 0 || r >= ls.length) return null;
      const k = cs[c].key;
      if (e && isKey(k) && e.canEdit(ls[r], k)) return { row: r, col: c };
    }
    return null;
  };

  const onInputKey = useCallback((e: KeyEvent) => {
    const ed = live.current.editing;
    if (!ed) return;
    const key = e.nativeEvent.key;
    const shift = Boolean(e.shiftKey ?? e.nativeEvent.shiftKey);
    if (key === 'Escape') {
      const { lines: ls, cols: cs } = live.current;
      keep(ls[ed.row], cs[ed.col].key as SheetKey, ed.before); // take back what was kept while typing
      skipBlur.current = true;
      setEditing(null);
      focusGrid();
    } else if (key === 'Enter' && !shift) {
      // Like a spreadsheet's data entry: the next cell that takes input, to the right and then down, opens for typing.
      // An unchanged cell saves nothing, so walking through a row changes nothing.
      e.preventDefault?.();
      skipBlur.current = true;
      finish(true);
      const to = nextEditable(ed.row, ed.col, 1);
      if (to && start(to.row, to.col, undefined, true)) { skipBlur.current = false; reveal(to.row, to.col); return; }
      if (to) select(to.row, to.col); // that cell is still saving: it is selected, not opened
      else if (!e.repeat) live.current.edit?.onPastEnd?.(); // the end of the table: one more row, where the table adds rows
      focusGrid();
    } else if (key === 'Enter' || key === 'Tab') {
      e.preventDefault?.();
      skipBlur.current = true;
      finish(true);
      const to = key === 'Enter' ? { row: ed.row - 1, col: ed.col } : nextEditable(ed.row, ed.col, shift ? -1 : 1);
      if (to && to.row >= 0) select(to.row, to.col);
      focusGrid();
    }
  }, [finish, select, start, reveal]);

  const onBlur = useCallback(() => {
    if (skipBlur.current) { skipBlur.current = false; return; }
    finish(true);
  }, [finish]);
  // The value is also kept where the key handlers read it, so a unit picked and confirmed in one key press is saved.
  const onType = useCallback((v: string) => {
    const { editing: ed, lines: ls, cols: cs } = live.current;
    if (ed) { live.current.editing = { ...ed, value: v }; keep(ls[ed.row], cs[ed.col].key as SheetKey, v); }
    setEditing((open) => (open ? { ...open, value: v } : open));
  }, []);
  // A click types over the cell's value (it is selected); a double click or F2 puts the cursor at its end.
  // A cell still open elsewhere is closed first (its blur normally does that): one cell is typed in at a time.
  const onPress = useCallback((row: number, col: number) => { if (live.current.editing) finish(true); if (!start(row, col, undefined, true)) { select(row, col); const l = live.current; if (l.cols[col]?.key === 'executionQty' && l.lines[row]) l.onExecution?.(l.lines[row]); } }, [start, select, finish]);
  const onDouble = useCallback((row: number, col: number) => { start(row, col); }, [start]);

  // Keys on the sheet itself (no cell being typed in): arrows move, Enter / F2 edit, typing starts a new value.
  const onGridKey = (e: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; preventDefault: () => void }) => {
    const { sel: s, editing: ed, lines: ls, cols: cs } = live.current;
    if (ed || !s) return;
    const move: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (move[e.key]) {
      e.preventDefault();
      select(Math.max(0, Math.min(ls.length - 1, s.row + move[e.key][0])), Math.max(0, Math.min(cs.length - 1, s.col + move[e.key][1])));
    } else if (e.key === 'Tab') {
      const to = nextEditable(s.row, s.col, e.shiftKey ? -1 : 1);
      if (to) { e.preventDefault(); select(to.row, to.col); } // none left: Tab leaves the sheet as usual
    } else if (e.key === 'Enter' || e.key === 'F2') {
      if (start(s.row, s.col)) e.preventDefault();
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      if (start(s.row, s.col, '')) e.preventDefault();
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (start(s.row, s.col, e.key)) e.preventDefault();
    }
  };

  // A new unit changes the quantity and the price of its line: a cell already open there, not typed in yet, follows.
  const staged = edit?.staged;
  useEffect(() => {
    const { editing: ed, lines: ls, cols: cs } = live.current;
    const line = ed ? ls[ed.row] : undefined;
    const key = ed ? cs[ed.col].key : undefined;
    const next = line && key && isKey(key) ? staged?.[line.id]?.[key] : undefined;
    if (ed && line && key && next !== undefined && ed.value === raw(line, key)) setEditing({ ...ed, value: next });
  }, [staged]);

  const focus = edit?.focus;
  useEffect(() => {
    if (!focus) return;
    const row = live.current.lines.findIndex((l) => l.id === focus.id);
    const col = live.current.cols.findIndex((c) => c.key === focus.key);
    if (row >= 0 && col >= 0) { reveal(row, col); start(row, col); }
  }, [focus, reveal, start]);

  const windowed = web && lines.length > WINDOW_FROM;
  const first = windowed ? Math.max(0, Math.floor(scrollTop / ROW_H) - 15) : 0;
  const last = windowed ? Math.min(lines.length, Math.ceil((scrollTop + viewH) / ROW_H) + 15) : lines.length;
  const selected = sel ? lines[sel.row] : undefined;
  const selState = selected && sel && isKey(cols[sel.col].key) ? cells[selected.id]?.[cols[sel.col].key] : undefined;

  // On the right of the bar: what the chosen cell was before the change, else the hint or which rows are on screen.
  const chosen = selected && sel ? cols[sel.col] : undefined;
  const was = chosen && selected && isKey(chosen.key) && edit?.staged?.[selected.id]?.[chosen.key] !== undefined ? `Was ${sheetText(selected, chosen)}` : '';
  const top = web ? Math.floor(scrollTop / ROW_H) : 0;
  const bottom = web ? Math.min(lines.length, top + Math.max(1, Math.floor((viewH - ROW_H * 2) / ROW_H))) : lines.length;
  const typedNow = editing ? editing.value : chosen && selected && isKey(chosen.key) ? edit?.staged?.[selected.id]?.[chosen.key] : undefined;
  const shownText = !chosen || !selected ? '' : typedNow ?? (chosen.kind === 'text' ? raw(selected, chosen.key) || '—' : sheetText(selected, chosen));
  const side = was || note || (lines.length ? `Rows ${top + 1} to ${bottom} of ${lines.length}` : '');

  const table = (
    <View style={styles.table}>
      <View style={[styles.sticky, web && ({ position: 'sticky', top: 0, zIndex: 2 } as unknown as ViewStyle)]}>
        <View style={styles.headRow}>
          {groups.map((g) => (
            <Text key={g.key} style={[styles.groupHead, { width: g.cols.reduce((s, c) => s + c.width, 0), backgroundColor: g.tone }]} testID={`boqg-group-${g.key}`}>{g.label}</Text>
          ))}
        </View>
        <View style={styles.headRow}>
          {cols.map((c) => <Text key={c.key} numberOfLines={1} style={[styles.th, { width: c.width }, c.kind !== 'text' && styles.right]} testID={`boqg-col-${c.key}`}>{c.label}</Text>)}
        </View>
      </View>
      {first > 0 ? <View style={{ height: first * ROW_H }} /> : null}
      {lines.slice(first, last).map((l, n) => {
        const i = first + n;
        return (
          <Row key={l.id} line={l} index={i} cols={cols} selCol={sel?.row === i ? sel.col : -1} editing={editing?.row === i ? editing : null} cells={cells[l.id]} staged={edit?.staged?.[l.id]} units={unitOptions}
            editable={editable} onPress={onPress} onDouble={onDouble} onType={onType} onKey={onInputKey} onBlur={onBlur} />
        );
      })}
      {last < lines.length ? <View style={{ height: (lines.length - last) * ROW_H }} /> : null}
    </View>
  );

  return (
    <View style={styles.wrap}>
      {/* Like a spreadsheet's formula bar: the whole text of the selected cell, and why it was not saved. */}
      <View style={styles.bar} testID="boqg-bar">
        <Text style={styles.ref}>{selected && sel ? `${cols[sel.col].label} · Sr. ${selected.serialNo}` : 'No cell selected'}</Text>
        <Text style={[styles.barText, selState?.error ? styles.barError : null]} numberOfLines={2} testID="boqg-bar-text">
          {selState?.error ? `Not saved: ${selState.error}` : selected && chosen ? shownText : edit ? 'Click a white cell to type in it. Grey cells are calculated or follow their own approval.' : 'This BOQ is read-only for you.'}
        </Text>
        <Text style={styles.side} numberOfLines={1} testID="boqg-bar-side">{side}</Text>
      </View>
      {web ? (
        <View ref={box} style={[styles.scroller, maxHeight ? ({ maxHeight } as unknown as ViewStyle) : null]} testID="boq-grouped-table" {...({ tabIndex: 0, onKeyDown: onGridKey, role: 'region', 'aria-label': 'Bill of quantities' } as object)}>{table}</View>
      ) : (
        <ScrollView horizontal testID="boq-grouped-table">{table}</ScrollView>
      )}
    </View>
  );
}

const line = '#D9DEE5';
const styles = StyleSheet.create({
  wrap: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36, paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: '#FAFBFC' },
  ref: { fontSize: 13, fontWeight: '600', color: colors.textMuted, minWidth: 150 },
  side: { fontSize: 13, color: colors.textMuted },
  barText: { flex: 1, fontSize: 13, color: colors.text },
  barError: { color: colors.danger, fontWeight: '600' },
  scroller: { ...(web ? ({ overflow: 'auto', maxHeight: 'max(300px, calc(100vh - 372px))', outlineStyle: 'none' } as unknown as ViewStyle) : {}) },
  table: { alignSelf: 'flex-start', backgroundColor: colors.surface },
  sticky: { backgroundColor: colors.surfaceAlt },
  headRow: { flexDirection: 'row', height: ROW_H },
  groupHead: { fontSize: 12, fontWeight: '700', color: colors.primaryDark, textAlign: 'center', lineHeight: ROW_H - 1, letterSpacing: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: line },
  th: { fontSize: 13, fontWeight: '600', color: colors.text, paddingHorizontal: 5, lineHeight: ROW_H - 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: line, backgroundColor: colors.surfaceAlt },
  row: { flexDirection: 'row', height: ROW_H },
  rowSelected: { backgroundColor: '#F2FAFC' },
  cell: { height: ROW_H, justifyContent: 'center', paddingHorizontal: 7, borderRightWidth: 1, borderBottomWidth: 1, borderColor: line },
  lineDone: { backgroundColor: '#E4E6EB', opacity: 0.65 },
  lineNo: { backgroundColor: '#FBE5E1' },
  calc: { backgroundColor: '#F7F8FA' },
  cellSelected: { borderWidth: 2, borderColor: colors.primary, paddingHorizontal: 6 },
  cellEditing: { borderWidth: 2, borderColor: colors.primary, paddingHorizontal: 0, backgroundColor: colors.surface },
  cellPicker: { overflow: 'visible', zIndex: 5 },
  picker: { width: '100%', height: '100%' },
  pickerInput: { width: '100%', minHeight: 0, height: '100%', borderWidth: 0, borderRadius: 0, fontSize: 13, paddingHorizontal: 6, ...(web ? ({ outlineStyle: 'none' } as object) : {}) },
  cellError: { backgroundColor: '#FEF2F2', borderColor: colors.danger, borderWidth: 2, paddingHorizontal: 6 },
  cellStaged: { backgroundColor: '#FEF9C3' },
  text: { fontSize: 13, color: colors.text },
  calcText: { color: '#475569' },
  right: { textAlign: 'right' },
  input: { flex: 1, fontSize: 13, color: colors.text, paddingHorizontal: 6, paddingVertical: 0, ...(web ? ({ outlineStyle: 'none' } as object) : {}) },
  dot: { position: 'absolute', top: 4, right: 4, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warning },
});
