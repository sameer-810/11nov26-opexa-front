import { useCallback, useMemo, useRef, useState } from 'react';
import { parseNumber } from '../../../shared/format';
import { convertsTo, findUnit, sameUnit, useUnits } from '../../../shared/units';
import { projectApi } from '../api/projectApi';
import { projectFinanceApi, type Revision } from '../../projectFinance/projectFinanceApi';
import { variationApi } from '../../variation/variationApi';
import { useMyVariationDrafts } from './boqVariationRows';
import type { BoqItem, BoqItemInput, BoqViewLine } from '../types';
import type { SheetEdit, SheetKey } from './BoqSheet';

// 'direct': a draft BOQ, each cell is saved as it is typed. 'revise': an approved BOQ, changes are collected and sent
// together as one revision for approval. 'none': read-only (awaiting approval, or no edit rights).
export type SheetMode = 'direct' | 'revise' | 'none';
type Options = { projectId: string; mode: SheetMode; money: boolean; split: boolean; lines: BoqViewLine[]; nextSerial: string; appendOnEnter?: boolean; approved?: boolean; vary?: boolean; addItems?: boolean; userId?: string; onVariationSaved?: () => void; patchLine: (id: string, item: Partial<BoqItem>) => void; addLine: (line: BoqViewLine) => void; refresh: () => void; onRevision: (r: Revision) => void };
type Staged = Record<string, Partial<Record<SheetKey, string>>>;

const NEW = 'new-row-';
export const isDraftRow = (l: { id: string }) => l.id.startsWith(NEW);
const emptyLine = (id: string, serialNo: string, money: boolean, extra: boolean): BoqViewLine => ({
  ...(extra ? { tendered: false } : {}), id, projectId: '', serialNo, itemCode: '', description: '', unit: '', quantity: 0, ...(money ? { rate: 0, amount: 0 } : {}), remarks: '',
  variationQty: null, executedQty: 0, approvedQty: 0, billedQty: 0, overBoq: false, overBoqQty: 0,
} as BoqViewLine);
// A new row of an approved BOQ is a variation item: its quantity is typed under Variation.
const qtyOf = (l: BoqViewLine) => (l.tendered === false ? l.variationQty ?? 0 : l.quantity);
const complete = (l: BoqViewLine) => l.serialNo.trim() !== '' && l.description.trim().length >= 2 && l.unit.trim() !== '' && qtyOf(l) > 0;
const untouched = (l: BoqViewLine) => !l.description.trim() && !l.unit.trim() && !qtyOf(l);
// A line waiting for its new unit: the figures before and after, shown until it is saved.
export type UnitChange = { line: BoqViewLine; unit: string; quantity: number; rate?: number };
const value = (key: SheetKey, v: string) => (key === 'quantity' || key === 'rate' || key === 'variationQty' ? parseNumber(v) ?? 0 : v.trim());

