import { api, apiBlob } from '../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../requisition/api/requisitionApi';
import type { Attachment } from '../requisition/types';
import type { Role } from '../auth/types';
import type { BoqFormat, BoqItemInput } from '../project/types';

export type Cat = { key: string; estimate: number; actual: number; committed: number; variance: number; forecast: number };
export type Financials = {
  revenue: { contract: number; billed: number; workDone: number; tender?: number; additionalVariations?: number; reducedVariations?: number; changedWork?: number; approvedVariation?: number; pendingVariation?: number; pendingVariationCount?: number }; estimate: { cost: number; margin: number; marginPct: number | null };
  actual: { cost: number }; committed: { cost: number }; consumedMaterial: number; materialAtSite: number; supplierInvoiced: number;
  actualMargin?: { value: number; pct: number | null };
  forecast: { cost: number; margin: number; marginPct: number | null }; marginOnBilled: { value: number; pct: number | null }; categories: Cat[]; overrun: boolean;
  lines: { workOrderItemId: string; serialNo: string; description: string; tendered: boolean; revenue: number; estimatedMaterial: number; actualMaterial: number; packageMaterial: number; materialVariance: number }[];
  notes: string[];
};
// Q22: per-unit categories on BOQ lines; project-level lump sums for what is not per line.
export const LINE_CATS = ['material', 'installation', 'subcontract', 'labour', 'transport', 'equipment', 'other'] as const;
export const LUMP_CATS = ['material', 'installation', 'subcontract', 'labour', 'transport', 'other'] as const;
export type LumpCat = (typeof LUMP_CATS)[number];
export type LumpSum = Record<LumpCat, number>;
export type EstimateLine = { workOrderItemId: string; serialNo: string; description: string; unit: string; quantity: number; rate: number; tendered: boolean; perUnit: Record<string, number>; totalCost: number; revenue: number; margin: number; marginPct: number | null };
export type Estimate = {
  revenue: number; cost: number; margin: number; marginPct: number | null; overheadEstimate: number; costAlertPct: number; boqLocked: boolean; boqRevision: number; lines: EstimateLine[];
  contractValue?: number | null; lumpSum?: LumpSum; lumpTotal?: number;
};
export type RegRow = {
  workOrderItemId: string; serialNo: string; description: string; unit: string; tendered: boolean; boqQty: number; executed: number; billed: number; excess: number; excessValue: number; additionalValue: number; clientApprovalRef: string | null; status: string;
  billedValue?: number; unbilledQty?: number; unbilledValue?: number; changeRequest?: string | null; documents?: number;
};
export type Regularisation = { boqRevision: number; summary: { excessLines: number; excessValue: number; additionalLines: number; additionalValue: number; unconfirmedAdditional: number; additionalBilled?: number; additionalUnbilled?: number }; rows: RegRow[] };
export type Revision = {
  id: string; revisionNo: number; reason: string; status: string; createdAt: string; appliedAt?: string | null; changes: { action: string; before: Record<string, unknown> | null; after: Record<string, unknown> }[];
  waitingFor?: { name: string; role: Role }[]; ownerCanFinish?: boolean; // only the owner gets these
  requestedBy?: string | null; approver?: { id: string; name: string | null; role: string | null } | null; decision?: { action: 'approved' | 'rejected' | 'sent_back'; by: string | null; at: string; comment: string } | null;
};

export type CrStatus = 'raised' | 'client_approved' | 'rejected' | 'cancelled' | 'closed';
export type ChangeRequest = {
  id: string; number: string; description: string; clientReference: string; requestedBy: string; requestedOn: string; reason: string; status: CrStatus; value: number;
  documents: Attachment[]; items: { id: string; serialNo: string; description: string; unit: string; quantity: number; rate: number; value: number; status: string | null }[];
};
export type ExtraMaterial = {
  materialId: string; name: string; unit: string; requested: number; billableRequested: number; ordered: number; orderedValue: number; received: number; issuedToSubcontractor: number; consumed: number;
  cost: number; billableCost: number; billable: 'billable' | 'partly_billable' | 'non_billable'; extraWork: string[];
  requests?: ExtraRequestLine[];
};
// One material-request line behind an extra-material row; linking it to an approved extra-work item makes it billable.
export type ExtraRequestLine = { requisitionId: string; number: string; lineId: string; qty: number; extraWorkItemId: string | null; extraWorkSerialNo: string | null };
export type ExtraMaterialReport = { totals: { cost: number; billableCost: number; nonBillableCost: number }; lines: { workOrderItemId: string; serialNo: string; description: string; cost: number; billableCost: number; materials: ExtraMaterial[] }[];
  extraWorkOptions?: { id: string; serialNo: string; description: string }[];
};
export type ProfitLine = {
  workOrderItemId: string; serialNo: string; description: string; tendered: boolean; revenue: number; estimatedCost: number; actualCost: number; billed: number;
  actual: { material: number; extraMaterial: number; subcontract: number; allocated: number }; forecastMargin: number; forecastMarginPct: number | null; overrun: boolean; overrunBy: number;
};
export type BoqProfit = { lines: ProfitLine[]; totals: { revenue: number; estimatedCost: number; actualCost: number; billed: number; forecastMargin: number; forecastMarginPct: number | null; overrunLines: number }; rule: string };

