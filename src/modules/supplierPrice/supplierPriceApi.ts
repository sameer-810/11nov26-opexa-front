import { api, apiBlob } from '../../shared/api/apiClient';
import type { ImportRowBase } from '../import/importApi';

export type PriceKind = 'purchase' | 'quotation' | 'confirmed';
export const KIND_LABEL: Record<string, string> = { purchase: 'Last purchase', quotation: 'Quotation', confirmed: 'Confirmed price', manual: 'Entered by purchaser' };
export const KIND_OPTIONS = [{ value: 'purchase', label: 'Purchase (paid)' }, { value: 'quotation', label: 'Quotation' }, { value: 'confirmed', label: 'Confirmed now' }];

export type SupplierPrice = {
  id: string; vendorId: string; vendorName: string | null; materialId: string; materialName: string | null; specification: string; quantity: number | null; unit: string; unitPrice: number;
  amount: number | null; taxPercent: number | null; charges: number; reference: string; priceDate: string; kind: PriceKind; source: 'import' | 'manual'; note: string; voided: boolean;
};
export type NewPrice = { vendorId: string; materialId: string; unitPrice: number; priceDate: string; quantity?: number; unit?: string; taxPercent?: number; reference?: string; kind?: PriceKind; specification?: string };
export type PriceRow = { vendorId: string; kind: PriceKind; date: string; qty: number | null; unit: string; unitPrice: number; perUnit: number | null; comparable: boolean; outdated: boolean; notes: string[]; reference: string };
export type CompareCell = {
  vendorId: string; price: number | null; landedPerUnit: number | null; kind: PriceKind; date: string; quantity: number | null; unit: string; reference: string; comparable: boolean; outdated: boolean; notes: string[];
  lastPurchaseDate: string | null; lastPurchaseQty: number | null; history: PriceRow[];
};
export type CompareRow = {
  material: { id: string; code: string; name: string; unit: string; specifications: string }; requiredQty: number | null; requisitionLineId: string | null; cells: CompareCell[];
  cheapest: { vendorId: string; price: number } | null; highest: { vendorId: string; price: number } | null; difference: number | null; differencePct: number | null;
  lastPurchase: { vendorId: string; date: string; quantity: number | null; price: number | null } | null; notComparable: number; outdated: number; missing: string[]; message: string | null;
};
export type Comparison = {
  basis: string; outdatedAfterDays: number; requisition: { id: string; number: string; projectId: string } | null; vendors: { id: string; name: string; code: string; isActive: boolean }[]; materials: CompareRow[];
  unmapped: { requisitionLineId: string; description: string; unit: string; qty: number; reason: string }[];
};

export type PlanStatus = 'draft' | 'final' | 'approved' | 'cancelled';
export const PLAN_TONE: Record<PlanStatus, 'warning' | 'info' | 'success' | 'neutral'> = { draft: 'warning', final: 'info', approved: 'success', cancelled: 'neutral' };
export const PLAN_LABEL: Record<PlanStatus, string> = { draft: 'Draft', final: 'Finalised', approved: 'Approved', cancelled: 'Cancelled' };
export type PlanLine = {
  id: string; materialId: string; description: string; specification: string; qty: number; unit: string; vendorId: string | null; vendorName: string | null; price: number | null; priceKind: string; priceDate: string | null;
  manualPrice: boolean; amount: number | null; lowestPrice: number | null; lowestVendorName: string | null; isLowest: boolean;
  alternatives: { vendorId: string; vendorName: string; price: number | null; kind: string; date: string; comparable: boolean; notes: string[] }[]; note: string; orderRef: string; orderedAt: string | null;
};
export type PurchasePlan = {
  id: string; number: string; title: string; status: PlanStatus; notes: string; projectName: string | null; requisitionId: string | null; requisitionNumber: string | null; preparedBy: string | null; createdAt: string;
  approvedBy: string | null; approvedAt: string | null; lines: PlanLine[];
  totals: { selectedAmount: number; lowestAmount: number; difference: number; unselected: number; bySupplier: { vendorId: string; vendorName: string | null; amount: number }[] };
  history: { action: string; detail: string; by: string | null; at: string }[];
};
export type PlanSummary = { id: string; number: string; title: string; status: PlanStatus; projectName: string | null; lineCount: number; selectedAmount: number; difference: number; createdAt: string };
export type PlanLineInput = { materialId: string; vendorId?: string | null; qty: number; price?: number; note?: string; requisitionLineId?: string };
export type PlanInput = { requisitionId?: string; title?: string; notes?: string; lines: PlanLineInput[] };

export type PriceImportRow = ImportRowBase & { vendor?: string; material: string; unit: string; quantity: number | null; unitPrice: number | null; taxPercent: number | null; reference: string; priceDate: string | null; kind: PriceKind | null; duplicate: boolean };
type Suggestion = { id: string; name: string; unit?: string };
export type PriceImportExtra = { duplicateCount: number; unresolved: { vendors: { key: string; name: string; suggestions: Suggestion[] }[]; materials: { key: string; name: string; unit: string; suggestions: Suggestion[] }[] } };
export type Resolutions = { vendors: Record<string, { id?: string; create?: boolean }>; materials: Record<string, { id?: string; create?: boolean }> };

const P = '/supplier-prices';
export const supplierPriceApi = {
  list: (materialId?: string) => api<SupplierPrice[]>(`${P}${materialId ? `?materialId=${materialId}` : ''}`),
  add: (body: NewPrice) => api<SupplierPrice>(P, { method: 'POST', body }),
  void: (id: string, reason: string) => api<SupplierPrice>(`${P}/${id}/void`, { method: 'POST', body: { reason } }),
  compare: (q: { materialIds?: string[]; requisitionId?: string }) => api<Comparison>(`${P}/compare?${q.requisitionId ? `requisitionId=${q.requisitionId}` : `materialIds=${(q.materialIds ?? []).join(',')}`}`),
  plans: () => api<PlanSummary[]>(`${P}/plans`),
  plan: (id: string) => api<PurchasePlan>(`${P}/plans/${id}`),
  createPlan: (body: PlanInput) => api<PurchasePlan>(`${P}/plans`, { method: 'POST', body }),
  movePlan: (id: string, action: 'finalise' | 'reopen' | 'approve' | 'cancel') => api<PurchasePlan>(`${P}/plans/${id}/${action}`, { method: 'POST', body: {} }),
  saveOrders: (id: string, lines: { lineId: string; orderRef: string }[]) => api<PurchasePlan>(`${P}/plans/${id}/orders`, { method: 'POST', body: { lines } }),
  printLink: (id: string) => api<{ url: string }>(`${P}/plans/${id}/print-link`),
  exportPlan: (id: string) => apiBlob(`${P}/plans/${id}/export`),
};

// What the purchaser sees while choosing: the same sums the server works out again when the plan is saved.
export function selectionTotals(rows: CompareRow[], chosen: Record<string, string>, qty: Record<string, number>) {
  let selected = 0; let lowest = 0; let unselected = 0;
  const bySupplier: Record<string, number> = {};
  for (const r of rows) {
    const cell = r.cells.find((c) => c.vendorId === chosen[r.material.id] && c.comparable && c.price != null);
    if (!cell || cell.price == null) { unselected += 1; continue; }
    const q = qty[r.material.id] ?? 0;
    selected += q * cell.price;
    lowest += q * Math.min(r.cheapest?.price ?? cell.price, cell.price);
    bySupplier[cell.vendorId] = (bySupplier[cell.vendorId] ?? 0) + q * cell.price;
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return { selected: round(selected), lowest: round(lowest), difference: round(selected - lowest), unselected, bySupplier };
}
