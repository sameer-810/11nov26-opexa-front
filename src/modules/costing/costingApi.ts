import { api, apiBlob } from '../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../requisition/api/requisitionApi';
import type { Attachment } from '../requisition/types';

export type CostItem = { workOrderItemId: string; serialNo: string; description: string; unit: string; boqQty: number; boqRate: number; avgCost: number; marginPerUnit: number; lossItem: boolean; netQty: number; materialCost: number; installed: number; installedValue: number };
export type Expense = { id: string; date: string; category: string; amount: number; note: string; billNo: string; number?: string | null; voucher?: boolean };
// Phase 6: local purchases in project cost (received = counted in material cost; approved = committed).
export type LpCostRow = { id: string; number: string; status: string; description: string; serialNo: string | null; siteName: string | null; qty: number; unit: string; rate: number; amount: number; vendorName: string; billNo: string; purchaseDate: string; paymentStatus: string; documents: number; inBoq: boolean };
export type LpCosting = { counted: number; countedBoq: number; countedNonBoq: number; committed: number; pendingApproval: number; unpaid: number; count: number; rows?: LpCostRow[] };
export type Cost = {
  project: { id: string; code: string; name: string; clientName: string; status: string };
  contractValue: number; billed: number; installedValue: number; materialCost: number; labourCost: number; otherCost: number; totalCost: number;
  marginOnBilled: number; marginOnBilledPct: number; marginOnWorkDone: number; marginOnWorkDonePct: number; lossItems: number; peopleWithoutRate: number;
  items?: CostItem[]; labour?: { userId: string; name: string; hours: number; cost: number; hasRate: boolean }[]; expenses?: Expense[];
  expenseByCategory?: { category: string; amount: number }[];
  localPurchases?: LpCosting;
};

export const costingApi = {
  summary: () => api<Cost[]>('/costing/projects'),
  detail: (id: string) => api<Cost>(`/costing/projects/${id}`),
  addExpense: (id: string, body: { date: string; category: string; amount: number; note?: string; billNo?: string }) => api<Cost>(`/costing/projects/${id}/expenses`, { method: 'POST', body }),
  voidExpense: (id: string, expenseId: string, reason: string) => api<Cost>(`/costing/projects/${id}/expenses/${expenseId}/void`, { method: 'POST', body: { reason } }),
};
export const CATEGORY_LABEL: Record<string, string> = { transport: 'Transport', hire: 'Equipment hire', 'labour-contract': 'Labour contractor', food: 'Food / stay', consumables: 'Consumables', other: 'Other' };

// P3: project cost ledger - every cost row with its source, plus manual entries that count once approved.
export type LedgerCategory = 'material' | 'labour' | 'subcontract' | 'installation' | 'transport' | 'equipment' | 'other';
export type LedgerRow = { id: string; entryId?: string; source: string; sourceId: string | null; date: string | null; serialNo: string; description: string; category: LedgerCategory; qty: number | null; unit: string; rate: number | null; amount: number; reference: string; note?: string; status: string; counted: boolean; attachments?: number; bucket?: CostBucket };
// Project Costing columns: which one a row's amount lands in (vouchers = project expenses).
export type CostBucket = 'material' | 'vouchers' | 'employee' | 'subcontractor' | 'other';
export type Commitments = { poOrdered: number; poReceived: number; supplierInvoiced: number; supplierPaid: number; localPurchaseCommitted: number; localPurchasePendingApproval: number };
export type CostBreakdown = Record<CostBucket, number> & { localPurchases: number };
export type LedgerSummary = { contractValue: number; tenderValue: number; approvedVariations: number; pendingVariations?: { net: number; count: number }; estimatedCost: number | null; billed: number; received: number; outstanding: number; actualCost: number; marginOnBilled: number; marginOnContract: number; pendingEntries: number; commitments?: Commitments; breakdown?: CostBreakdown };
export type Ledger = { project: Cost['project']; summary: LedgerSummary; byCategory: { category: LedgerCategory; label: string; amount: number }[]; rows: LedgerRow[]; shownTotal: number; total: number };
export type CostEntryInput = { date: string; serialNo?: string; description: string; category: LedgerCategory; qty?: number | null; unit?: string; rate?: number | null; amount?: number; billNo?: string; note?: string };
export type CostEntry = CostEntryInput & { id: string; number: string; amount: number; status: 'draft' | 'submitted' | 'approved' | 'void'; createdBy: string | null; attachments: Attachment[]; voided: { reason: string; at: string } | null };
export type LedgerQuery = { category?: string; from?: string; to?: string; q?: string };
const qs = (q: LedgerQuery) => { const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString(); return p ? `?${p}` : ''; };
export const LEDGER_CATEGORY: Record<LedgerCategory, string> = { material: 'Material', labour: 'Labour', subcontract: 'Subcontract', installation: 'Installation', transport: 'Transport', equipment: 'Equipment', other: 'Other' };
export const SOURCE_LABEL: Record<string, string> = { boq_material: 'Material (BOQ line)', non_boq_material: 'Material (non-BOQ)', attendance: 'Attendance', expense_voucher: 'Expense voucher', direct_expense: 'Direct expense', voucher_allocation: 'Allocated voucher', tool_maintenance: 'Tool maintenance', payment_certificate: 'Payment certificate', po_freight: 'PO freight', manual: 'Manual entry' };
export const ledgerApi = {
  statement: (id: string, q: LedgerQuery = {}) => api<Ledger>(`/costing/projects/${id}/ledger${qs(q)}`),
  excel: (id: string, q: LedgerQuery = {}) => apiBlob(`/costing/projects/${id}/ledger.xlsx${qs(q)}`),
  printLink: (id: string, q: LedgerQuery = {}) => api<{ url: string }>(`/costing/projects/${id}/ledger/print-link${qs(q)}`),
  entry: (id: string, entryId: string) => api<CostEntry>(`/costing/projects/${id}/ledger/${entryId}`),
  create: (id: string, body: CostEntryInput) => api<CostEntry>(`/costing/projects/${id}/ledger`, { method: 'POST', body }),
  update: (id: string, entryId: string, body: CostEntryInput) => api<CostEntry>(`/costing/projects/${id}/ledger/${entryId}`, { method: 'PATCH', body }),
  submit: (id: string, entryId: string) => api<CostEntry>(`/costing/projects/${id}/ledger/${entryId}/submit`, { method: 'POST' }),
  approve: (id: string, entryId: string) => api<CostEntry>(`/costing/projects/${id}/ledger/${entryId}/approve`, { method: 'POST' }),
  void: (id: string, entryId: string, reason: string) => api<CostEntry>(`/costing/projects/${id}/ledger/${entryId}/void`, { method: 'POST', body: { reason } }),
  addAttachment: (id: string, entryId: string, picked: PickedFile) => api<CostEntry>(`/costing/projects/${id}/ledger/${entryId}/attachments`, { method: 'POST', body: attachmentForm(picked) }),
  attachment: (id: string, entryId: string, docId: string) => apiBlob(`/costing/projects/${id}/ledger/${entryId}/attachments/${docId}`),
};
