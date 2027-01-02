import type { Organization, User } from '../modules/auth/types';
import { can, canSeeApprovals, PERMS, canSeeCosting } from '../shared/permissions';
import type { IconName } from '../shared/ui/Icon';
import type { RootStackParamList } from './types';
import { canSeeActivityLog } from '../modules/activity/activityApi';
import { HUBS, hubTabs, type HubKey } from './hubs';
import { GPS_ROLES } from '../modules/team/access';

// `id` names a grouped entry (testID nav-<id>); `to` is where it opens when that depends on what the person may see.
export type NavItem = { route: keyof RootStackParamList; label: string; icon: IconName; show: (u: User | null, org?: Organization | null) => boolean; also?: (keyof RootStackParamList)[]; id?: string; to?: (u: User | null, org?: Organization | null) => keyof RootStackParamList };

const any = (u: User | null, perms: string[]) => perms.some((p) => can(u, p));
const always = () => true;
// One entry for a grouped page: shown when any of its tabs is, opens the first tab the person may use.
const hubItem = (key: HubKey, id: string, icon: IconName): NavItem => {
  const [first, ...rest] = HUBS[key].tabs;
  return { id, route: first.route, label: HUBS[key].label, icon, show: (u, org) => hubTabs(key, u, org).length > 0, to: (u, org) => hubTabs(key, u, org)[0]?.route ?? first.route, also: [...(first.also ?? []), ...rest.flatMap((t) => [t.route, ...(t.also ?? [])])] };
};
// Who records or follows material received on requests (must match RootNavigator).
export const CHALLAN_VIEWERS = [PERMS.RECEIVING_RECORD, PERMS.STORE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.PURCHASE_MANAGE];
// People who raise, approve, buy, store, receive or report on project material (material requests, BOQ).
const MATERIAL_USERS = [PERMS.REQUISITION_CREATE, PERMS.APPROVAL_ACT, PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.STORE_MANAGE, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW, PERMS.PROJECT_VIEW];
const SERVICE_USERS = [PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.PROJECT_MANAGE, PERMS.PROJECT_VIEW, PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT];

