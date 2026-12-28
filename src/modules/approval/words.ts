import { formatMoney } from '../../shared/format';
import type { PendingApproval } from './api/approvalApi';

const NAMES: Record<string, string> = {
  requisition: 'Material Request', purchase_order: 'Order', transfer: 'Material Transfer', supplier_selection: 'Supplier Choice', po_revision: 'Order Change', boq_baseline: 'BOQ', boq_revision: 'BOQ Change', boq_variation: 'BOQ Change',
  additional_work: 'Extra Work', work_order: 'Contractor Order', work_certificate: 'Contractor Bill', billing: 'Client Bill', expense: 'Voucher', over_receipt: 'Extra Material', supplier_payment: 'Supplier Payment',
  retention_release: 'Held Money', early_billing: 'Early Bill', credit_note: 'Credit Or Debit Note', local_purchase: 'Local Purchase', closure_exception: 'Close Project', attendance_correction: 'Attendance Change',
};
export const typeName = (t: string) => NAMES[t] ?? t.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export const linesText = (n: number) => `${n} ${n === 1 ? 'Line' : 'Lines'}`;
// "MR-0015, 3 Lines", or what it is when there are no lines: "BV-0004, BOQ Change".
export const askedTitle = (a: Pick<PendingApproval, 'transactionNumber' | 'transactionType' | 'pendingLineCount'>) =>
  `${a.transactionNumber}, ${a.pendingLineCount ? linesText(a.pendingLineCount) : typeName(a.transactionType)}`;

export const STATUS: Record<string, [label: string, tone: 'neutral' | 'success' | 'danger' | 'warning']> = {
  pending: ['Waiting', 'warning'], approved: ['Approved', 'success'], rejected: ['Rejected', 'danger'], sent_back: ['Sent Back', 'warning'], cancelled: ['Cancelled', 'neutral'],
};
export const statusOf = (s: string) => STATUS[s] ?? ([typeName(s), 'neutral'] as const);
// ₹79,150 and not ₹79,150.00; paise stay when there are any.
export const rupees = (n: number) => formatMoney(n).replace(/\.00$/, '');