export const pct = (v: number | null) => (v == null ? '—' : `${v}%`);
const base = (id: string) => `/projects/${id}`;
// One BOQ of a project (BOQ-001 tender, then addenda). Money fields are absent for people who cannot see rates.
export type BoqPerson = { id: string; name: string; role: string } | null;
export type BoqHeader = {
  id: string; projectId: string; number: string; name: string; type: 'tender' | 'addendum'; description: string;
  // How this BOQ's lines are priced. null: the project's BOQ-001 has not been created yet.
  pricingFormat: BoqFormat | null;
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'revision_required'; approvalStatus: string; revisionNo: number; locked: boolean;
  discountPct: number; taxPct: number; createdAt: string; createdBy: { id: string; name: string } | null; approvedAt: string | null; approvedBy: { id: string; name: string } | null;
  itemCount: number; subtotal?: number; discount?: number; tax?: number; finalValue?: number;
  // 'creator': who approves follows who created the BOQ. The one person the approved BOQ is given to, if any.
  approvalRule?: 'creator' | null; assignedTo?: BoqPerson; assignedBy?: BoqPerson; assignedAt?: string | null;
};
export type BoqHeaderDetail = BoqHeader & { comments: { id: string; by: string; text: string; at: string }[]; items: { id: string; serialNo: string; description: string; unit: string; quantity: number; rate?: number; supplyRate?: number | null; installationRate?: number | null; amount?: number; supplyAmount?: number | null; installationAmount?: number | null }[] };
export type BoqHistory = { revisions: { id: string; revisionNo: number; reason: string; status: string; requestedAt: string; decidedAt?: string; changes: { action: string; before: { quantity: number; rate: number } | null; after: { serialNo: string; quantity: number; rate: number } }[] }[]; audit: { action: string; by: string | null; at: string; remarks: string }[] };
export type BoqRequirement = { boqId: string; boqNumber: string; boqApproved: boolean; format: 'sitc' | 'supply_installation'; lines: { workOrderItemId: string; serialNo: string; description: string; unit: string; approvedQty: number; requestedQty: number; remainingQty: number }[] };
export type BoqTracking = { boqId: string; boqNumber: string; lines: { workOrderItemId: string; serialNo: string; description: string; unit: string; originalQty: number; approvedVariationQty: number; totalApprovedQty: number; requestedQty: number; orderedQty: number; receivedQty: number; issuedQty: number; remainingQty: number }[] };
export type CostRef = { source: string; sourceId: string | null; reference: string; date: string | null; description: string; amount: number };
export type BoqExecutionLine = { workOrderItemId: string; serialNo: string; description: string; unit: string; tenderQty: number; variationQty: number; revisedQty: number; consumedQty: number; material: number; labour: number; subcontractor: number; other: number; totalCost: number; references: CostRef[] };
export type BoqExecution = { lines: BoqExecutionLine[]; projectLevel: { material: number; labour: number; subcontractor: number; other: number; totalCost: number; references: CostRef[] }; totals: { material: number; labour: number; subcontractor: number; other: number; totalCost: number }; pendingEntries: number };
export type DrillRow = { reference: string; description: string; amount: number; source?: string; sourceId?: string; date?: string | null };
export type FinancialOverview = {
  headline: { tender: number; additional: number; reduced: number; changed: number; revised: number; pending: number; actualCost: number; remainingBudget: number | null; indicativeMargin: number; supplierOutstanding: number };
  groups: { contractRevenue: { tender: number; revised: number }; purchases: { ordered: number; received: number; invoiced: number }; consumption: { materialCostInProject: number }; stock: { valueAtSite: number }; expenses: { labour: number; subcontractor: number; other: number }; liabilities: { supplierOutstanding: number; supplierPaid: number } };
  boqs: { id: string; number: string; name: string; type: string; status: string; counted: boolean; tender: number; additional: number; reduced: number; changed: number; revised: number; pending: number; executionCost: number }[];
  estimatedCost: number | null; projectLevelCost: number;
};
export type BoqTrace = {
  item: { id: string; serialNo: string; description: string; unit: string; boqNumber: string; originalQty: number; approvedVariationQty: number; totalApprovedQty: number };
  requisitions: { id: string; number: string; status: string; source: string; qtyRequested: number; qtyApproved: number; date: string | null }[];
  orders: { id: string; number: string; status: string; supplier: string; qty: number; cancelledQty: number; date: string | null }[];
  receipts: { id: string; type: string; number: string; challanNo?: string; qtyReceived: number; qtyDamaged: number; receivedBy: string; date: string | null }[];
  issues: { id: string; date: string | null; qty: number; issuedToName: string; acknowledgedBy: string; returnable: boolean; issuedBy: string }[];
  returns: { id: string; number: string; type: string; direction: string; status: string; qty: number; date: string | null }[];
  totals: { requested: number; ordered: number; received: number; issued: number; returned: number; atSite: number; pendingReturn: number };
};
export const projectFinanceApi = {
  overview: (id: string) => api<FinancialOverview>(`${base(id)}/financial-overview`),
  drill: (id: string, metric: string) => api<DrillRow[]>(`${base(id)}/financial-overview/drill?metric=${metric}`),
  execution: (id: string) => api<BoqExecution>(`${base(id)}/boq-execution`),
  trace: (id: string, itemId: string) => api<BoqTrace>(`${base(id)}/boq/${itemId}/trace`),
  requirements: (id: string, boqId: string) => api<BoqRequirement>(`${base(id)}/boq-requirements?boqId=${boqId}`),
  generateRequirement: (id: string, body: { boqId?: string; variationId?: string }) => api<{ id: string; number: string }>(`${base(id)}/boq-requirements`, { method: 'POST', body }),
  tracking: (id: string, boqId: string) => api<BoqTracking>(`${base(id)}/boq-tracking?boqId=${boqId}`),
  boqs: (id: string) => api<BoqHeader[]>(`${base(id)}/boqs`),
  boq: (id: string, boqId: string) => api<BoqHeaderDetail>(`${base(id)}/boqs/${boqId}`),
  createBoq: (id: string, body: { name: string; pricingFormat: BoqFormat; description?: string; discountPct?: number; taxPct?: number }) => api<BoqHeaderDetail>(`${base(id)}/boqs`, { method: 'POST', body }),
  updateBoq: (id: string, boqId: string, body: { name?: string; description?: string; discountPct?: number; taxPct?: number }) => api<BoqHeaderDetail>(`${base(id)}/boqs/${boqId}`, { method: 'PATCH', body }),
  // Several lines of one BOQ saved together; the key makes a repeated send harmless.
  addBoqItems: (id: string, boqId: string, items: BoqItemInput[], key: string) => api<BoqHeaderDetail>(`${base(id)}/boqs/${boqId}/items`, { method: 'POST', body: { items }, headers: { 'Idempotency-Key': key } }),
  submitBoq: (id: string, boqId: string) => api<BoqHeaderDetail>(`${base(id)}/boqs/${boqId}/submit`, { method: 'POST', body: {} }),
  reviseBoq: (id: string, boqId: string, body: { reason: string; changes: { action: 'update'; workOrderItemId: string; quantity?: number; rate?: number; supplyRate?: number; installationRate?: number; description?: string }[] }) => api<BoqHeaderDetail>(`${base(id)}/boqs/${boqId}/revisions`, { method: 'POST', body }),
  assignableUsers: (id: string, boqId: string) => api<NonNullable<BoqPerson>[]>(`${base(id)}/boqs/${boqId}/assignable-users`),
  assignBoq: (id: string, boqId: string, userId: string | null) => api<BoqHeaderDetail>(`${base(id)}/boqs/${boqId}/assignee`, { method: 'PUT', body: { userId } }),
  boqHistory: (id: string, boqId: string) => api<BoqHistory>(`${base(id)}/boqs/${boqId}/history`),
  commentBoq: (id: string, boqId: string, text: string) => api<BoqHeaderDetail>(`${base(id)}/boqs/${boqId}/comments`, { method: 'POST', body: { text } }),
  financials: (id: string) => api<Financials>(`${base(id)}/financials`),
  estimate: (id: string) => api<Estimate>(`${base(id)}/estimate`),
  saveEstimate: (id: string, body: { overheadEstimate?: number; costAlertPct?: number; estimateLumpSum?: Partial<LumpSum>; lines?: { workOrderItemId: string; [k: string]: number | string }[] }) => api<Estimate>(`${base(id)}/estimate`, { method: 'PUT', body }),
  // approverId: only for a BOQ from before approvers followed the creator.
  lock: (id: string, approverId?: string) => api<{ boqLocked: boolean; boqStatus?: 'submitted' | 'approved' }>(`${base(id)}/boq/lock`, { method: 'POST', body: approverId ? { approverId } : {} }),
  revisions: (id: string) => api<Revision[]>(`${base(id)}/boq-revisions`),
  revise: (id: string, body: { reason: string; changes: unknown[] }) => api<Revision>(`${base(id)}/boq-revisions`, { method: 'POST', body }),
  addWork: (id: string, body: { serialNo: string; description: string; unit: string; quantity: number; rate?: number; supplyRate?: number; installationRate?: number; boqId?: string; reason: string; changeRequestId?: string }) => api<unknown>(`${base(id)}/additional-work`, { method: 'POST', body }),
  regularise: (id: string, itemId: string, clientApprovalRef: string) => api<unknown>(`${base(id)}/additional-work/${itemId}/regularise`, { method: 'POST', body: { clientApprovalRef } }),
  regularisation: (id: string) => api<Regularisation>(`${base(id)}/boq-regularisation`),
  regularisationExcel: (id: string) => apiBlob(`${base(id)}/boq-regularisation.xlsx`),
  itemDocuments: (id: string, itemId: string) => api<Attachment[]>(`${base(id)}/additional-work/${itemId}/documents`),
  addItemDocument: (id: string, itemId: string, picked: PickedFile) => api<Attachment[]>(`${base(id)}/additional-work/${itemId}/documents`, { method: 'POST', body: attachmentForm(picked) }),
  itemDocument: (id: string, itemId: string, a: Pick<Attachment, 'id'>) => apiBlob(`${base(id)}/additional-work/${itemId}/documents/${a.id}`),
  changeRequests: (id: string) => api<ChangeRequest[]>(`${base(id)}/change-requests`),
  createChangeRequest: (id: string, body: { description: string; requestedBy: string; requestedOn: string; clientReference?: string; reason?: string }) => api<ChangeRequest>(`${base(id)}/change-requests`, { method: 'POST', body }),
  setChangeRequestStatus: (id: string, crId: string, body: { status: Exclude<CrStatus, 'raised'>; clientReference?: string; note?: string }) => api<ChangeRequest>(`${base(id)}/change-requests/${crId}/status`, { method: 'POST', body }),
  addChangeRequestDocument: (id: string, crId: string, picked: PickedFile) => api<ChangeRequest>(`${base(id)}/change-requests/${crId}/documents`, { method: 'POST', body: attachmentForm(picked) }),
  changeRequestDocument: (id: string, crId: string, a: Pick<Attachment, 'id'>) => apiBlob(`${base(id)}/change-requests/${crId}/documents/${a.id}`),
  extraMaterials: (id: string) => api<ExtraMaterialReport>(`${base(id)}/extra-materials`),
  linkExtraMaterial: (id: string, body: { requisitionId: string; lineId: string; extraWorkItemId: string | null }) => api<ExtraMaterialReport>(`${base(id)}/extra-materials/link`, { method: 'POST', body }),
  extraMaterialsExcel: (id: string) => apiBlob(`${base(id)}/extra-materials.xlsx`),
  boqProfitability: (id: string) => api<BoqProfit>(`${base(id)}/boq-profitability`),
  boqProfitabilityExcel: (id: string) => apiBlob(`${base(id)}/boq-profitability.xlsx`),
};
