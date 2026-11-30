// Phase 10 BOQ variation: a request for more of a BOQ line than approved; it counts only once approved.
export type VariationStatus = 'pending_approval' | 'sent_back' | 'approved' | 'rejected' | 'cancelled';
type Person = { id: string; name: string } | null;
export type Variation = {
  id: string; number: string; projectId: string; siteId: string | null; workOrderItemId: string; serialNo: string; description: string; unit: string;
  extraQty: number; boqQty: number; approvedBefore: number; rate?: number; amount?: number; // amounts only for Owner/MD and commercial PMs
  reason: string; status: VariationStatus; requisition: { id: string; number: string } | null;
  requestedBy: Person; approvedBy: Person; approvedAt: string | null; decisionNote: string; createdAt: string;
  history: { action: string; by: Person; at: string; from: string; to: string; note: string }[];
};
export type VariationInput = { workOrderItemId: string; extraQty: number; reason: string; siteId?: string | null };

export const VARIATION_STATUS: Record<VariationStatus, { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  pending_approval: { label: 'Waiting for approval', tone: 'warning' }, sent_back: { label: 'Sent back', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' }, rejected: { label: 'Rejected', tone: 'danger' }, cancelled: { label: 'Cancelled', tone: 'neutral' },
};
