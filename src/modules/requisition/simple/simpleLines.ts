import { parseNumber } from '../../../shared/format';
import { isTaken, productOf, type Product } from '../components/mrLines';
import type { BalanceRow, NewRequisition, NewRequisitionLine } from '../types';

// One material in the Simple Mode request. The employee only sees name, quantity, unit and two optional notes;
// `kind` decides which of the server's line types it becomes (same rules as the full form):
//  boq     - an item of the project's work list (BOQ): BOQ balance and variation checks apply on the server
//  extra   - material needed for a work-list item but not listed in it: { workOrderItemId, materialId, billable: false }
//  catalog - a material from the material list, outside the BOQ: { materialId }
//  new     - a material the employee added; it waits for the purchaser to check it: { materialId }
export type SimpleLine = {
  key: string;
  kind: 'boq' | 'extra' | 'catalog' | 'new';
  name: string;
  unit: string;
  qty: string;
  details: string; // description / specification
  remark: string; // for "extra": the reason it is needed
  workOrderItemId?: string;
  materialId?: string;
  forItem?: string; // "extra": the work-list item it is for
};

export const keyOf = (l: Pick<SimpleLine, 'kind' | 'workOrderItemId' | 'materialId'>) => `${l.kind === 'boq' ? 'boq' : l.kind === 'extra' ? `x-${l.workOrderItemId}` : 'm'}-${l.kind === 'boq' ? l.workOrderItemId : l.materialId}`;

// Same identity rules as the full table: a material is in the list once.
const product = (l: SimpleLine, rows: BalanceRow[]) => productOf(l.kind === 'boq' ? 'boq' : l.kind === 'extra' ? 'package' : 'extra', l.workOrderItemId, l.materialId, l.unit, rows);
export const takenBy = (lines: SimpleLine[], rows: BalanceRow[]): Product[] => lines.map((l) => product(l, rows));
export const inList = (l: SimpleLine, lines: SimpleLine[], rows: BalanceRow[]) => lines.some((x) => x.key === l.key) || isTaken(takenBy(lines, rows), product(l, rows));

// Work-list lines (and material for them) first, Non-BOQ material last.
export const isNonBoq = (l: SimpleLine) => l.kind === 'catalog' || l.kind === 'new';
export const orderLines = (lines: SimpleLine[]) => [...lines.filter((l) => !isNonBoq(l)), ...lines.filter(isNonBoq)];

export const qtyOf = (l: SimpleLine) => parseNumber(l.qty) ?? 0;

// Work-list lines asking for more than the BOQ balance left. The server makes the final decision
// (it also counts approved variations) and answers OVER_BOQ if a reason is missing.
export function overBalance(lines: SimpleLine[], rows: BalanceRow[]): SimpleLine[] {
  return lines.filter((l) => {
    if (l.kind !== 'boq') return false;
    const row = rows.find((r) => r.workOrderItemId === l.workOrderItemId);
    return row ? qtyOf(l) > Math.max(row.balance, 0) : false;
  });
}

const trimmed = (key: 'specification' | 'remark', v: string) => (v.trim() ? { [key]: v.trim() } : {});

// The request body for POST /projects/:id/requisitions. `reason` goes on work-list lines only: the server
// keeps it as the reason for any quantity above the BOQ (it raises the variation for the manager).
export function requestBody(input: { lines: SimpleLine[]; address: string; neededBy: string; note: string; reason?: string }): NewRequisition {
  const lines: NewRequisitionLine[] = input.lines.filter((l) => qtyOf(l) > 0).map((l) => {
    const common = { qty: qtyOf(l), ...trimmed('specification', l.details), ...trimmed('remark', l.remark) };
    if (l.kind === 'boq') return { workOrderItemId: l.workOrderItemId, ...common, ...(input.reason ? { reason: input.reason } : {}) };
    if (l.kind === 'extra') return { workOrderItemId: l.workOrderItemId, materialId: l.materialId, billable: false, ...common };
    return { materialId: l.materialId, ...common };
  });
  return {
    lines,
    deliveryAddress: input.address.trim(),
    remarks: input.note.trim(),
    ...(input.neededBy ? { neededBy: input.neededBy } : {}),
  };
}

// Quick choices for the required date, as YYYY-MM-DD in local time.
export function dateIn(days: number, from = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
