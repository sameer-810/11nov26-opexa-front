import { useCallback, useMemo, useRef, useState } from 'react';
import { ApiError, type FieldError } from '../../../shared/api/apiClient';
import { parseNumber } from '../../../shared/format';
import { convertsTo, findUnit, sameUnit, useUnits } from '../../../shared/units';
import { projectApi } from '../api/projectApi';
import { projectFinanceApi, type Revision } from '../../projectFinance/projectFinanceApi';
import { variationApi } from '../../variation/variationApi';
import type { BoqItem, BoqItemInput, BoqViewLine } from '../types';
import type { SheetEdit, SheetKey } from './BoqSheet';

// 'direct': a draft BOQ, each cell is saved as it is typed. 'revise': an approved BOQ, changes are collected and sent
// together as one revision for approval. 'none': read-only (awaiting approval, or no edit rights).
export type SheetMode = 'direct' | 'revise' | 'none';
// boqId: the BOQ on screen. addendum: its changes go to its own revisions (the tender BOQ's to the project's).
type Options = { projectId: string; boqId: string; addendum?: boolean; mode: SheetMode; money: boolean; split: boolean; lines: BoqViewLine[]; nextSerial: string; appendOnEnter?: boolean; approved?: boolean; vary?: boolean; addItems?: boolean; onVariationSaved?: (approved: boolean) => void; patchLine: (id: string, item: Partial<BoqItem>) => void; addLine: (line: BoqViewLine) => void; refresh: () => void; onRevision: (r?: Revision) => void };
type Staged = Record<string, Partial<Record<SheetKey, string>>>;

const NEW = 'new-row-';
export const isDraftRow = (l: { id: string }) => l.id.startsWith(NEW);
const emptyLine = (id: string, serialNo: string, money: boolean, extra: boolean): BoqViewLine => ({
  ...(extra ? { tendered: false } : {}), id, projectId: '', serialNo, itemCode: '', description: '', unit: '', quantity: 0, ...(money ? { rate: 0, amount: 0 } : {}), remarks: '', specification: '',
  variationQty: null, executedQty: 0, approvedQty: 0, billedQty: 0, overBoq: false, overBoqQty: 0,
} as BoqViewLine);
// A new row of an approved BOQ is a variation item: its quantity is typed under Variation.
const qtyOf = (l: BoqViewLine) => (l.tendered === false ? l.variationQty ?? 0 : l.quantity);
const complete = (l: BoqViewLine) => l.serialNo.trim() !== '' && l.description.trim().length >= 2 && l.unit.trim() !== '' && qtyOf(l) > 0;
const untouched = (l: BoqViewLine) => !l.description.trim() && !l.unit.trim() && !qtyOf(l);
// A line waiting for its new unit: the figures before and after, shown until it is saved.
export type UnitChange = { line: BoqViewLine; unit: string; quantity: number; rate?: number; supplyRate?: number; installationRate?: number };
const NUMERIC: SheetKey[] = ['quantity', 'rate', 'supplyRate', 'installationRate', 'variationQty'];
const value = (key: SheetKey, v: string) => (NUMERIC.includes(key) ? parseNumber(v) ?? 0 : v.trim());

// A new total for a line: saved as a draft and sent. One already sent, or sent back, is changed through its own endpoint.
async function sendTotal(projectId: string, workOrderItemId: string, revisedQty: number, reason: string) {
  const body = { workOrderItemId, revisedQty, reason };
  try {
    const v = await variationApi.create(projectId, body);
    return (v.status === 'draft' ? await variationApi.submit(projectId, v.id) : v).status; // 'cancelled': the approved total was typed again
  } catch (e) {
    const open = e instanceof ApiError && e.code === 'VARIATION_OPEN' ? (e.details[0] as (FieldError & { variationId?: string; status?: string }) | undefined) : undefined;
    if (!open?.variationId) throw e;
    const change = { revisedQty, reason };
    if (open.status === 'sent_back') return ((await projectApi.resubmitVariation(projectId, open.variationId, change)) as { status?: string } | undefined)?.status;
    return (await variationApi.revise(projectId, open.variationId, change))?.status;
  }
}

