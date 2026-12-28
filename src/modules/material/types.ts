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
  flow?: 'routed' | null; siteName?: string | null;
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
  id: string; date: string; area: string; note: string; createdBy: Person; createdAt: string;
  lines: { workOrderItemId: string; serialNo: string; description: string; unit: string; qty: number }[];
};
// The project store: what came for this project, what was given out and to whom, and what is still lying there.
export type StoreItem = {
  workOrderItemId: string; serialNo: string; description: string; unit: string; came: number; returned: number; given: number; inStore: number;
  boqQty: number; executionQty: number; leftInBoq: number; lastGiven: { person: string; contractor: string; at: string } | null;
  requests: { id: string; number: string; lineId: string; left: number; nextIssue: number }[]; // open requests with material still to give
};
export type ProjectStore = { projectId: string; canGive: boolean; contractors: string[]; items: StoreItem[] };
export type NewUsage = { requisitionId?: string; contractorName?: string; receiverMobile?: string; date: string; area?: string; note?: string; workOrderId?: string; issuedToType?: 'employee' | 'subcontractor' | 'area'; issuedToName?: string; acknowledgedBy?: string; returnable?: boolean; lines: { workOrderItemId: string; qty: number }[] };

export type StockCount = {
  id: string; number: string; countedAt: string; note: string; varianceValue?: number; adjustmentId: string | null; createdBy: Person; createdAt: string;
  lines: { workOrderItemId: string; serialNo: string; description: string; unit: string; expectedQty: number; countedQty: number; variance: number; varianceValue?: number; reason: string }[];
};
export type NewStockCount = { note?: string; lines: { workOrderItemId: string; countedQty: number; reason?: string }[] };

export const RETURN_TYPE_LABEL: Record<ReturnType, string> = { store: 'Back to store', vendor: 'Back to vendor', transfer: 'To another project' };
export const RETURN_STATUS_LABEL: Record<ReturnStatus, string> = { pending: 'Waiting to confirm', accepted: 'Confirmed', rejected: 'Rejected', requested: 'Requested', routed: 'Purchaser routed', dispatched: 'Dispatched', received: 'Received', discrepancy: 'Discrepancy' };
export const RETURN_TONE = { pending: 'warning', accepted: 'success', rejected: 'neutral', requested: 'warning', routed: 'info', dispatched: 'info', received: 'success', discrepancy: 'danger' } as const;
