import { parseNumber } from '../../../shared/format';
import type { PickedFile } from '../api/requisitionApi';
import type { BalanceRow, NewRequisitionLine, RequisitionLine } from '../types';
import { makeRemarkOf } from './MakeRemarkFields';

// One row of the request table.
//  boq     - a BOQ item
//  package - material bought against a BOQ item but not listed in it (never billed, unless through extra work)
//  extra   - Non-BOQ material from the master; always at the bottom
export type MrRowKind = 'boq' | 'package' | 'extra';
export type MrGridRow = {
  key: string; kind: MrRowKind; boqId: string; workOrderItemId: string; make: string; qty: string; remark: string; specification: string; images: PickedFile[];
  materialId: string; label: string; unit: string; isNew: boolean; extraWorkItemId?: string; // package / extra rows
};

export const newMrGridRow = (kind: MrRowKind = 'boq'): MrGridRow => ({
  key: `row-${Date.now()}-${Math.random().toString(36).slice(2)}`, kind, boqId: '', workOrderItemId: '', make: '', qty: '', remark: '', specification: '', images: [], materialId: '', label: '', unit: '', isNew: false,
});

// BOQ-linked rows first, Non-BOQ rows last; the order inside each group stays.
export const nonBoqLast = <T,>(rows: T[], isNonBoq: (r: T) => boolean) => [...rows.filter((r) => !isNonBoq(r)), ...rows.filter(isNonBoq)];
export const orderRows = (rows: MrGridRow[]) => nonBoqLast(rows, (r) => r.kind === 'extra');

// What a chosen line stands for; the same rules as the server (opexa-backend requisition/lineIdentity.js): the BOQ item,
// else the material (the line's own, or the one its BOQ item is stocked as) in the same unit and, between two BOQ
// items, the same specification. Never the description.
export type Product = { boqItemId: string; materialId: string; unit: string; spec: string };
const norm = (s?: string | null) => (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

export function productOf(kind: MrRowKind, workOrderItemId: string | undefined, materialId: string | null | undefined, unit: string | undefined, items: BalanceRow[] = []): Product {
  const item = kind === 'boq' ? items.find((i) => i.workOrderItemId === workOrderItemId) : undefined;
  return { boqItemId: kind === 'boq' ? workOrderItemId ?? '' : '', materialId: (kind === 'boq' ? item?.materialId : materialId) ?? '', unit: norm(item?.unit ?? unit), spec: norm(item?.specification) };
}
export const materialProduct = (m: { id: string; unit: string }): Product => productOf('extra', undefined, m.id, m.unit);
export const productOfRow = (r: MrGridRow, items: BalanceRow[]) => productOf(r.kind, r.workOrderItemId, r.materialId, r.unit, items);

export const sameProduct = (a: Product, b: Product) => Boolean(
  (a.boqItemId && a.boqItemId === b.boqItemId)
  || (a.materialId && a.materialId === b.materialId && a.unit === b.unit && (!a.spec || !b.spec || a.spec === b.spec)),
);
export const isTaken = (taken: Product[], p: Product) => taken.some((t) => sameProduct(t, p));

// Everything the other rows have taken.
export const takenByOthers = (rows: MrGridRow[], key: string, items: BalanceRow[]) => rows.filter((r) => r.key !== key).map((r) => productOfRow(r, items));

// The first other row holding the same material, as its row number (0: none). The server refuses duplicates.
export function sameItemRow(rows: MrGridRow[], index: number, items: BalanceRow[] = []) {
  const mine = productOfRow(rows[index], items);
  return rows.findIndex((r, i) => i !== index && sameProduct(productOfRow(r, items), mine)) + 1;
}

export const rowQty = (r: MrGridRow) => parseNumber(r.qty) ?? 0;

// A row that is ready to be sent: it names something and asks for a quantity.
export const isSendable = (r: MrGridRow) => rowQty(r) > 0 && (r.kind === 'boq' ? Boolean(r.workOrderItemId) : Boolean(r.materialId) && (r.kind === 'extra' || Boolean(r.workOrderItemId)));

// A package / Non-BOQ row the person started but did not finish: it would be lost without a word.
export const isUnfinished = (r: MrGridRow) => r.kind !== 'boq' && !isSendable(r) && (rowQty(r) > 0 && (!r.materialId || (r.kind === 'package' && !r.workOrderItemId)) || (!r.materialId && r.label.trim() !== ''));

// The lines of the request body, in table order.
export function requestLines(rows: MrGridRow[], reason?: string): NewRequisitionLine[] {
  return orderRows(rows).filter(isSendable).map((r) => {
    const qty = rowQty(r);
    const specification = r.specification.trim() ? { specification: r.specification.trim() } : {};
    if (r.kind === 'boq') return { workOrderItemId: r.workOrderItemId, qty, ...specification, ...makeRemarkOf(r), ...(reason ? { reason } : {}) };
    if (r.kind === 'package') return { workOrderItemId: r.workOrderItemId, materialId: r.materialId, billable: false, qty, ...(r.extraWorkItemId ? { extraWorkItemId: r.extraWorkItemId } : {}), ...makeRemarkOf(r) };
    return { materialId: r.materialId, qty, ...specification, ...makeRemarkOf(r) };
  });
}

// A saved draft or sent-back request, back in the table (line ids are the row keys).
export function rowsFromLines(lines: RequisitionLine[]): MrGridRow[] {
  return orderRows(lines.flatMap((l) => {
    const kind: MrRowKind | null = l.workOrderItemId ? (l.billable !== false ? 'boq' : l.materialId ? 'package' : null) : l.materialId ? 'extra' : null;
    if (!kind) return [];
    return [{
      ...newMrGridRow(kind), key: l.id, boqId: l.boqId ?? '', workOrderItemId: l.workOrderItemId ?? '', qty: String(l.qtyRequested), specification: l.specification ?? '', make: l.make ?? '', remark: l.remark ?? '',
      ...(kind === 'boq' ? {} : { materialId: l.materialId as string, label: l.description, unit: l.unit, isNew: Boolean(l.newMaterial), extraWorkItemId: l.extraWorkItemId ?? undefined }),
    }];
  }));
}
