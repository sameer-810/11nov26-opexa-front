import type { User } from '../modules/auth/types';
import { can, canSeeApprovals, canSeeCosting, PERMS } from '../shared/permissions';
import type { IconName } from '../shared/ui/Icon';
import { CHALLAN_VIEWERS, NAV_ITEMS } from './navItems';
import type { RootStackParamList } from './types';

type Route = keyof RootStackParamList;
// One entry of the project workspace menu. Each opens an existing screen for the selected project: the project id
// goes in the route, and the server limits every list to that project.
export type ProjectNavItem = { key: string; label: string; icon: IconName; route: Route; params: (projectId: string) => Record<string, string>; show: (u: User | null) => boolean; also?: Route[] };

const id = (projectId: string) => ({ id: projectId });
const pid = (projectId: string) => ({ projectId });
const any = (u: User | null, perms: string[]) => perms.some((p) => can(u, p));
const always = () => true;

// `show` must match the screen registration in RootNavigator.
export const PROJECT_NAV: ProjectNavItem[] = [
  { key: 'overview', label: 'Project Overview', icon: 'home', route: 'ProjectWorkspace', params: id, show: always, also: ['EditProject', 'ProjectTeam', 'SiteDetail', 'ProjectClosing', 'ProjectMilestones'] },
  { key: 'boq', label: 'BOQ', icon: 'table', route: 'ProjectDetail', params: id, show: always, also: ['BoqImport'] },
  { key: 'variations', label: 'BOQ Changes', icon: 'swap', route: 'ProjectVariations', params: id, show: always },
  { key: 'requests', label: 'Material Requests', icon: 'clipboard', route: 'Requisitions', params: pid, show: always, also: ['NewRequisition', 'RequisitionDetail', 'RequestMaterials', 'MrImport'] },
  { key: 'procurement', label: 'Procurement', icon: 'cart', route: 'Procurement', params: pid, show: (u) => can(u, PERMS.PURCHASE_MANAGE) },
  { key: 'purchase-orders', label: 'Purchase Orders', icon: 'receipt', route: 'PurchaseOrders', params: pid, show: (u) => any(u, [PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE]) },
  { key: 'receiving', label: 'Material Receiving', icon: 'truck', route: 'ProjectLots', params: id, show: always, also: ['LotDetail'] },
  { key: 'local-purchases', label: 'Local Purchase', icon: 'cart', route: 'LocalPurchases', params: id, show: always, also: ['LocalPurchaseDetail'] },
  { key: 'challans', label: 'Delivery Challans', icon: 'file', route: 'Challans', params: pid, show: (u) => any(u, CHALLAN_VIEWERS), also: ['ChallanDetail', 'MaterialReceived', 'ChallanImport'] },
  { key: 'store', label: 'Project Store', icon: 'store', route: 'ProjectStore', params: pid, show: always, also: ['StockCount'] },
  { key: 'tools', label: 'Tools', icon: 'tool', route: 'ProjectTools', params: pid, show: always },
  { key: 'products', label: 'Material Status', icon: 'box', route: 'MaterialStatus', params: id, show: always },
  { key: 'returns', label: 'Material Issue and Returns', icon: 'undo', route: 'ProjectReturns', params: id, show: always, also: ['NewReturn', 'ReturnDetail'] },
  { key: 'attendance', label: 'Labour and Attendance', icon: 'hardhat', route: 'TeamAttendance', params: pid, show: (u) => can(u, PERMS.ATTENDANCE_VIEW) },
  { key: 'subcontract', label: 'Subcontractors', icon: 'users', route: 'Subcontract', params: pid, show: (u) => any(u, [PERMS.PROJECT_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW]) },
  { key: 'execution', label: 'Project Execution', icon: 'tool', route: 'Usage', params: id, show: always },
  { key: 'site-check', label: 'Site Check', icon: 'flag', route: 'SiteVerification', params: id, show: always },
  { key: 'measurement', label: 'Measurement and Progress', icon: 'trend', route: 'ProjectQuantities', params: id, show: always },
  { key: 'vouchers', label: 'Expenses and Vouchers', icon: 'wallet', route: 'Vouchers', params: (p) => ({ scope: p, tab: 'project' }), show: always },
  { key: 'costing', label: 'Project Costing', icon: 'pie', route: 'ProjectCost', params: id, show: canSeeCosting, also: ['ProjectCostLedger', 'ProjectFinance'] },
  { key: 'billing', label: 'Client Billing', icon: 'rupee', route: 'ProjectBilling', params: id, show: (u) => any(u, [PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT]) || (can(u, PERMS.PROJECT_MANAGE) && canSeeCosting(u)) },
  { key: 'testing', label: 'Testing and Commissioning', icon: 'check', route: 'ProjectCommissioning', params: id, show: always },
  { key: 'documents', label: 'Documents', icon: 'folder', route: 'ProjectDocuments', params: id, show: always },
  { key: 'approvals', label: 'Project Approvals', icon: 'shield', route: 'Approvals', params: pid, show: canSeeApprovals },
  { key: 'reminders', label: 'Project Reminders', icon: 'clock', route: 'Reminders', params: pid, show: always },
  { key: 'handover', label: 'Handover and AMC', icon: 'layers', route: 'HandoverAmc', params: id, show: (u) => any(u, [PERMS.PROJECT_MANAGE, PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.PROJECT_VIEW, PERMS.REPORTS_VIEW]) },
  { key: 'activity', label: 'Project Activity History', icon: 'clock', route: 'ProjectActivity', params: id, show: always },
  { key: 'reports', label: 'Project Reports', icon: 'chart', route: 'ProjectReports', params: id, show: always, also: ['ProjectClosing'] },
];

