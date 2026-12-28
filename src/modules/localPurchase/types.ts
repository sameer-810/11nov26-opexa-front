// Local purchase (Phase 5): bought from a local shop for a project site, with its bills, payment, approval and receipt.
export type LpStatus = 'pending_approval' | 'sent_back' | 'approved' | 'received' | 'rejected';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'company_account' | 'credit';
export type PaymentStatus = 'paid' | 'unpaid' | 'partly_paid';
export type LpDocKind = 'bill' | 'cash_receipt' | 'tax_invoice' | 'payment_proof' | 'other';
type Person = { id: string; name: string } | null;
export type LpDocument = { id: string; name: string; kind: LpDocKind; contentType: string; size: number; uploadedAt: string };
export type LocalPurchase = {
  id: string; number: string; status: LpStatus; projectId: string; projectName: string | null; siteId: string | null; siteName: string | null;
  workOrderItemId: string | null; materialId: string | null; serialNo: string | null; description: string; itemDescription: string; unit: string; billable: boolean;
  qty: number; qtyReceived: number | null; overBy: number; rate?: number; amount?: number;
  vendorName: string; supplierContact: string; billNo: string; purchaseDate: string; paymentMethod: PaymentMethod; paymentStatus: PaymentStatus; reason: string;
  purchasedBy: Person; createdBy: Person; createdAt: string; approvedBy: Person; approvedAt: string | null; decisionNote: string;
  receivedBy: Person; receivedAt: string | null; receiptNote: string; attachments: LpDocument[];
  history: { action: string; by: Person; at: string; note: string; changes: { field: string; old: unknown; new: unknown }[] }[];
};
export type NewLocalPurchase = {
  siteId?: string; workOrderItemId?: string; materialId?: string; newMaterial?: { name: string; unit: string }; itemDescription?: string;
  qty: number; rate: number; vendorName: string; supplierContact?: string; purchaseDate: string; billNo: string;
  paymentMethod: PaymentMethod; paymentStatus: PaymentStatus; reason: string; receivedNow?: boolean;
};

export const LP_STATUS: Record<LpStatus, { label: string; tone: 'warning' | 'info' | 'success' | 'danger' | 'neutral' }> = {
  pending_approval: { label: 'Waiting', tone: 'warning' }, sent_back: { label: 'Sent Back', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' }, received: { label: 'Approved, At Site', tone: 'success' }, rejected: { label: 'Rejected', tone: 'danger' },
};
export const PAYMENT_METHOD: Record<PaymentMethod, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', bank_transfer: 'Bank', company_account: 'Company Account', credit: 'Pay Later' };
export const PAYMENT_STATUS: Record<PaymentStatus, string> = { paid: 'Paid', unpaid: 'Not Paid', partly_paid: 'Part Paid' };
export const DOC_KIND: Record<LpDocKind, string> = { bill: 'Bill', cash_receipt: 'Cash Receipt', tax_invoice: 'Tax Invoice', payment_proof: 'Payment Proof', other: 'Other' };
// The one word shown for a purchase: an approved one that is paid says so.
export const lpChip = (lp: LocalPurchase) => (['approved', 'received'].includes(lp.status) ? { label: lp.paymentStatus === 'paid' ? 'Paid' : 'Approved', tone: 'success' as const } : LP_STATUS[lp.status]);
