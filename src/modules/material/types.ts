import type { Attachment } from '../requisition/types';

export type ReturnType = 'store' | 'vendor' | 'transfer';
// Phase 8 routed store returns: requested -> routed -> dispatched -> received | discrepancy (| rejected before dispatch).
export type ReturnStatus = 'pending' | 'accepted' | 'rejected' | 'requested' | 'routed' | 'dispatched' | 'received' | 'discrepancy';
type Person = { id: string; name: string } | null;

export type MaterialReturn = {
  id: string; number: string; type: ReturnType; projectId: string; projectName: string | null;
  vendor: { id: string; name: string } | null; toProject: { id: string; name: string; code: string } | null;
  reason: string; challanNo: string | null; status: ReturnStatus; decidedBy: Person; decidedAt: string | null; decisionNote: string;
  createdBy: Person; createdAt: string;
  // Store returns: destination warehouse, returnable challan, gate pass.
  warehouseId?: string | null; warehouseName?: string | null; returnable?: boolean; gatePassNo?: string | null; vehicleNo?: string | null;
  attachments?: Attachment[];
  flow?: 'routed' | 'issue' | null; usageId?: string | null; siteName?: string | null;
  routedBy?: Person; routedAt?: string | null; dispatchedBy?: Person; dispatchedAt?: string | null; receivedBy?: Person; receivedAt?: string | null; resolvedBy?: Person; resolvedAt?: string | null;
  history?: { action: string; by: Person; at: string; note: string }[];
  lines: { id: string; workOrderItemId: string; serialNo: string; description: string; unit: string; qty: number; qtyReceived?: number | null; qtyDispatched?: number | null; qtyBack?: number | null; qtyDamaged?: number; resolution?: 'found' | 'shortage' | 'back_to_site' | null; toWorkOrderItemId: string | null; toSerialNo: string | null }[];
};
export type NewReturn = {
  type: ReturnType; vendorId?: string; toProjectId?: string; reason: string; challanNo?: string;
  warehouseId?: string; returnable?: boolean; vehicleNo?: string;
  lines: { workOrderItemId: string; qty: number; toWorkOrderItemId?: string }[];
};
export type WarehouseChoice = { id: string; code: string; name: string; isCentral: boolean };

export type Usage = {
  workOrderId?: string | null; issuedToName?: string; // a contractor's work order, or the person
  requisitionId?: string | null; contractorName?: string; acknowledgedBy?: string;
  // Recipient acceptance (null on records from before it) and cancellation.
  recipientUserId?: string | null; acceptance?: Acceptance; acceptedAt?: string | null; counted?: boolean; cancelledAt?: string | null; cancelReason?: string;
  id: string; date: string; area: string; note: string; createdBy: Person; createdAt: string;
  lines: { id: string; workOrderItemId: string; serialNo: string; description: string; unit: string; qty: number; qtyReturned?: number; netQty?: number }[];
};
export type Acceptance = 'pending' | 'accepted' | null;
export type IssueReturn = { reason: string; warehouseId?: string; vehicleNo?: string; challanNo?: string; lines: { lineId: string; qty: number }[] };
// One issue (or Work Done) line behind a BOQ line's execution quantity.
export type ExecutionSource = {
  usageId: string; lineId: string; serialNo: string; description: string; unit: string; date: string; kind: 'issue' | 'work_done'; recipient: string; contractor?: string; requisitionNumber: string | null; issuedBy: string;
  qty: number; qtyReturned: number; netQty: number; returnPendingQty: number; returnableQty: number; acceptance: Acceptance; acceptedBy: { id: string; name: string } | null; acceptedAt: string | null; receiverName: string;
  cancelled: { at: string; by: { id: string; name: string } | null; reason: string } | null; counted: boolean; uncountedReason: 'cancelled' | 'no_boq_line' | 'pending_acceptance' | 'no_recipient' | null;
  returns: { returnId: string; number: string; status: ReturnStatus; date: string; requestedQty: number; acceptedQty: number | null; resolution: 'found' | 'shortage' | 'back_to_site' | null }[];
};
// The project store: what came for this project, what was given out and to whom, and what is still lying there.
export type StoreItem = {
  workOrderItemId: string; serialNo: string; description: string; unit: string; came: number; returned: number; given: number; inStore: number;
  boqQty: number; executionQty: number; leftInBoq: number; lastGiven: { person: string; contractor: string; at: string } | null;
  requests: { id: string; number: string; lineId: string; left: number; nextIssue: number }[]; // open requests with material still to give
};
export type ProjectStore = { projectId: string; canGive: boolean; contractors: string[]; items: StoreItem[] };
export type NewUsage = { requisitionId?: string; contractorName?: string; receiverMobile?: string; date: string; area?: string; note?: string; workOrderId?: string; issuedToType?: 'employee' | 'subcontractor' | 'area'; issuedToName?: string; issuedToUserId?: string; acknowledgedBy?: string; returnable?: boolean; lines: { workOrderItemId: string; qty: number }[] };

export type StockCount = {
  id: string; number: string; countedAt: string; note: string; varianceValue?: number; adjustmentId: string | null; createdBy: Person; createdAt: string;
  lines: { workOrderItemId: string; serialNo: string; description: string; unit: string; expectedQty: number; countedQty: number; variance: number; varianceValue?: number; reason: string }[];
};
export type NewStockCount = { note?: string; lines: { workOrderItemId: string; countedQty: number; reason?: string }[] };

export const RETURN_STATUS_LABEL: Record<ReturnStatus, string> = { pending: 'To Count', accepted: 'Confirmed', rejected: 'Rejected', requested: 'Return Asked', routed: 'Ready To Send', dispatched: 'On The Way', received: 'Quantity Matched', discrepancy: 'Came Short' };
export const RETURN_TONE = { pending: 'warning', accepted: 'success', rejected: 'neutral', requested: 'warning', routed: 'info', dispatched: 'info', received: 'success', discrepancy: 'danger' } as const;
