import { api } from '../../../shared/api/apiClient';
import type { Blocker } from '../../../shared/ui/Blockers';

// One entry of an approval's history: who did it, in which role, when, why, and for whom (delegation).
export type HistoryEntry = {
  action: 'submitted' | 'approved' | 'rejected' | 'sent_back' | 'resubmitted' | 'skipped' | 'escalated';
  sequence: number; comment: string; createdAt: string; levelRole: string | null;
  actedBy: string | null; actorName: string | null; actorRole: string | null; onBehalfOfId: string | null; onBehalfOfName: string | null;
};
export type PendingApproval = {
  id: string; transactionNumber: string; transactionType: string; amount?: number; status: string; currentSequence: number; submittedAt: string;
  history?: HistoryEntry[];
  // List rows (approvals table): project, who asked and who holds the current level.
  projectId?: string | null; projectCode?: string | null; projectName?: string | null; requesterName?: string | null; pendingLineCount?: number | null;
  currentLevel?: { sequence: number; role: string | null; approverName: string | null } | null;
};
export type ApprovalLine = {
  id: string; serialNo: string; description: string; unit: string; qtyRequested: number; qtyApproved: number; overBy: number;
  specification?: string; inBoq?: boolean; newMaterial?: boolean; status?: 'approved' | 'reduced' | 'rejected' | null; rejectReason?: string | null; approvedEarlier?: boolean;
  // When the request was raised: BOQ, requested before and the balance left; boq / package (extra for a BOQ line) / non_boq.
  boqQty?: number; previouslyRequested?: number; balance?: number; reason?: string | null; kind?: 'boq' | 'package' | 'non_boq';
};
// Per-line decision on a material request: approve (possibly less) or reject with a reason.
export type LineDecision = { lineId: string; qtyApproved?: number; reject?: boolean; rejectReason?: string };
export type BoqChangeSide = { serialNo: string; description: string; unit: string; quantity: number; rate?: number };
export type ApprovalDetail = PendingApproval & {
  history: HistoryEntry[];
  canDecide?: boolean; // it waits for the person who opened it
  blockers?: Blocker[];
  // The roles working on its project: who asked and who was told. Never names.
  roles?: { role: string; asked: boolean; told: boolean }[];
  details: null | {
    kind: 'requisition' | 'supplier_selection' | 'po_revision' | 'expense' | 'over_receipt' | 'supplier_payment' | 'early_billing' | 'credit_note' | 'local_purchase' | 'closure_exception' | 'boq_variation' | 'attendance_correction' | 'boq_revision' | 'additional_work' | 'boq_baseline';
    boqId?: string | null; boqNumber?: string; // which BOQ; neither for the tender BOQ
    // Tender BOQ revision / additional work: each line as approved and as asked for (rate only for those who may see it).
    revisionNo?: number; revision?: number; clientApprovalRef?: string; boqChanges?: { action: string; before: BoqChangeSide | null; after: BoqChangeSide | null }[];
    // Attendance correction (P6): the times asked for against what was recorded.
    user?: { id: string; name?: string }; original?: { checkIn: string; checkOut: string | null } | null; proposed?: { checkIn: string; checkOut: string; place: string | null };
    expenseId?: string; number?: string | null; amount?: number; category?: string; date?: string; billNo?: string;
    projectName?: string | null; projectCode?: string | null; employee?: { id: string | null; name: string | null } | null;
    priority?: string; department?: string | null; note?: string; lines?: ApprovalLine[];
    requisitionId?: string; parent?: { id: string; number: string } | null; additionalReason?: string | null; neededBy?: string | null; deliveryAddress?: string; attachments?: { id: string; name: string; contentType: string; size: number }[];
    justification?: string; allocations?: { serialNo: string | null; description: string | null; unit: string | null; vendorName: string | null; qty: number; rate: number; amount: number; lowest: boolean }[];
    reason?: string; changes?: { field: string; from: unknown; to: unknown }[];
    // Over-receipt (Q15): the extra quantity held on a lot, waiting for this decision.
    poNumber?: string | null; lotNo?: number | null; challanNo?: string | null;
    excess?: { serialNo: string; description: string; unit: string; qty: number; rate: number; ordered: number | null }[];
    // Supplier payment (Q5): who is paid, how, and which invoices it settles.
    supplierPaymentId?: string; vendor?: { id: string; name: string } | null; mode?: string; reference?: string; tds?: number; onAccount?: number;
    // Early billing of a payment-term slab (Q24).
    slab?: string; planAmount?: number; label?: string;
    // Credit / debit note (4D).
    noteKind?: 'credit' | 'debit'; side?: 'client' | 'supplier'; against?: string; party?: string; taxable?: number; gst?: number; total?: number; noteLines?: { description: string; qty: number; rate: number; amount: number; gstRate: number }[];
    invoices?: { supplierInvoiceId: string; invoiceNumber: string | null; invoiceDate: string | null; amount: number }[]; isAdvance?: boolean; remarks?: string;
  };
};
export type ApprovalAction = 'approve' | 'reject' | 'send_back';

