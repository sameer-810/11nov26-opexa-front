import type { Organization, User } from '../modules/auth/types';
import { can, canSeeApprovals, PERMS, canSeeCosting, canSeeReceivables, hasPayroll } from '../shared/permissions';
import type { IconName } from '../shared/ui/Icon';
import type { RootStackParamList } from './types';
import { canEnterVouchers, canPayExpenses, canSeeExpenseReport } from '../modules/expense/expenseApi';
import { canSeeActivityLog } from '../modules/activity/activityApi';
import { canSeePayables } from '../modules/supplierPayment/supplierPaymentApi';

export type NavItem = { route: keyof RootStackParamList; label: string; icon: IconName; show: (u: User | null, org?: Organization | null) => boolean; also?: (keyof RootStackParamList)[] };

const any = (u: User | null, perms: string[]) => perms.some((p) => can(u, p));
const always = () => true;
// Who records or follows material received on requests (must match RootNavigator).
export const CHALLAN_VIEWERS = [PERMS.RECEIVING_RECORD, PERMS.STORE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.PURCHASE_MANAGE];
// People who raise, approve, buy, store, receive or report on project material (material requests, BOQ).
const MATERIAL_USERS = [PERMS.REQUISITION_CREATE, PERMS.APPROVAL_ACT, PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.STORE_MANAGE, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW, PERMS.PROJECT_VIEW];
const SITE_USERS = [PERMS.PROJECT_MANAGE, PERMS.PROJECT_VIEW, PERMS.REQUISITION_CREATE, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW];
const SERVICE_USERS = [PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.PROJECT_MANAGE, PERMS.PROJECT_VIEW, PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT];

// Sidebar entries. `show` must match the screen registration in RootNavigator.
export const NAV_ITEMS: NavItem[] = [
  { route: 'Dashboard', label: 'Dashboard', icon: 'home', show: always },
  { route: 'Projects', label: 'Projects', icon: 'folder', show: always, also: ['ProjectDetail', 'NewProject', 'EditProject', 'ProjectTeam', 'BoqImport', 'ProjectLots', 'LotDetail', 'MaterialStatus', 'Usage', 'ProjectBilling', 'ProjectFinance', 'ProjectDocuments', 'ProjectQuantities', 'ProjectMilestones', 'ProjectActivity'] },
  { route: 'Boqs', label: 'BOQ', icon: 'table', show: (u) => any(u, MATERIAL_USERS) },
  { route: 'Sites', label: 'Sites', icon: 'pin', show: (u) => any(u, SITE_USERS), also: ['ProjectSites', 'SiteDetail'] },
  { route: 'Requisitions', label: 'Material requests', icon: 'clipboard', show: (u) => any(u, MATERIAL_USERS), also: ['NewRequisition', 'RequisitionDetail', 'MaterialReceived'] },
  { route: 'Challans', label: 'Delivery challans', icon: 'receipt', show: (u) => any(u, CHALLAN_VIEWERS), also: ['ChallanDetail'] },
  { route: 'Approvals', label: 'Approvals', icon: 'check', show: canSeeApprovals, also: ['ApprovalSettings', 'Delegations'] },
  { route: 'Procurement', label: 'Procurement', icon: 'cart', show: (u) => can(u, PERMS.PURCHASE_MANAGE), also: ['Rfqs', 'NewRfq', 'RfqDetail', 'RfqComparison', 'SelectionDetail', 'FollowUps', 'PendingQuantities', 'PurchaseOrders', 'PurchaseOrderDetail', 'NewPurchaseOrder', 'Vendors', 'VendorDetail', 'VendorRanking'] },
  { route: 'Store', label: 'Store', icon: 'box', show: (u) => any(u, [PERMS.STORE_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE]) },
  // Phase 5: local purchases to approve, receive, pay and check (purchasers, managers, accounts).
  { route: 'AllLocalPurchases', label: 'Local purchases', icon: 'receipt', show: (u) => any(u, [PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.SUPPLIER_INVOICE_VERIFY]) },
  { route: 'Invoices', label: 'Invoices', icon: 'receipt', show: (u) => any(u, [PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT]), also: ['InvoiceForm', 'InvoiceDetail'] },
  { route: 'Subcontract', label: 'Subcontractors', icon: 'hardhat', show: (u) => any(u, [PERMS.PROJECT_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW]) },
  { route: 'Service', label: 'Service & AMC', icon: 'tool', show: (u) => any(u, SERVICE_USERS), also: ['TicketDetail', 'NewTicket', 'ServiceAssets', 'HandoverAmc', 'Customers'] },
  { route: 'Sales', label: 'Sales', icon: 'trend', show: (u) => can(u, PERMS.SALES_MANAGE), also: ['NewLead', 'LeadDetail', 'QuoteForm'] },
  { route: 'MyExpenses', label: 'My expenses', icon: 'wallet', show: (u) => Boolean(u) && u?.role !== 'contractor', also: ['NewExpense', 'ExpenseForm', 'ExpenseCategories'] },
  { route: 'ClientReceipts', label: 'Receivables', icon: 'rupee', show: (u) => canSeeReceivables(u), also: ['ClientLedger', 'Notes'] },
  { route: 'Payables', label: 'Supplier payables', icon: 'rupee', show: canSeePayables, also: ['SupplierPayments', 'SupplierPaymentForm', 'SupplierPaymentDetail', 'SupplierLedger'] },
  { route: 'ExpensesToPay', label: 'Expenses to pay', icon: 'rupee', show: canPayExpenses },
  { route: 'ExpenseReport', label: 'Expense report', icon: 'funnel', show: canSeeExpenseReport },
  // P7: HR and money screens get their own entries (must match RootNavigator).
  { route: 'Vouchers', label: 'Vouchers', icon: 'wallet', show: (u) => canSeeExpenseReport(u) || canEnterVouchers(u) },
  { route: 'Attendance', label: 'Attendance', icon: 'clock', show: (u) => can(u, PERMS.ATTENDANCE_SELF), also: ['TeamAttendance', 'AttendanceReport', 'AttendanceCalendar'] },
  { route: 'Payroll', label: 'Payroll', icon: 'rupee', show: (u, org) => can(u, PERMS.PAYROLL_MANAGE) && hasPayroll(org), also: ['PayrollRun', 'PayrollPeople'] },
  { route: 'Costing', label: 'Costing', icon: 'pie', show: (u) => canSeeCosting(u), also: ['ProjectCost'] },
  { route: 'Overview', label: 'Analytics', icon: 'chart', show: (u) => can(u, PERMS.PROJECT_MANAGE) && can(u, PERMS.COMMERCIAL_VIEW) },
  { route: 'ActivityLog', label: 'Activity log', icon: 'shield', show: canSeeActivityLog },
  { route: 'Team', label: 'Team', icon: 'users', show: (u) => can(u, PERMS.TEAM_MANAGE) || can(u, PERMS.TEAM_VIEW), also: ['AddMember', 'MemberDetail'] },
  { route: 'Units', label: 'Unit conversion', icon: 'layers', show: always },
  { route: 'Settings', label: 'Settings', icon: 'sliders', show: (u) => can(u, PERMS.SETTINGS_MANAGE) },
];

export const activeItem = (route: string | undefined) =>
  NAV_ITEMS.find((i) => i.route === route || i.also?.includes(route as keyof RootStackParamList))?.route;