// The project's pages in the ten sections people think in. Presentation only: every key is a PROJECT_NAV entry, in one
// section. "Team" has no page of its own in the menu; the workspace shows the people there.
export type ProjectSectionKey = 'overview' | 'boq' | 'materials' | 'procurement' | 'execution' | 'measurements' | 'finance' | 'documents' | 'team' | 'activity';
export const PROJECT_SECTIONS: { key: ProjectSectionKey; label: string; icon: IconName; items: string[] }[] = [
  { key: 'overview', label: 'Overview', icon: 'home', items: ['overview', 'approvals', 'reminders'] },
  { key: 'boq', label: 'BOQ & Variations', icon: 'table', items: ['boq', 'variations'] },
  { key: 'materials', label: 'Materials', icon: 'box', items: ['requests', 'products', 'store', 'tools', 'returns'] },
  { key: 'procurement', label: 'Procurement', icon: 'cart', items: ['procurement', 'purchase-orders', 'receiving', 'challans', 'local-purchases'] },
  { key: 'execution', label: 'Site Execution', icon: 'tool', items: ['execution', 'site-check', 'attendance', 'subcontract', 'testing', 'handover'] },
  { key: 'measurements', label: 'Measurements', icon: 'ruler', items: ['measurement'] },
  { key: 'finance', label: 'Billing & Finance', icon: 'rupee', items: ['billing', 'costing', 'vouchers'] },
  { key: 'documents', label: 'Documents', icon: 'folder', items: ['documents', 'reports'] },
  { key: 'team', label: 'Team', icon: 'users', items: [] },
  { key: 'activity', label: 'Activity History', icon: 'clock', items: ['activity'] },
];
// What this person may open, section by section (sections with nothing to open are left out).
export const projectSections = (u: User | null) => PROJECT_SECTIONS
  .map((s) => ({ ...s, items: s.items.map((k) => PROJECT_NAV.find((i) => i.key === k)).filter((i): i is ProjectNavItem => !!i && i.show(u)) }));

type Params = Record<string, unknown> | undefined;
const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

// Screens whose `id` is something other than a project (a request, a lot, a person...).
const PROJECT_ID_ROUTES = new Set<string>(['StockCount', ...(PROJECT_NAV.filter((i) => i.params === id).flatMap((i) => [i.route, ...(i.also ?? [])]).filter((r) => !['RequisitionDetail', 'LotDetail', 'RequestMaterials', 'NewRequisition', 'MrImport', 'ReturnDetail', 'LocalPurchaseDetail', 'ChallanDetail', 'MaterialReceived', 'ChallanImport'].includes(r)))]);
const TOP_LEVEL = new Set<string>([...NAV_ITEMS.map((i) => i.route), 'Notifications']);

// The project a route belongs to, if it names one.
export function projectIdOf(route: string | undefined, params: Params): string | null {
  if (!route) return null;
  if (route === 'Vouchers') return params?.tab === 'project' || params?.view === 'project' ? str(params?.scope) : null;
  return str(params?.projectId) ?? (PROJECT_ID_ROUTES.has(route) ? str(params?.id) : null);
}

/**
 * The active project after a navigation. A route that names a project selects it; a company menu page opened without
 * a project leaves the workspace; any other page (a request, a lot, a form) keeps the project it was opened from.
 */
export function nextProject(current: string | null, route: string | undefined, params: Params): string | null {
  const named = projectIdOf(route, params);
  if (named) return named;
  return route && TOP_LEVEL.has(route) ? null : current;
}

export const activeProjectItem = (route: string | undefined) => PROJECT_NAV.find((i) => i.route === route || i.also?.includes(route as Route))?.key;
