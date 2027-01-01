// Workflow Phase C: approved BOQ qty (once the MD approved the BOQ), delivered to site so far and still pending.
export type BalanceRow = { workOrderItemId: string; serialNo: string; description: string; unit: string; boqId?: string | null; boqNumber?: string; boqQty: number; approvedBoqQty?: number | null; delivered?: number; pending?: number; requested: number; approved?: number; ordered?: number; balance: number; tendered?: boolean; additionalStatus?: string | null; materialId?: string | null; specification?: string };

// Someone who may approve requests for a project; label = MD, Project Manager or their role.
export type ApproverOption = { id: string; name: string; role: string; label: string };

export type LineStatus = 'approved' | 'reduced' | 'rejected';

export type RequisitionLine = {
  id: string;
  workOrderItemId: string | null; // null: non-BOQ material from the master (not billed)
  boqId?: string | null;
  boqNumber?: string;
  materialId?: string | null;
  billable?: boolean;
  extraWorkItemId?: string | null; // extra material billed to the client through this approved extra-work item
  newMaterial?: boolean; // material added from a request, not yet verified by the purchaser
  status?: LineStatus | null;
  rejectReason?: string | null; approvedEarlier?: boolean;
  attachments?: Attachment[];
  serialNo: string;
  description: string;
  unit: string;
  boqQty: number;
  previouslyRequested: number;
  qtyRequested: number;
  qtyApproved?: number;
  specification?: string;
  make?: string; // approved suppliers / make
  remark?: string;
  shortClosedQty?: number; // not received when the request was closed short
  overBy: number;
  overrideReason: string | null;
  variationId?: string | null; // Phase 10: the BOQ variation raised for the extra
  ordered?: number;
  dispatched?: number;
  received?: number;
  inTransit?: number; // dispatched by a supplier, not yet checked in
  pending?: number;
  awaitingConfirmation?: number; // on a challan waiting for the store / PM to confirm (D4)
  receivable?: number; // what a Delivery Challan may still take (pending minus in transit and awaiting confirmation)
  toOrder?: number;
};

export type Requisition = {
  id: string;
  number: string;
  projectId: string;
  projectName: string | null;
  projectCode: string | null;
  raisedBy: { id: string; name: string | null };
  approver?: { id: string; name: string | null } | null;
  note: string;
  remarks?: string;
  deliveryAddress?: string;
  attachments?: Attachment[];
  neededBy: string | null;
  status: 'draft' | 'pending_approval' | 'open' | 'rejected' | 'sent_back' | 'cancelled';
  // Additional material: the request it adds to, and why; on the original, the additional requests made later.
  parentId?: string | null;
  additionalReason?: string | null;
  parent?: { id: string; number: string; status: string } | null;
  additional?: { id: string; number: string; status: string; createdAt: string; reason: string }[];
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  department?: string | null;
  cancelReason: string | null;
  closedAt?: string | null;
  closeReason?: string | null;
  createdAt: string;
  overBoq: boolean;
  lines: RequisitionLine[];
  purchaseStatus?: 'to-order' | 'partly-ordered' | 'ordered' | 'received' | 'cancelled' | 'closed';
};

export type Attachment = { id: string; label?: string | null; name: string; contentType: string; size: number; uploadedAt?: string };

// A line is a BOQ item, package material against a BOQ item (billable: false), or a non-BOQ material (materialId only).
export type NewRequisitionLine = { workOrderItemId?: string; materialId?: string; billable?: boolean; qty: number; reason?: string; specification?: string; make?: string; remark?: string; extraWorkItemId?: string };
export type NewRequisition = {
  lines: NewRequisitionLine[];
  // Workflow Phase C: who approves first (then the company rules); left out = rules only.
  approverId?: string | null;
  deliveryAddress?: string;
  neededBy?: string;
  remarks?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  department?: string;
  draft?: boolean; // save without sending for approval
  parentRequisitionId?: string;
  additionalReason?: string;
};

// The request as a sheet: what was ordered, what each lot brought, and every issue to a contractor.
export type RequestIssue = { lineId?: string; qtyReturned?: number; acceptance?: 'pending' | 'accepted' | null; cancelled?: boolean | { reason: string } | null; id: string; qty: number; person: string; contractor: string; mobile: string; at: string; note: string; givenBy: string; leftInStore: number; leftInBoq: number | null };
export type IssueLine = {
  lineId: string; workOrderItemId: string | null; serialNo: string; description: string; unit: string; ordered: number; lots: number[]; received: number;
  issues: RequestIssue[]; given: number; leftInStore: number; boqQty: number | null; executionQty: number | null; leftInBoq: number | null; canGive: boolean;
};
export type IssueSheet = { requisitionId: string; number: string; projectId: string; closed: boolean; lots: { no: number; date: string; ref: string }[]; issueCount: number; lines: IssueLine[] };

export type TimelineEvent = {
  type: 'created' | 'submitted' | 'approved' | 'rejected' | 'sent_back' | 'resubmitted' | 'skipped' | 'cancelled' | 'ordered' | 'dispatched' | 'received' | 'issued' | 'challan' | 'challan_cancelled';
  at: string;
  by: { id: string; name: string; role: string } | null;
  comment: string;
  level?: number;
  levelRole?: string | null;
  challanId?: string;
};

// One entry per line that would go past the BOQ (from the API's OVER_BOQ answer).
export type OverBoqLine = { field: string; message: string; serialNo: string; boqQty: number; previouslyRequested: number; qtyRequested: number; overBy: number };

export const REQ_STATUS_LABEL = { draft: 'Draft', pending_approval: 'Waiting for approval', open: 'Open', rejected: 'Rejected', sent_back: 'Sent back', cancelled: 'Cancelled' } as const;
export const LINE_STATUS_LABEL = { approved: 'Approved', reduced: 'Reduced', rejected: 'Rejected' } as const;
export const PURCHASE_LABEL = { 'to-order': 'To order', 'partly-ordered': 'Partly ordered', ordered: 'Ordered', received: 'Received at site', cancelled: 'Cancelled', closed: 'Closed' } as const;