// Everything the BOQ sheet needs to be edited: which cells take input, where a typed value goes, the rows being added
// and the revision being prepared.
export function useBoqSheetEdit({ projectId, boqId, addendum = false, mode, money, split, lines, nextSerial, appendOnEnter, approved = false, vary = false, addItems = false, onVariationSaved, patchLine, addLine, refresh, onRevision }: Options) {
  const [drafts, setDrafts] = useState<BoqViewLine[]>([]);
  const [staged, setStaged] = useState<Staged>({});
  // Variation quantities typed on existing lines and not saved yet.
  const [varied, setVaried] = useState<Record<string, string>>({});
  // Variation remarks typed on existing lines: the reason their variation is sent with.
  const [remarked, setRemarked] = useState<Record<string, string>>({});
  const [unitChange, setUnitChange] = useState<UnitChange | null>(null);
  const [focus, setFocus] = useState<SheetEdit['focus']>(null);
  const [selected, setSelected] = useState<BoqViewLine | null>(null);
  const count = useRef(0);
  const created = useRef(new Map<string, Promise<BoqItem>>());
  const state = useRef({ drafts, lines, unitChange });
  state.current = { drafts, lines, unitChange };

  const canEdit = useCallback((line: BoqViewLine, key: SheetKey) => {
    // Split-rate BOQs type supply and installation rates; SITC BOQs one unit price.
    const isRate = key === 'rate' || key === 'supplyRate' || key === 'installationRate';
    if (isRate && (!money || (key === 'rate') === split)) return false;
    if (approved && isDraftRow(line)) return addItems && (key === 'serialNo' || key === 'description' || key === 'unit' || key === 'variationQty' || isRate);
    if (approved && line.tendered === false) return false; // a variation item is changed from All variations
    if (key === 'variationQty' || key === 'variationRemark') return approved && vary;
    if (mode === 'none') return false;
    if (isDraftRow(line)) return true;
    if (mode === 'direct') return true;
    return key === 'quantity' || isRate || key === 'description' || key === 'remarks'; // approved: unit, numbers and codes are fixed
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
      if (key === 'supplyRate' || key === 'installationRate') next.rate = (next.supplyRate ?? 0) + (next.installationRate ?? 0);
      // A new row is saved once it has a description, a unit and a quantity; until then it is only on this screen.
      if (mode === 'direct' && complete(next)) {
        const input: BoqItemInput = { boqId, serialNo: next.serialNo.trim(), itemCode: next.itemCode ?? '', description: next.description.trim(), unit: next.unit.trim(), quantity: next.quantity, remarks: next.remarks ?? '', specification: next.specification ?? '', ...(money && !split ? { rate: next.rate ?? 0 } : {}) };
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
    if (key === 'variationQty' || key === 'variationRemark') {
      const text = typed.trim();
      // What the cell already shows is not a change (the tender quantity of a line with no variation is one).
      const same = key === 'variationQty' ? parseNumber(text) === line.variationQty : Boolean(line.pendingStatus) && text === line.pendingRemark;
      (key === 'variationQty' ? setVaried : setRemarked)((all) => {
        const next = { ...all };
        if (!text || same) delete next[line.id]; else next[line.id] = text;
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
          const per = (n: number | null | undefined) => (n === null || n === undefined ? undefined : round(n / factor));
          setUnitChange({ line, unit: typed, quantity: round(line.quantity * factor), rate: per(line.rate), supplyRate: per(line.supplyRate), installationRate: per(line.installationRate) });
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
  }, [mode, money, split, projectId, boqId, patchLine, addLine, refresh, units, saveUnit]);

  const addRow = useCallback(() => {
    count.current += 1;
    // After the highest number on screen, so removing a new row never gives the next one a number in use.
    // The number at the end counts up: "7", or "002.3" on an addendum.
    const [, head, tail] = /^(.*?)(\d+)$/.exec(nextSerial) ?? [];
    const typed = state.current.drafts.filter((d) => d.serialNo.startsWith(head ?? '')).map((d) => Number(d.serialNo.slice(head?.length ?? 0)) + 1).filter(Number.isInteger);
    const serial = tail ? `${head}${Math.max(Number(tail), ...typed)}` : nextSerial;
    const row = { ...emptyLine(`${NEW}${count.current}`, serial, money, approved), ...(money && split ? { supplyRate: 0, installationRate: 0 } : {}) };
    setDrafts((d) => [...d, row]);
    setFocus({ id: row.id, key: 'description', nonce: count.current });
  }, [nextSerial, money, split, approved]);
  const dropRow = useCallback((id: string) => setDrafts((d) => d.filter((x) => x.id !== id)), []);
  const discard = useCallback(() => { setStaged({}); setVaried({}); setRemarked({}); setDrafts([]); setUnitChange(null); }, []);

  const pendingDrafts = drafts.filter((d) => !complete(d)).length;
  // A line with a new total, a remark or both is one change.
  const variationCount = new Set([...Object.keys(varied), ...Object.keys(remarked)]).size + (approved ? drafts.filter((d) => !untouched(d)).length : 0);
  const changeCount = Object.keys(staged).length + variationCount;
  // A row that is started but not complete holds the save back, so nothing typed is left out silently.
  const unfinished = approved && drafts.some((d) => !untouched(d) && !complete(d));

  // Sends what was collected on an approved BOQ: new total quantities (variations), new variation items (the
  // additional-work approval) and changed tender cells (one BOQ revision). Each part that is sent leaves the screen at
  // once, so pressing again after an error never sends it twice.
  const submitRevision = useCallback(async (reason: string) => {
    const why = reason.trim();
    let saved = 0;
    let approvedNow = true;
    try {
      for (const lineId of new Set([...Object.keys(varied), ...Object.keys(remarked)])) {
        // A remark alone goes with the total the line has now.
        const line = state.current.lines.find((l) => l.id === lineId);
        const total = varied[lineId] !== undefined ? parseNumber(varied[lineId]) : line?.pendingStatus ? line.pendingRevisedQty : line?.revisedQty ?? line?.quantity;
        if ((await sendTotal(projectId, lineId, total ?? 0, remarked[lineId] ?? why)) !== 'approved') approvedNow = false;
        saved += 1;
        const drop = (all: Record<string, string>) => { const next = { ...all }; delete next[lineId]; return next; };
        setVaried(drop);
        setRemarked(drop);
      }
      for (const d of approved ? state.current.drafts.filter(complete) : []) {
        // Without price access the server ignores the rate and proposes the line unpriced.
        const rates = money && split ? { supplyRate: d.supplyRate ?? 0, installationRate: d.installationRate ?? 0 } : { rate: d.rate ?? 0 };
        await projectFinanceApi.addWork(projectId, { boqId, serialNo: d.serialNo.trim(), description: d.description.trim(), unit: d.unit.trim(), quantity: d.variationQty ?? 0, ...rates, reason: why });
        saved += 1;
        approvedNow = false; // additional work returns no status here
        setDrafts((all) => all.filter((x) => x.id !== d.id));
      }
      const updates = Object.entries(staged).map(([id, s]) => ({
        action: 'update' as const, workOrderItemId: id,
        ...(s.quantity !== undefined ? { quantity: parseNumber(s.quantity) ?? 0 } : {}),
        ...(s.rate !== undefined ? { rate: parseNumber(s.rate) ?? 0 } : {}),
        ...(s.supplyRate !== undefined ? { supplyRate: parseNumber(s.supplyRate) ?? 0 } : {}),
        ...(s.installationRate !== undefined ? { installationRate: parseNumber(s.installationRate) ?? 0 } : {}),
        ...(s.description !== undefined ? { description: s.description } : {}),
      }));
      let rev: Revision | undefined;
      if (updates.length && addendum) await projectFinanceApi.reviseBoq(projectId, boqId, { reason: why, changes: updates });
      else if (updates.length) rev = await projectFinanceApi.revise(projectId, { reason: why, changes: updates });
      discard();
      if (updates.length) onRevision(rev);
    } finally {
      if (saved) onVariationSaved?.(approvedNow);
    }
  }, [varied, remarked, staged, approved, money, split, addendum, projectId, boqId, discard, onRevision, onVariationSaved]);

  // A draft BOQ line needs a quantity above 0 (an approved one may be revised down to 0).
  const check = useCallback((line: BoqViewLine, key: SheetKey, typed: string) => {
    if (key === 'quantity' && mode === 'direct' && !((parseNumber(typed) ?? 0) > 0)) return 'Quantity must be more than 0';
    if (key === 'variationQty' && typed.trim()) {
      const n = parseNumber(typed);
      if (isDraftRow(line)) return n !== null && n > 0 ? '' : 'Quantity must be more than 0';
      if (n === null || n === undefined || Number.isNaN(n) || n < 0) return 'Enter the new total quantity, 0 or more';
    }
    if (key === 'variationRemark' && typed.trim() && typed.trim().length < 5) return 'Enter a remark of at least 5 characters';
    // A unit comes from the central catalogue; the one already on the line stays valid.
    if (key === 'unit' && typed.trim() && units.length && !findUnit(units, typed) && !sameUnit(typed, line.unit ?? '')) return 'Pick a unit from the unit list (Unit management)';
    return '';
  }, [mode, units]);
  // What the sheet shows in yellow: the changes of a revision, or the line waiting for its new unit.
  const shown: Staged = useMemo(() => {
    const all: Staged = { ...staged };
    for (const [id, q] of Object.entries(varied)) all[id] = { ...all[id], variationQty: q };
    for (const [id, r] of Object.entries(remarked)) all[id] = { ...all[id], variationRemark: r };
    if (unitChange) {
      const { line, unit, quantity, rate, supplyRate, installationRate } = unitChange;
      const rates = Object.entries({ rate, supplyRate, installationRate }).filter(([, n]) => n !== undefined).map(([k, n]) => [k, String(n)]);
      all[line.id] = { unit, quantity: String(quantity), ...Object.fromEntries(rates) };
    }
    return all;
  }, [staged, unitChange, varied, remarked]);
  const edit: SheetEdit | undefined = useMemo(() => (mode === 'none' && !vary && !addItems ? undefined : { canEdit, commit: (line, key, typed) => commit(line, key, key === 'unit' ? findUnit(units, typed)?.code ?? typed : typed), check, staged: shown, focus, onSelect: setSelected, onPastEnd: appendOnEnter ? addRow : undefined }), [mode, vary, addItems, canEdit, commit, check, shown, focus, units, appendOnEnter, addRow]);
  return { unitChange, saveUnit, dropUnit: () => setUnitChange(null), edit, drafts, addRow, dropRow, discard, selected, setSelected, changeCount, variationCount, unfinished, pendingDrafts, submitRevision };
}
