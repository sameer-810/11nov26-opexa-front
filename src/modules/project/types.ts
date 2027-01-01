export type ProjectStatus = 'active' | 'closing' | 'closed';

export type Project = {
  id: string;
  code: string;
  name: string;
  clientName: string;
  clientId?: string | null;
  siteAddress: string | null;
  clientPoNumber: string | null;
  architect?: string | null;
  mepConsultancy?: string | null;
  shippingAddress?: string | null;
  shippingLocation?: { lat: number; lng: number } | null;
  startDate?: string | null;
  completionDate?: string | null;
  poDate: string | null;
  location: { lat: number; lng: number } | null;
  geofenceRadiusM: number;
  status: ProjectStatus;
  memberIds: string[];
  // One project = one site: floors, buildings and zones are work areas of the project.
  workAreas?: WorkArea[];
  engineerId?: string | null;
  boqItemCount: number;
  // Left out by the server for people who may not see commercial totals.
  boqValue?: number;
  projectManagerId?: string | null;
  projectManager?: { id: string; name: string; role: string } | null;
  milestones?: MilestoneProgress | null;
  // Q18 / Q19. Optional: older API responses do not carry them (treated as SITC with default columns).
  boqFormat?: BoqFormat;
  boqLocked?: boolean;
  boqColumns?: BoqColumn[];
  boqSupplyValue?: number;
  boqInstallationValue?: number;
};

export type BoqFormat = 'sitc' | 'supply_installation';
// Units offered in the BOQ item form, as the company writes them.
export const BOQ_FORMAT_LABEL: Record<BoqFormat, string> = { sitc: 'SITC (one rate)', supply_installation: 'Supply + Installation' };
export type BoqColumnKey =
  | 'serialNo' | 'itemCode' | 'description' | 'unit' | 'quantity' | 'supplyRate' | 'installationRate' | 'rate'
  | 'variationQty' | 'executedQty' | 'approvedQty' | 'supplyAmount' | 'installationAmount' | 'amount' | 'remarks'
  | 'originalQty' | 'boqApprovedQty' | 'remainingQty' | 'originalAmount' | 'variationAmount' | 'executedAmount' | 'approvalStatus' | 'specification';
// Workflow Phase B: draft -> submitted (waiting for the MD) -> approved (the locked baseline).
export type BoqStatus = 'draft' | 'submitted' | 'approved';
// An addendum BOQ can also be rejected or wait for approval again.
export type BoqHeaderStatus = BoqStatus | 'rejected' | 'revision_required';
export type LineApproval = BoqStatus | 'revision_pending' | 'rejected';
export type PendingStatus = 'draft' | 'sent_back' | 'pending_approval';
export const LINE_APPROVAL_LABEL: Record<LineApproval, string> = { draft: 'Draft', submitted: 'Awaiting MD approval', approved: 'Approved', revision_pending: 'Revision awaiting approval', rejected: 'Rejected' };
export type BoqColumn = { key: BoqColumnKey; label: string; visible: boolean; order: number };
// Used only when the server sent no layout (older API): the SITC defaults.
export const DEFAULT_BOQ_COLUMNS: BoqColumn[] = (
  [['serialNo', 'SR. NO.'], ['itemCode', 'Item code'], ['description', 'Description'], ['quantity', 'Qty'], ['unit', 'Unit'], ['rate', 'SITC rate'], ['amount', 'Total'], ['remarks', 'Remarks'], ['originalQty', 'Original BOQ qty'], ['boqApprovedQty', 'MD-approved qty'], ['variationQty', 'Variation qty'], ['executedQty', 'Execution qty'], ['remainingQty', 'Remaining qty'], ['approvedQty', 'Measured qty (approved)'], ['approvalStatus', 'Approval status']] as const
).map(([key, label], order) => ({ key, label, visible: true, order }));

export type MilestoneProgress = { total: number; done: number; delayed: number; progressPct: number };
export type MilestoneStatus = 'planned' | 'in_progress' | 'done' | 'delayed';
export type Milestone = {
  id: string;
  projectId: string;
  name: string;
  plannedDate: string;
  actualDate: string | null;
  startedAt: string | null;
  status: MilestoneStatus;
  ownerId: string | null;
  ownerName: string | null;
  remarks: string | null;
};
export type MilestoneInput = { name: string; plannedDate: string; actualDate?: string | null; started?: boolean; ownerId?: string | null; remarks?: string };
export type MilestoneList = { milestones: Milestone[]; progress: MilestoneProgress };

