// Phase 10 BOQ variation: plus adds to a BOQ line, minus reduces it; it counts only once approved.
export type VariationStatus = 'draft' | 'pending_approval' | 'sent_back' | 'approved' | 'rejected' | 'cancelled';
type Person = { id: string; name: string; role?: string | null } | null;
export type Variation = {
  id: string; number: string; projectId: string; workOrderItemId: string; serialNo: string; description: string; unit: string;
  extraQty: number; boqQty: number; approvedBefore: number; rate?: number; amount?: number; // amounts only for Owner/MD and commercial PMs
  reason: string; status: VariationStatus; requisition: { id: string; number: string } | null;
  requestedBy: Person; approvedBy: Person; approvedAt: string | null; decisionNote: string; createdAt: string; approver?: Person;
  history: { action: string; by: Person; at: string; from: string; to: string; note: string; revision?: number }[];
  revision?: number; reapprovalRequired?: boolean; approvalRequestId?: string | null; // a change during or after approval makes a new revision
  attachments?: { id: string; name: string; contentType: string; size: number; uploadedAt: string }[];
  name?: string; type?: 'additional' | 'reduced' | 'changed'; boqNumber?: string; originalQty?: number; additionalQty?: number; reducedQty?: number; revisedQty?: number;
  changedQty?: number | null; originalRate?: number; revisedRate?: number | null; changeKind?: string | null; changeNote?: string; engineerRemarks?: string; submittedAt?: string;
};
export type VariationRevision = { extraQty?: number; revisedQty?: number; reason?: string; engineerRemarks?: string };
export type VariationType = 'additional' | 'reduced' | 'changed';
// revisedQty: the line's new TOTAL quantity; the server works out the plus or minus.
export type VariationInput = { workOrderItemId: string; revisedQty?: number; reason: string; type?: VariationType; name?: string; engineerRemarks?: string; changedQty?: number; revisedRate?: number; changeKind?: string; changeNote?: string; draft?: boolean };

export const VARIATION_STATUS: Record<VariationStatus, { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending_approval: { label: 'Waiting', tone: 'warning' }, sent_back: { label: 'Sent Back', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' }, rejected: { label: 'Rejected', tone: 'danger' }, cancelled: { label: 'Cancelled', tone: 'neutral' },
};

// BOQ sheet wording: Draft, Approving, Approved, and a changed variation that waits for approval again.
export const variationChip = (v: Pick<Variation, 'status' | 'reapprovalRequired'>): { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' } =>
  v.reapprovalRequired ? { label: 'Updated – Reapproval Required', tone: 'warning' }
    : v.status === 'pending_approval' ? { label: 'Approving', tone: 'warning' } : VARIATION_STATUS[v.status];

// VAR-0004 is shown as 04.
export const changeNo = (number: string) => String(Number(number.replace(/\D/g, '')) || number).padStart(2, '0');
