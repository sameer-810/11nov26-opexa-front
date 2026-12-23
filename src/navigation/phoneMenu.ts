import type { Organization, User } from '../modules/auth/types';
import { canSeePayables } from '../modules/supplierPayment/supplierPaymentApi';
import { can, canSeeCosting, canSeeReceivables, hasPayroll, PERMS } from '../shared/permissions';
import type { IconName } from '../shared/ui/Icon';
import type { RootStackParamList } from './types';

export type PhoneMenuItem = { id: string; label: string; icon: IconName; route: keyof RootStackParamList; params?: object };

// Phones have no sidebar: every module that is not already a tab or a quick action opens from the "+" menu.
// Each entry is shown to the same people who could open that module before (test IDs: menu-<id>).
export function phoneMenu(u: User | null, org?: Organization | null): PhoneMenuItem[] {
  const buyer = can(u, PERMS.PURCHASE_MANAGE);
  const manager = can(u, PERMS.PROJECT_MANAGE);
  const self = can(u, PERMS.ATTENDANCE_SELF);
  const stock = manager || buyer || can(u, PERMS.STORE_MANAGE);
  const payroll = hasPayroll(org);
  const items: (PhoneMenuItem | false)[] = [
    stock && { id: 'store', label: 'Store', icon: 'box', route: 'Store' },
    stock && { id: 'returns', label: 'Returns to confirm', icon: 'undo', route: 'Returns' },
    buyer && { id: 'procurement', label: 'Purchase', icon: 'cart', route: 'Procurement' },
    buyer && { id: 'pos', label: 'Purchase orders', icon: 'file', route: 'PurchaseOrders' },
    buyer && { id: 'vendors', label: 'Vendors', icon: 'store', route: 'Vendors' },
    !buyer && can(u, PERMS.SUPPLIER_INVOICE_VERIFY) && { id: 'supplier-invoices', label: 'Supplier invoices', icon: 'file', route: 'SupplierInvoices' },
    manager && { id: 'overboq', label: 'Over BOQ requests', icon: 'alert', route: 'Requisitions', params: { overBoq: 'true' } },
    (manager || can(u, PERMS.RECEIVING_RECORD) || can(u, PERMS.SUPPLIER_INVOICE_VERIFY)) && { id: 'subcontract', label: 'Subcontractors', icon: 'hardhat', route: 'Subcontract' },
    can(u, PERMS.SERVICE_MANAGE) ? { id: 'service', label: 'Service & warranty', icon: 'tool', route: 'Service' } : self && { id: 'service', label: 'My service jobs', icon: 'tool', route: 'Service' },
    can(u, PERMS.SALES_MANAGE) && { id: 'sales', label: 'Sales', icon: 'trend', route: 'Sales' },
    (can(u, PERMS.INVOICE_CREATE) || can(u, PERMS.INVOICE_EDIT)) && { id: 'invoices', label: 'Client invoices', icon: 'receipt', route: 'Invoices' },
    canSeeReceivables(u) && { id: 'receivables', label: 'Receivables', icon: 'rupee', route: 'ClientReceipts' },
    canSeePayables(u) && { id: 'payables', label: 'Supplier payables', icon: 'rupee', route: 'Payables' },
    [PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE, PERMS.REPORTS_VIEW].some((p) => can(u, p)) && { id: 'commitments', label: 'Retention & guarantees', icon: 'shield', route: 'Commitments' },
    (can(u, PERMS.INVOICE_EDIT) || can(u, PERMS.SUPPLIER_INVOICE_VERIFY)) && { id: 'tally', label: 'Tally export', icon: 'upload', route: 'Tally' },
    canSeeCosting(u) && { id: 'costing', label: 'Project costing', icon: 'pie', route: 'Costing' },
    manager && { id: 'overview', label: 'Business overview', icon: 'chart', route: 'Overview' },
    { id: 'expenses', label: 'My expenses', icon: 'wallet', route: 'MyExpenses' },
    payroll && can(u, PERMS.PAYROLL_MANAGE) && { id: 'payroll', label: 'Payroll', icon: 'wallet', route: 'Payroll' },
    payroll && self && { id: 'payslips', label: 'My payslips', icon: 'rupee', route: 'Payslips' },
    can(u, PERMS.ATTENDANCE_VIEW) && { id: 'team-attendance', label: 'Team attendance', icon: 'users', route: 'TeamAttendance' },
    (can(u, PERMS.TEAM_MANAGE) || can(u, PERMS.TEAM_VIEW)) && { id: 'team', label: 'Team', icon: 'users', route: 'Team' },
    { id: 'password', label: 'Change password', icon: 'lock', route: 'ChangePassword' },
  ];
  return items.filter(Boolean) as PhoneMenuItem[];
}
