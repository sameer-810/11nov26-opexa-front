import type { Organization, User } from '../modules/auth/types';
import { can, canSeeReceivables, hasPayroll, PERMS } from '../shared/permissions';
import { canSeePayables } from '../modules/supplierPayment/supplierPaymentApi';
import type { RootStackParamList } from './types';

type Route = keyof RootStackParamList;
export type HubTab = { route: Route; label: string; show: (u: User | null, org?: Organization | null) => boolean; also?: Route[] };
export type HubKey = 'finance' | 'hr';

// Pages grouped under one sidebar entry, shown as tabs. Each tab keeps its own screen, route and permission
// (the same rules RootNavigator registers the screens with), so nothing behind a tab changes.
export const HUBS: Record<HubKey, { label: string; tabs: HubTab[] }> = {
  finance: {
    label: 'Finance',
    tabs: [
      { route: 'Sales', label: 'Sales', show: (u) => can(u, PERMS.SALES_MANAGE), also: ['NewLead', 'LeadDetail', 'QuoteForm'] },
      { route: 'Invoices', label: 'Invoices', show: (u) => can(u, PERMS.INVOICE_CREATE) || can(u, PERMS.INVOICE_EDIT), also: ['InvoiceForm', 'InvoiceDetail'] },
      { route: 'ClientReceipts', label: 'Receivables', show: (u) => canSeeReceivables(u), also: ['ClientLedger', 'Notes'] },
      { route: 'Payables', label: 'Supplier Payables', show: canSeePayables, also: ['SupplierPayments', 'SupplierPaymentForm', 'SupplierPaymentDetail', 'SupplierLedger'] },
      // Purchasers reach supplier invoices from Purchase; this tab is for accounts staff who verify them.
      { route: 'SupplierInvoices', label: 'Supplier Invoices', show: (u) => can(u, PERMS.SUPPLIER_INVOICE_VERIFY) && !can(u, PERMS.PURCHASE_MANAGE), also: ['SupplierInvoiceDetail'] },
      { route: 'Commitments', label: 'Retention & Guarantees', show: (u) => [PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE, PERMS.REPORTS_VIEW].some((p) => can(u, p)) },
      { route: 'Tally', label: 'Tally Export', show: (u) => can(u, PERMS.INVOICE_EDIT) || can(u, PERMS.SUPPLIER_INVOICE_VERIFY) },
      // Everyone else claims expenses from Vouchers; a contractor login has no Vouchers entry in the menu.
      { route: 'MyExpenses', label: 'My Expenses', show: (u) => u?.role === 'contractor' },
    ],
  },
  hr: {
    label: 'HR & Payroll',
    tabs: [
      { route: 'Attendance', label: 'Attendance', show: (u) => can(u, PERMS.ATTENDANCE_SELF), also: ['AttendanceCalendar'] },
      { route: 'TeamAttendance', label: 'Team Attendance', show: (u) => can(u, PERMS.ATTENDANCE_VIEW), also: ['AttendanceReport'] },
      { route: 'Payroll', label: 'Payroll', show: (u, org) => can(u, PERMS.PAYROLL_MANAGE) && hasPayroll(org), also: ['PayrollRun', 'PayrollPeople'] },
      { route: 'Payslips', label: 'My Payslips', show: (u, org) => can(u, PERMS.ATTENDANCE_SELF) && hasPayroll(org) },
    ],
  },
};

export const hubTabs = (key: HubKey, u: User | null, org?: Organization | null) => HUBS[key].tabs.filter((t) => t.show(u, org));