export const TRANSACTION_TYPES = ['requisition', 'purchase_order', 'transfer', 'supplier_selection', 'po_revision', 'boq_baseline', 'boq_revision', 'additional_work', 'work_order', 'work_certificate', 'billing', 'expense', 'over_receipt', 'supplier_payment', 'retention_release', 'early_billing', 'credit_note', 'boq_variation'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export type WorkflowLevel = { sequence: number; approverRole?: string | null; approverUserId?: string | null };
export type Workflow = {
  id: string; name: string; transactionType: TransactionType; projectId: string | null; departmentId: string | null; department: string | null;
  minAmount: number; maxAmount: number | null; levels: WorkflowLevel[]; isActive: boolean; isDefault: boolean; defaultKey: 'low' | 'high' | 'expense_project' | 'expense_office' | 'payment_low' | 'payment_high' | 'note_low' | 'note_high' | null; version: number;
};
export type WorkflowInput = {
  name: string; transactionType: TransactionType; projectId: string | null; departmentId: string | null; minAmount: number; maxAmount: number | null;
  levels: { sequence: number; approverRole?: string; approverUserId?: string }[]; isActive: boolean;
};
export type Person = { id: string; name: string; role: string; canApprove: boolean };
export type WorkPart = 'approvals' | 'payments' | 'bills';
export type Delegation = {
  id: string; transactionType: string; parts?: WorkPart[]; reason?: string; startsAt: string; endsAt: string; revokedAt?: string | null; active: boolean;
  delegator: { id: string; name: string | null }; delegate: { id: string; name: string | null };
};

export const approvalApi = {
  pending: (projectId?: string) => api<PendingApproval[]>(`/approvals/pending${projectId ? `?projectId=${projectId}` : ''}`),
  completed: (projectId?: string) => api<PendingApproval[]>(`/approvals/completed${projectId ? `?projectId=${projectId}` : ''}`),
  get: (id: string) => api<ApprovalDetail>(`/approvals/${id}`),
  // Workflow Phase C: hand the current level to another approver of the project.
  forwardOptions: (id: string) => api<{ id: string; name: string; label: string }[]>(`/approvals/${id}/forward-options`),
  forward: (id: string, toUserId: string, comment: string) => api<ApprovalDetail>(`/approvals/${id}/forward`, { method: 'POST', body: { toUserId, comment } }),
  // revision: the variation revision on screen; the server refuses the decision when a newer one exists.
  act: (id: string, action: ApprovalAction, comment?: string, approvedLines?: LineDecision[], revision?: number) =>
    api<ApprovalDetail>(`/approvals/${id}/action`, { method: 'POST', body: { action, comment, approvedLines, revision } }),
  workflows: () => api<Workflow[]>('/approvals/workflows'),
  saveWorkflow: (body: WorkflowInput, id?: string) => api<Workflow>(id ? `/approvals/workflows/${id}` : '/approvals/workflows', { method: id ? 'PUT' : 'POST', body }),
  restoreDefault: () => api<Workflow[]>('/approvals/workflows/restore-default', { method: 'POST' }),
  people: () => api<Person[]>('/approvals/people'),
  delegations: () => api<{ given: Delegation[]; received: Delegation[]; past?: Delegation[] }>('/approvals/delegations'),
  delegate: (body: { delegateId: string; startsAt: string; endsAt: string; parts?: WorkPart[]; reason?: string }) => api<Delegation>('/approvals/delegations', { method: 'POST', body }),
  endDelegation: (id: string) => api<Delegation>(`/approvals/delegations/${id}/end`, { method: 'POST' }),
};