export type ProjectInput = {
  name: string;
  clientName: string;
  clientId?: string | null;
  siteAddress?: string;
  clientPoNumber?: string;
  architect?: string;
  mepConsultancy?: string;
  shippingAddress?: string;
  shippingLocation?: { lat: number; lng: number } | null;
  startDate?: string | null;
  completionDate?: string | null;
  location?: { lat: number; lng: number } | null;
  geofenceRadiusM?: number;
  status?: ProjectStatus;
  projectManagerId?: string | null;
  workAreas?: { id?: string; name: string; isActive?: boolean }[];
  boqFormat?: BoqFormat;
  // Q22: optional estimate on create.
  contractValue?: number;
  estimateLumpSum?: Partial<Record<'material' | 'installation' | 'subcontract' | 'labour' | 'transport' | 'other', number>>;
};

export type BoqItem = {
  id: string; projectId: string; serialNo: string; itemCode?: string; description: string; unit: string; quantity: number; rate: number; amount: number;
  supplyRate?: number | null; installationRate?: number | null; supplyAmount?: number | null; installationAmount?: number | null; remarks?: string; specification?: string; attachmentCount?: number;
  // Line-wise approval of the BOQ: set only while rejected lines are being corrected.
  review?: { status: 'approved' | 'rejected'; reason: string } | null; reviewText?: string;
};
export type BoqItemInput = { boqId?: string; serialNo: string; itemCode?: string; description: string; unit: string; quantity: number; rate?: number; supplyRate?: number; installationRate?: number; remarks?: string; specification?: string; convertUnit?: boolean };
// A BOQ line joined with execution (installation log) and approved measurement; overBoq = beyond the BOQ qty (Q20).
export type BoqViewLine = BoqItem & {
  // Phase 10: variationQty = approved extra over the BOQ; pendingVariationQty waits for approval; allowedQty = BOQ + approved extra.
  variationQty: number | null; pendingVariationQty?: number; allowedQty?: number; executedQty: number; approvedQty: number; billedQty: number; overBoq: boolean; overBoqQty: number;
  tendered?: boolean; approvalStatus?: LineApproval; originalQty?: number | null; boqApprovedQty?: number | null; remainingQty?: number; originalAmount?: number | null; variationAmount?: number | null; executedAmount?: number;
  // Grouped BOQ (Tendering | Variation | Execution): execution = approved measurement; revised = BOQ + approved variation.
  variationRemark?: string; revisedQty?: number; revisedAmount?: number; executionQty?: number; executionAmount?: number; executionRemark?: string; balanceQty?: number;
  // Variation as a revised TOTAL: net* is approved, pending* is what it would be once the open variations are approved.
  netVariationQty?: number; netVariationAmount?: number; pendingNetQty?: number; pendingNetAmount?: number;
  pendingStatus?: PendingStatus | null; pendingRevisedQty?: number | null; pendingRevisedAmount?: number | null;
  // hasVariation: a variation exists even when it nets to 0. pendingRemark: the reason of the one waiting.
  hasVariation?: boolean; pendingRemark?: string;
};
type SumCell = { qty: number; amount?: number };
export type BoqSummary = { tender: SumCell; variation: SumCell; pending?: SumCell; revised: SumCell; execution: SumCell; remaining: SumCell };
export type BoqView = {
  projectId: string; boqId?: string; boqNumber?: string; boqName?: string; boqFormat: BoqFormat; boqLocked: boolean; boqStatus?: BoqHeaderStatus; columns: BoqColumn[]; lines: BoqViewLine[]; summary?: BoqSummary;
  totals: { amount: number; supplyAmount: number | null; installationAmount: number | null; overBoqLines: number; originalAmount?: number; variationAmount?: number; executedAmount?: number };
};

export type ImportRow = {
  row: number; serialNo: string; description: string; unit: string; quantity: number | null; rate: number | null; supplyRate?: number | null; installationRate?: number | null; remarks?: string; errors: string[];
  // Update mode: what the row does to the BOQ (matched by S.No).
  action?: 'new' | 'update' | 'same' | 'error'; changes?: { field: string; old: string | number; new: string | number }[];
};
export type ImportResult = {
  rows: ImportRow[]; validCount: number; errorCount: number; imported: number;
  // Section headings, text and total rows of the sheet: read as context for the items, never imported as lines.
  headingCount?: number;
  mode?: 'upsert'; locked?: boolean; newCount?: number; updateCount?: number; sameCount?: number; revision?: { revisionNo: number; status: string } | null;
};

export type AssignableUser = { id: string; name: string; email: string; role: string; canManage?: boolean };

export const STATUS_LABEL: Record<ProjectStatus, string> = { active: 'Active', closing: 'Closing', closed: 'Closed' };

