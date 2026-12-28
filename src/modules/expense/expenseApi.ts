import { api, apiBlob } from '../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../requisition/api/requisitionApi';
import type { Attachment } from '../requisition/types';
import type { User } from '../auth/types';
import { can, PERMS } from '../../shared/permissions';

export type ExpenseStatus = 'draft' | 'submitted' | 'sent_back' | 'rejected' | 'approved' | 'paid' | 'void';
export type PaymentMode = 'cash' | 'bank' | 'upi';
export type Expense = {
  id: string; number: string | null; status: ExpenseStatus; direct: boolean; date: string; amount: number; category: string; categoryId: string | null;
  note: string; billNo: string; projectId: string | null; projectName: string | null; projectCode: string | null;
  employee: { id: string | null; name: string | null } | null; attachments: Attachment[]; reviewComment: string; approvalRequestId: string | null;
  submittedAt: string | null; payment: { mode: PaymentMode; reference: string; paidDate: string } | null;
  voided: { reason: string; at: string; tallyReversedAt: string | null } | null; createdAt: string;
  kind: VoucherKind; entryType: EntryType; side: 'debit' | 'credit'; payee: string; remarks: string; paymentStatus: 'paid' | 'unpaid' | null; allocatedFromId: string | null;
};
// P5 voucher ledger.
export type VoucherKind = 'project' | 'general';
export type EntryType = 'expense' | 'advance' | 'recovery' | 'allocation';
export type EntryInput = { entryType: Exclude<EntryType, 'allocation'>; date: string; amount: number; categoryId?: string; payee: string; note?: string; billNo?: string; projectId?: string | null; mode: PaymentMode; reference?: string };
export type LedgerFilters = { scope: string; from?: string; to?: string; q?: string; entryType?: EntryType };
export type LedgerLine = { sr: number; id: string; number: string | null; date: string; entryType: EntryType; status: ExpenseStatus; paymentStatus: 'paid' | 'unpaid' | null; particular: string; projectCode: string | null; payee?: string; dr: number | null; cr: number | null; balance: number | null; mode: string; reference: string;
  // Whose own voucher it is; null when the office paid it straight away.
  person?: { id: string | null; name: string | null } | null; note?: string; category?: string; projectId?: string | null; projectName?: string | null; paidDate?: string | null };
export type VoucherLedger = { scope: { id: string; code?: string; label: string }; rows: LedgerLine[]; totals: { dr: number; cr: number; balance: number; advances: number; recoveries: number; advancesOutstanding: number; unpaid: number } };
export const ENTRY_LABEL: Record<EntryType, string> = { expense: 'Expense', advance: 'Advance given', recovery: 'Advance taken back', allocation: 'Moved to a project' };
export const canEnterVouchers = (u: User | null | undefined) => canPayExpenses(u) || can(u, PERMS.PROJECT_MANAGE);
export type ExpenseCategory = { id: string; name: string; receiptRequired: boolean; tallyLedger: string; isActive: boolean };
export type ExpenseInput = { categoryId: string; amount: number; date: string; projectId: string | null; note: string; billNo?: string };
export type ReportFilters = { from?: string; to?: string; employeeId?: string; projectId?: string; category?: string; status?: ExpenseStatus };
export type ExpenseReport = {
  rows: Expense[]; total: { count: number; amount: number };
  byCategory: { category: string; count: number; amount: number }[];
  byProject: { projectId: string | null; project: string; count: number; amount: number }[];
};

export const STATUS_LABEL: Record<ExpenseStatus, string> = { draft: 'Not sent', submitted: 'Waiting', sent_back: 'Sent back', rejected: 'Rejected', approved: 'Approved', paid: 'Paid', void: 'Cancelled' };
export const MODE_LABEL: Record<PaymentMode, string> = { cash: 'cash', bank: 'bank', upi: 'UPI' };
export const statusTone = (s: ExpenseStatus): 'success' | 'info' | 'warning' | 'danger' | 'neutral' => (s === 'paid' || s === 'approved' ? 'success' : s === 'submitted' || s === 'sent_back' ? 'warning' : s === 'rejected' ? 'danger' : 'neutral');

// Accounts: whoever exports to Tally pays expense vouchers (same rule as the API).
export const canPayExpenses = (u: User | null | undefined) => can(u, PERMS.INVOICE_EDIT) || can(u, PERMS.SUPPLIER_INVOICE_VERIFY);
export const canSeeExpenseReport = (u: User | null | undefined) => canPayExpenses(u) || can(u, PERMS.REPORTS_VIEW);

const qs = (f: ReportFilters | LedgerFilters) => {
  const q = Object.entries(f).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return q ? `?${q}` : '';
};

export const expenseApi = {
  categories: (all = false) => api<ExpenseCategory[]>(`/expenses/categories${all ? '?all=true' : ''}`),
  addCategory: (body: { name: string; receiptRequired?: boolean; tallyLedger?: string }) => api<ExpenseCategory>('/expenses/categories', { method: 'POST', body }),
  updateCategory: (id: string, body: Partial<Omit<ExpenseCategory, 'id'>>) => api<ExpenseCategory>(`/expenses/categories/${id}`, { method: 'PATCH', body }),
  mine: () => api<Expense[]>('/expenses/mine'),
  get: (id: string) => api<Expense>(`/expenses/${id}`),
  create: (body: ExpenseInput) => api<Expense>('/expenses', { method: 'POST', body }),
  update: (id: string, body: ExpenseInput) => api<Expense>(`/expenses/${id}`, { method: 'PUT', body }),
  discard: (id: string) => api<{ discarded: boolean }>(`/expenses/${id}`, { method: 'DELETE' }),
  submit: (id: string) => api<Expense>(`/expenses/${id}/submit`, { method: 'POST' }),
  pay: (id: string, body: { mode: PaymentMode; reference?: string; paidDate: string }) => api<Expense>(`/expenses/${id}/pay`, { method: 'POST', body }),
  void: (id: string, reason: string) => api<Expense>(`/expenses/${id}/void`, { method: 'POST', body: { reason } }),
  addAttachment: (id: string, picked: PickedFile) => api<Expense>(`/expenses/${id}/attachments`, { method: 'POST', body: attachmentForm(picked) }),
  removeAttachment: (id: string, docId: string) => api<Expense>(`/expenses/${id}/attachments/${docId}`, { method: 'DELETE' }),
  downloadAttachment: (id: string, a: Pick<Attachment, 'id'>) => apiBlob(`/expenses/${id}/attachments/${a.id}`),
  report: (f: ReportFilters) => api<ExpenseReport>(`/expenses/report${qs(f)}`),
  reportExcel: (f: ReportFilters) => apiBlob(`/expenses/report.xlsx${qs(f)}`),
  ledger: (f: LedgerFilters) => api<VoucherLedger>(`/expenses/ledger${qs(f)}`),
  ledgerExcel: (f: LedgerFilters) => apiBlob(`/expenses/ledger.xlsx${qs(f)}`),
  ledgerPrintLink: (f: LedgerFilters) => api<{ url: string }>(`/expenses/ledger/print-link${qs(f)}`),
  addEntry: (body: EntryInput) => api<Expense>('/expenses/entries', { method: 'POST', body }),
  allocate: (id: string, body: { projectId: string; amount: number; date?: string; note?: string }) => api<Expense>(`/expenses/${id}/allocate`, { method: 'POST', body }),
};

// The accountant's entries keep types like "labour-contract"; they read and add up like the others.
export const typeName = (type: string) => { const t = type.replace(/-/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