// Sidebar entries. `show` must match the screen registration in RootNavigator.
export const NAV_ITEMS: NavItem[] = [
  { route: 'Dashboard', label: 'Dashboard', icon: 'home', show: always },
  { route: 'Projects', label: 'Projects', icon: 'folder', show: always, also: ['ProjectDetail', 'ProjectWorkspace', 'ProjectReports', 'SiteDetail', 'ProjectStore', 'NewProject', 'EditProject', 'ProjectTeam', 'BoqImport', 'ProjectLots', 'LotDetail', 'MaterialStatus', 'Usage', 'ProjectBilling', 'ProjectFinance', 'ProjectDocuments', 'ProjectQuantities', 'ProjectMilestones', 'ProjectActivity'] },
  { route: 'Boqs', label: 'BOQ', icon: 'table', show: (u) => any(u, MATERIAL_USERS) },
  { route: 'Requisitions', label: 'Material requests', icon: 'clipboard', show: (u) => any(u, MATERIAL_USERS), also: ['NewRequisition', 'RequisitionDetail', 'MaterialReceived'] },
  { route: 'Challans', label: 'Delivery challans', icon: 'receipt', show: (u) => any(u, CHALLAN_VIEWERS), also: ['ChallanDetail'] },
  { route: 'Reminders', label: 'Reminders', icon: 'clock', show: (u) => Boolean(u) },
  { route: 'Approvals', label: 'Approvals', icon: 'check', show: canSeeApprovals, also: ['ApprovalSettings', 'Delegations'] },
  { route: 'Procurement', label: 'Purchase', icon: 'cart', show: (u) => can(u, PERMS.PURCHASE_MANAGE), also: ['Rfqs', 'NewRfq', 'RfqDetail', 'RfqComparison', 'SelectionDetail', 'FollowUps', 'PendingQuantities', 'PurchaseOrders', 'PurchaseOrderDetail', 'NewPurchaseOrder', 'Vendors', 'VendorDetail', 'VendorRanking'] },
  { route: 'Store', label: 'Store', icon: 'box', show: (u) => any(u, [PERMS.STORE_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE]) },
  { route: 'Subcontract', label: 'Contractors', icon: 'hardhat', show: (u) => any(u, [PERMS.PROJECT_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW]) },
  { route: 'Service', label: 'Service & AMC', icon: 'tool', show: (u) => any(u, SERVICE_USERS), also: ['TicketDetail', 'NewTicket', 'ServiceAssets', 'HandoverAmc', 'Customers'] },
  // Staff outside the service team still get the complaints assigned to them.
  { id: 'MyServiceJobs', route: 'Service', label: 'My service jobs', icon: 'tool', show: (u) => can(u, PERMS.ATTENDANCE_SELF) && !any(u, SERVICE_USERS), also: ['TicketDetail'] },
  // Vouchers: General, Project and Local Purchase tabs (my expenses, expenses to pay, the expense report and local
  // purchases all open from it). Finance and HR & Payroll group their pages as tabs (see hubs.ts).
  { route: 'Vouchers', label: 'Vouchers', icon: 'wallet', show: (u) => Boolean(u) && u?.role !== 'contractor', also: ['MyExpenses', 'NewExpense', 'ExpenseForm', 'ExpenseCategories', 'ExpensesToPay', 'ExpenseReport', 'AllLocalPurchases', 'LocalPurchaseDetail'] },
  hubItem('finance', 'Finance', 'rupee'),
  hubItem('hr', 'HR', 'clock'),
  { route: 'Costing', label: 'Costing', icon: 'pie', show: (u) => canSeeCosting(u), also: ['ProjectCost'] },
  { route: 'Overview', label: 'Analytics', icon: 'chart', show: (u) => can(u, PERMS.PROJECT_MANAGE) && can(u, PERMS.COMMERCIAL_VIEW) },
  { route: 'ActivityLog', label: 'Activity log', icon: 'shield', show: canSeeActivityLog },
  { route: 'Team', label: 'Team', icon: 'users', show: (u) => can(u, PERMS.TEAM_MANAGE) || can(u, PERMS.TEAM_VIEW), also: ['AddMember', 'MemberDetail'] },
  { route: 'GpsTracking', label: 'GPS tracking', icon: 'users', show: (u) => !!u && GPS_ROLES.includes(u.role) },
  { route: 'RouteHistory', label: 'Route history', icon: 'users', show: (u) => !!u && GPS_ROLES.includes(u.role) },
  { route: 'Units', label: 'Unit management', icon: 'layers', show: always },
  { route: 'Settings', label: 'Settings', icon: 'sliders', show: (u) => can(u, PERMS.SETTINGS_MANAGE) },
];

// Menu groups, in the order they are shown (desktop sidebar and the phone's More sheet). Grouping is presentation
// only: every entry keeps its own route and its own rule for who sees it.
export const NAV_GROUPS = ['Dashboard', 'BOQ', 'Material Request', 'Purchase', 'Store', 'Site Work', 'Bills', 'People', 'Analysis', 'Settings'] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];
const GROUP_OF: Record<string, NavGroup> = {
  Dashboard: 'Dashboard', Projects: 'Dashboard', Approvals: 'Dashboard', Reminders: 'Dashboard', ActivityLog: 'Dashboard',
  Boqs: 'BOQ', Requisitions: 'Material Request', Procurement: 'Purchase',
  Store: 'Store', Challans: 'Store', Returns: 'Store',
  Subcontract: 'Site Work', Service: 'Site Work', MyServiceJobs: 'Site Work',
  Vouchers: 'Bills', Finance: 'Bills',
  HR: 'People', Team: 'People',
  Costing: 'Analysis', Overview: 'Analysis',
};
export const groupOf = (i: NavItem): NavGroup => GROUP_OF[i.id ?? i.route] ?? 'Settings';
export const groupedNav = (items: NavItem[]) => NAV_GROUPS.map((group) => ({ group, items: items.filter((i) => groupOf(i) === group) })).filter((g) => g.items.length);
// The group of any page, through the menu entry it belongs to.
export const groupOfRoute = (route: string): NavGroup => {
  if (GROUP_OF[route]) return GROUP_OF[route];
  const item = NAV_ITEMS.find((i) => i.route === route || i.also?.includes(route as keyof RootStackParamList));
  return item ? groupOf(item) : 'Settings';
};

export const activeItem = (route: string | undefined) =>
  NAV_ITEMS.find((i) => i.route === route || i.also?.includes(route as keyof RootStackParamList))?.route;