export type WorkArea = { id: string; name: string; isActive: boolean };
// One project's site at a glance: where it is, its PM and engineer, its work areas and pending work.
export type ProjectOverviewRow = {
  id: string; code: string; name: string; status: string; address: string; location: { lat: number; lng: number } | null; geofenceRadiusM: number | null;
  workAreas: string[]; projectManager: { id: string; name: string } | null; engineer: { id: string; name: string } | null; openRequests: number; lotsOnTheWay: number;
};
// The project workspace dashboard. Counts and quantities for everyone who reaches the project; `purchase.value` and
// `finance` are left out by the server for people who may not see purchase prices or project profit.
export type ProjectWorkspace = {
  project: ProjectOverviewRow & { clientName: string; startDate: string | null; completionDate: string | null };
  alerts: { pendingApprovals: number; newRequests: number; requestsToFulfil: number; purchaseOrdersPending: number; lotsOnTheWay: number; lotsOverdue: number; challansToConfirm: number; returnsOpen: number; itemsOverBoq: number; measurementAwaitingClient: number };
  boq: { boqs: number; lines: number; variationsApproved: number; variationsPending: number; linesInstalled: number; progressPct: number };
  requests: { count: number; pendingApproval: number; approved: number; rejected: number; sentBack: number; partiallyApproved: number; linesPendingFulfilment: number };
  purchase: { count: number; pendingApproval: number; issued: number; closed: number; cancelled: number; orderedQty: number; receivedQty: number; inTransitQty: number; pendingDeliveryQty: number; value?: { purchaseOrders: number; localPurchases: number; total: number } };
  challans: { active: number; toConfirm: number; returnableIssues: number; returnsOpen: number };
  store: { received: number; localPurchased: number; fromStore: number; installed: number; returned: number; damaged: number; atSite: number; itemsAtSite?: number };
  products: { lines: number; requested: number; received: number; installed: number };
  execution: { progressPct: number; linesInstalled: number; lines: number; peopleOnSiteNow: number; subcontractOrders: number; measurementSheets: number; measurementApproved: number };
  testing?: { count: number; passed: number; failed: number; pending: number };
  sees: { purchaseMoney: boolean; profit: boolean };
  finance?: { tenderValue: number; approvedVariationValue: number; revisedContractValue: number; billed: number; received: number; outstanding: number; estimatedCost: number; actualCost: number; committedCost: number; estimatedProfit: number; estimatedProfitPct: number | null };
};
// The project's own stock per material (quantities only).
export type SiteStockRow = {
  materialId: string; code: string; name: string; unit: string; serialNo: string | null; workOrderItemId: string | null;
  received: number; purchased: number; transferredIn: number; transferredOut: number; returned: number; issued: number; consumed: number; adjusted: number; onHand: number;
};
// Phase 7: project closing stock check.
export type ClosureSiteRow = {
  key: string; location: string; custodian: string; materialId: string; code: string; name: string; unit: string; boqItem: string | null;
  received: number; purchased: number; used: number; returned: number; damaged: number; movedIn: number; movedOut: number; issued: number; adjusted: number; remaining: number; pendingTransfers: number;
};
export type ClosureException = {
  id: string; number: string; status: 'pending_approval' | 'approved' | 'rejected' | 'sent_back'; reason: string; remarks: string;
  responsible: { id: string; name: string } | null; requestedBy: { id: string; name: string } | null; approvedBy: { id: string; name: string } | null;
  approvedAt: string | null; decisionNote: string; createdAt: string; documents: number;
  leftovers: { key: string; kind: string; description: string; qty: number; unit: string; location: string; custodian: string }[];
};
export type ClosureCheck = {
  project: { id: string; code: string; name: string; status: string };
  sites: ClosureSiteRow[];
  custody: { key: string; number: string; name: string; unit: string; qty: number; holder: string; holderKind: string }[];
  tools: { key: string; code: string; name: string; holder: string; since: string | null; home: string }[];
  movements: { key: string; kind: 'transfer' | 'return' | 'lot' | 'local_purchase'; number: string; text: string }[];
  counts: { siteStock: number; custody: number; tools: number; movements: number };
  clean: boolean; exception: ClosureException | null; exceptionCovers: boolean; exceptionOutdated: boolean; canClose: boolean; mayClose: boolean;
};
export type WorkflowStepKey = 'site' | 'boq' | 'boqApproval' | 'engineer' | 'request' | 'approval' | 'procure' | 'receive' | 'issue' | 'execution' | 'billing' | 'closure';
export type WorkflowStep = { key: WorkflowStepKey; label: string; owner: string; status: 'done' | 'active' | 'todo' | 'none'; summary: string };
export type SiteWorkflow = { projectId: string; projectStatus: string; current: WorkflowStepKey | null; steps: WorkflowStep[] };
// The project's use of its BOQ, per line.
export type SiteUsage = { workOrderItemId: string; requested: number; received: number; installed: number };
// The project's primary site engineer and who held it before.
export type ProjectEngineer = {
  projectId: string; engineer: { id: string; name: string } | null;
  engineerHistory: { userId: string | null; name: string; from: string; to: string | null; assignedBy: string; note: string }[];
};