// Everything the BOQ sheet needs to be edited: which cells take input, where a typed value goes, the rows being added
// and the revision being prepared.
export function useBoqSheetEdit({ projectId, mode, money, split, lines, nextSerial, appendOnEnter, approved = false, vary = false, addItems = false, userId, onVariationSaved, patchLine, addLine, refresh, onRevision }: Options) {
  const [drafts, setDrafts] = useState<BoqViewLine[]>([]);
  const [staged, setStaged] = useState<Staged>({});
  // Variation quantities typed on existing lines and not saved yet.
  const [varied, setVaried] = useState<Record<string, string>>({});
  const mine = useMyVariationDrafts(projectId, userId, vary);
  const savedQty = useMemo(() => new Map(mine.drafts.map((v) => [v.workOrderItemId, String(v.extraQty)])), [mine.drafts]);
  const [unitChange, setUnitChange] = useState<UnitChange | null>(null);
  const [focus, setFocus] = useState<SheetEdit['focus']>(null);
  const [selected, setSelected] = useState<BoqViewLine | null>(null);
  const count = useRef(0);
  const created = useRef(new Map<string, Promise<BoqItem>>());
  const state = useRef({ drafts, lines, unitChange });
  state.current = { drafts, lines, unitChange };

  const canEdit = useCallback((line: BoqViewLine, key: SheetKey) => {
    if (approved && isDraftRow(line)) return addItems && (key === 'serialNo' || key === 'description' || key === 'unit' || key === 'variationQty' || (key === 'rate' && money));
    if (approved && line.tendered === false) return false; // a variation item is changed from All variations
    if (key === 'variationQty') return approved && vary;
    if (mode === 'none') return false;
    if (key === 'rate' && (!money || split)) return false; // split-rate projects set supply and installation in "More fields"
    if (isDraftRow(line)) return true;
    if (mode === 'direct') return true;
    return key === 'quantity' || key === 'rate' || key === 'description' || key === 'remarks'; // approved: unit, numbers and codes are fixed
  }, [mode, money, split, approved, vary, addItems]);

  const units = useUnits();
  // The server converts the quantity and the rate; the figures shown before saving use the same factors.
  const saveUnit = useCallback(async () => {
    const change = state.current.unitChange;
    if (!change) return;
    const saved = await projectApi.updateItem(projectId, change.line.id, { unit: change.unit, convertUnit: true } as Partial<BoqItemInput>);
    patchLine(change.line.id, saved);
    setUnitChange(null);
  }, [projectId, patchLine]);
  const commit = useCallback(async (line: BoqViewLine, key: SheetKey, typed: string) => {
    if (isDraftRow(line)) {
      // The row is being created by an earlier cell: wait for it, then save this cell on the created line.
      const creating = created.current.get(line.id);
      if (creating) {
        const item = await creating;
        await projectApi.updateItem(projectId, item.id, { [key]: value(key, typed) } as Partial<BoqItemInput>);
        refresh();
        return;
      }
      const next = { ...(state.current.drafts.find((d) => d.id === line.id) ?? line), [key]: value(key, typed) } as BoqViewLine;
      // A new row is saved once it has a description, a unit and a quantity; until then it is only on this screen.
      if (mode === 'direct' && complete(next)) {
        const input: BoqItemInput = { serialNo: next.serialNo.trim(), itemCode: next.itemCode ?? '', description: next.description.trim(), unit: next.unit.trim(), quantity: next.quantity, remarks: next.remarks ?? '', ...(money && !split ? { rate: next.rate ?? 0 } : {}) };
        const creation = projectApi.addItem(projectId, input);
        created.current.set(line.id, creation);
        let item: BoqItem;
        try { item = await creation; } finally { created.current.delete(line.id); }
        // The saved line takes the new row's place at once, so typing can go on in it.
        setDrafts((d) => d.filter((x) => x.id !== line.id));
        addLine({ ...next, ...item });
        return;
      }
      setDrafts((d) => d.map((x) => (x.id === line.id ? next : x)));
      return;
    }
    if (key === 'variationQty') {
      const text = typed.trim();
      setVaried((all) => {
        const next = { ...all };
        if (!text || parseNumber(text) === parseNumber(savedQty.get(line.id) ?? '')) delete next[line.id]; else next[line.id] = text;
        return next;
      });
      return;
    }
    if (mode === 'direct' || key === 'remarks') {
      // A unit of the same category converts the quantity and rate with it (100 Sqft becomes 9.29 Sqm at the same amount):
      // both are shown first and saved with the Save button. Another change saves what is waiting before it.
      if (key === 'unit' && mode === 'direct') {
        const waiting = state.current.unitChange;
        if (waiting?.line.id === line.id && sameUnit(typed, line.unit)) { setUnitChange(null); return; }
        if (convertsTo(units, line.unit, typed)) {
          if (waiting && waiting.line.id !== line.id) await saveUnit();
          const factor = (findUnit(units, line.unit)?.factorToBase ?? 1) / (findUnit(units, typed)?.factorToBase ?? 1);
          const round = (n: number) => Number(n.toFixed(6));
          setUnitChange({ line, unit: typed, quantity: round(line.quantity * factor), ...(line.rate === undefined ? {} : { rate: round(line.rate / factor) }) });
          return;
        }
        if (waiting?.line.id === line.id) setUnitChange(null);
      } else if (state.current.unitChange?.line.id === line.id) await saveUnit();
      const saved = await projectApi.updateItem(projectId, line.id, { [key]: value(key, typed) } as Partial<BoqItemInput>);
      patchLine(line.id, saved);
      return;
    }
    // Approved BOQ: keep the change for the revision; typing the approved value again takes it out.
    setStaged((all) => {
      const row = { ...all[line.id] };
      if (String(value(key, typed)) === String(line[key] ?? '')) delete row[key]; else row[key] = typed.trim();
      const next = { ...all };
      if (Object.keys(row).length) next[line.id] = row; else delete next[line.id];
      return next;
    });
  }, [mode, money, split, projectId, patchLine, addLine, refresh, units, saveUnit, savedQty]);

  const addRow = useCallback(() => {
    count.current += 1;
    // After the highest number on screen, so removing a new row never gives the next one a number in use.
    const typed = state.current.drafts.map((d) => Number(d.serialNo) + 1).filter(Number.isInteger);
    const serial = /^\d+$/.test(nextSerial) ? String(Math.max(Number(nextSerial), ...typed)) : nextSerial;
    const row = emptyLine(`${NEW}${count.current}`, serial, money, approved);
    setDrafts((d) => [...d, row]);
    setFocus({ id: row.id, key: 'description', nonce: count.current });
  }, [nextSerial, money, approved]);
  const dropRow = useCallback((id: string) => setDrafts((d) => d.filter((x) => x.id !== id)), []);
  const discard = useCallback(() => { setStaged({}); setVaried({}); setDrafts([]); setUnitChange(null); }, []);

  const pendingDrafts = drafts.filter((d) => !complete(d)).length;
  const variationCount = Object.keys(varied).length + (approved ? drafts.filter((d) => !untouched(d)).length : 0);
  const changeCount = Object.keys(staged).length + variationCount;
  // A row that is started but not complete holds the save back, so nothing typed is left out silently.
  const unfinished = approved && drafts.some((d) => !untouched(d) && !complete(d));

  // Saves what was collected on an approved BOQ: variation quantities (as drafts, sent from Variations below), new
  // variation items (the additional-work approval) and changed tender cells (one BOQ revision). Each part that is saved
  // leaves the screen at once, so pressing again after an error never saves it twice.
  const submitRevision = useCallback(async (reason: string) => {
    const why = reason.trim();
    let saved = 0;
    try {
      for (const [lineId, typed] of Object.entries(varied)) {
        const extraQty = parseNumber(typed) ?? 0;
        const draft = mine.drafts.find((v) => v.workOrderItemId === lineId);
        if (draft) await variationApi.revise(projectId, draft.id, { extraQty, reason: why });
        else await variationApi.create(projectId, { workOrderItemId: lineId, extraQty, reason: why });
        saved += 1;
        setVaried((all) => { const next = { ...all }; delete next[lineId]; return next; });
      }
      for (const d of approved ? state.current.drafts.filter(complete) : []) {
        await projectFinanceApi.addWork(projectId, { serialNo: d.serialNo.trim(), description: d.description.trim(), unit: d.unit.trim(), quantity: d.variationQty ?? 0, rate: d.rate ?? 0, reason: why });
        saved += 1;
        setDrafts((all) => all.filter((x) => x.id !== d.id));
      }
      const updates = Object.entries(staged).map(([id, s]) => ({
        action: 'update' as const, workOrderItemId: id,
        ...(s.quantity !== undefined ? { quantity: parseNumber(s.quantity) ?? 0 } : {}),
        ...(s.rate !== undefined ? { rate: parseNumber(s.rate) ?? 0 } : {}),
        ...(s.description !== undefined ? { description: s.description } : {}),
      }));
      const rev = updates.length ? await projectFinanceApi.revise(projectId, { reason: why, changes: updates }) : null;
      discard();
      if (rev) onRevision(rev);
    } finally {
      if (vary) await mine.reload();
      if (saved) onVariationSaved?.();
    }
  }, [varied, staged, approved, vary, mine, projectId, discard, onRevision, onVariationSaved]);

  // A draft BOQ line needs a quantity above 0 (an approved one may be revised down to 0).
  const check = useCallback((line: BoqViewLine, key: SheetKey, typed: string) => {
    if (key === 'quantity' && mode === 'direct' && !((parseNumber(typed) ?? 0) > 0)) return 'Quantity must be more than 0';
    if (key === 'variationQty' && typed.trim()) {
      const n = parseNumber(typed);
      if (isDraftRow(line)) return n !== null && n > 0 ? '' : 'Quantity must be more than 0';
      if (n === null || n === 0) return 'Enter a number other than 0: plus to add, minus to reduce';
    }
    // A unit comes from the central catalogue; the one already on the line stays valid.
    if (key === 'unit' && typed.trim() && units.length && !findUnit(units, typed) && !sameUnit(typed, line.unit ?? '')) return 'Pick a unit from the unit list (Unit management)';
    return '';
  }, [mode, units]);
  // What the sheet shows in yellow: the changes of a revision, or the line waiting for its new unit.
  const shown: Staged = useMemo(() => {
    const all: Staged = { ...staged };
    if (vary) for (const [id, q] of [...savedQty, ...Object.entries(varied)]) all[id] = { ...all[id], variationQty: q };
    if (unitChange) all[unitChange.line.id] = { unit: unitChange.unit, quantity: String(unitChange.quantity), ...(unitChange.rate === undefined ? {} : { rate: String(unitChange.rate) }) };
    return all;
  }, [staged, unitChange, vary, savedQty, varied]);
  const edit: SheetEdit | undefined = useMemo(() => (mode === 'none' && !vary && !addItems ? undefined : { canEdit, commit: (line, key, typed) => commit(line, key, key === 'unit' ? findUnit(units, typed)?.code ?? typed : typed), check, staged: shown, focus, onSelect: setSelected, onPastEnd: appendOnEnter ? addRow : undefined }), [mode, vary, addItems, canEdit, commit, check, shown, focus, units, appendOnEnter, addRow]);
  return { unitChange, saveUnit, dropUnit: () => setUnitChange(null), edit, drafts, addRow, dropRow, discard, selected, setSelected, changeCount, variationCount, unfinished, pendingDrafts, submitRevision };
}
