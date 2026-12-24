import { useRef } from 'react';

// Excel-style Enter for editable tables. A table registers each input it shows under (row, column); Enter then moves
// to the next registered input, left to right and then down. Cells that are hidden, calculated or read-only are simply
// not registered (or are skipped when the input itself is disabled), so every table keeps its own column order.
// Past the last cell the table's own "add a row" is called once, and the first input of the new row takes the focus
// as soon as it is drawn. Moving never writes a value: only the focus changes.
type CellNode = { focus?: () => void; disabled?: boolean; readOnly?: boolean };
export type NavKeyEvent = { nativeEvent: { key: string; shiftKey?: boolean }; shiftKey?: boolean; repeat?: boolean; preventDefault?: () => void };

const WAIT_MS = 1000; // a row that was asked for but never drawn stops blocking Enter after this

export function useEnterNav(appendRow?: () => void) {
  const cells = useRef(new Map<number, Map<number, CellNode>>());
  const waiting = useRef<{ after: number; at: number } | null>(null);
  const handled = useRef(0);
  const append = useRef(appendRow);
  append.current = appendRow;

  const usable = (n: CellNode | undefined) => Boolean(n && !n.disabled && !n.readOnly);
  // Every registered cell that takes input, in reading order.
  const order = () => [...cells.current.keys()].sort((a, b) => a - b)
    .flatMap((r) => [...(cells.current.get(r) as Map<number, CellNode>).keys()].sort((a, b) => a - b).map((c) => [r, c] as const))
    .filter(([r, c]) => usable(cells.current.get(r)?.get(c)));

  const ref = (row: number, col: number) => (node: unknown) => {
    const at = cells.current.get(row) ?? new Map<number, CellNode>();
    if (!node) { at.delete(col); if (!at.size) cells.current.delete(row); return; }
    at.set(col, node as CellNode);
    cells.current.set(row, at);
    // The row Enter asked for has been drawn: its first input takes the focus.
    if (waiting.current && row > waiting.current.after && usable(node as CellNode)) { waiting.current = null; (node as CellNode).focus?.(); }
  };

  const focus = (row: number, col: number) => { cells.current.get(row)?.get(col)?.focus?.(); };

  // Moves one cell forward (or back). Returns false when there was nowhere to go and no row was added.
  const move = (row: number, col: number, back = false, mayAppend = true) => {
    const all = order();
    const to = back
      ? [...all].reverse().find(([r, c]) => r < row || (r === row && c < col))
      : all.find(([r, c]) => r > row || (r === row && c > col));
    if (to) { focus(to[0], to[1]); return true; }
    if (back || !mayAppend || !append.current) return false;
    if (waiting.current && Date.now() - waiting.current.at < WAIT_MS) return true; // the row is already on its way
    waiting.current = { after: row, at: Date.now() };
    append.current();
    return true;
  };

  // Enter in a cell. Shift+Enter is left alone (a new line in a multi-line cell); a held key never adds rows.
  const onEnter = (row: number, col: number, e: NavKeyEvent) => {
    if (e.nativeEvent.key !== 'Enter' || (e.shiftKey ?? e.nativeEvent.shiftKey)) return;
    e.preventDefault?.(); // no form submit, no new line, and the browser's own submit handling is skipped
    handled.current = Date.now();
    move(row, col, false, !e.repeat);
  };

  // Props for a plain text input of the table. Phones without a key event still get the move from the keyboard's
  // return key (onSubmitEditing); where both fire, the second one is ignored.
  const cell = (row: number, col: number) => ({
    ref: ref(row, col),
    onKeyPress: (e: unknown) => onEnter(row, col, e as NavKeyEvent),
    onSubmitEditing: () => { if (Date.now() - handled.current > 150) { handled.current = Date.now(); move(row, col); } },
    submitBehavior: 'submit' as const,
  });

  return { cell, ref, move, focus, onEnter };
}
