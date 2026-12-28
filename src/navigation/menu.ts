import type { Organization, User } from '../modules/auth/types';
import { can, PERMS } from '../shared/permissions';
import type { IconName } from '../shared/ui/Icon';
import { hubTabs, HUBS } from './hubs';
import { NAV_ITEMS } from './navItems';
import { PROJECT_NAV } from './projectNav';
import type { RootStackParamList } from './types';

type Route = keyof RootStackParamList;
export type MenuEntry = { id: string; label: string; route: Route; params?: Record<string, string>; also?: Route[] };
export type MenuSection = { key: SectionKey; label: string; icon: IconName; items: MenuEntry[] };
export type SectionKey = 'dashboard' | 'boq' | 'request' | 'purchase' | 'store' | 'site' | 'bills' | 'people' | 'analysis' | 'settings';

// The nine parts of the app, the same for the whole company and inside one project, plus Settings.
export const SECTIONS: { key: SectionKey; label: string; icon: IconName }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'home' },
  { key: 'boq', label: 'BOQ', icon: 'table' },
  { key: 'request', label: 'Material Request', icon: 'clipboard' },
  { key: 'purchase', label: 'Purchase', icon: 'cart' },
  { key: 'store', label: 'Store', icon: 'box' },
  { key: 'site', label: 'Site Work', icon: 'tool' },
  { key: 'bills', label: 'Bills', icon: 'receipt' },
  { key: 'people', label: 'People', icon: 'users' },
  { key: 'analysis', label: 'Analysis', icon: 'chart' },
  { key: 'settings', label: 'Settings', icon: 'sliders' },
];

type Rule = (u: User | null, org?: Organization | null) => boolean;
const any = (...perms: string[]): Rule => (u) => perms.some((p) => can(u, p));
const always: Rule = () => true;
// Who may open a page: the rule the page already has in the menu or its tabs.
const nav = (route: Route): Rule => (u, org) => NAV_ITEMS.some((i) => i.route === route && i.show(u, org));
const tab = (hub: 'finance' | 'hr', route: Route): Rule => (u, org) => hubTabs(hub, u, org).some((t) => t.route === route);
const alsoOf = (route: Route): Route[] => [...NAV_ITEMS.filter((i) => !i.id && i.route === route), ...HUBS.finance.tabs.filter((t) => t.route === route), ...HUBS.hr.tabs.filter((t) => t.route === route)].flatMap((i) => i.also ?? []);
const buyer = any(PERMS.PURCHASE_MANAGE);
const stock = any(PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.STORE_MANAGE);

// All Projects: company pages. Each rule matches the page's registration in RootNavigator.
const COMPANY: Record<SectionKey, [label: string, route: Route, show: Rule, params?: Record<string, string>][]> = {
  dashboard: [['All Projects', 'Dashboard', always], ['Approvals', 'Approvals', nav('Approvals')], ['Reminders', 'Reminders', nav('Reminders')], ['History', 'ActivityLog', nav('ActivityLog')]],
  boq: [['BOQ', 'Boqs', nav('Boqs')]],
  request: [['All Requests', 'Requisitions', nav('Requisitions')]],
  purchase: [['To Buy', 'Procurement', buyer], ['Quotes', 'Rfqs', buyer], ['Orders', 'PurchaseOrders', any(PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE)], ['Late Deliveries', 'FollowUps', buyer], ['Suppliers', 'Vendors', buyer], ['Prices', 'SupplierPrices', any(PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY)], ['Local Purchase', 'AllLocalPurchases', nav('Vouchers')]],
  store: [['Main Store', 'Store', stock], ['Challans', 'Challans', nav('Challans')], ['Returns', 'Returns', stock], ['Tools', 'Store', stock, { tab: 'tools' }]],
  site: [['Contractors', 'Subcontract', nav('Subcontract')], ['Service Calls', 'Service', nav('Service')], ['Machines We Serve', 'ServiceAssets', any(PERMS.SERVICE_MANAGE)], ['Clients', 'Customers', any(PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.PROJECT_MANAGE, PERMS.PROJECT_VIEW, PERMS.SALES_MANAGE)]],
  bills: [['Client Bills', 'Invoices', tab('finance', 'Invoices')], ['Money Received', 'ClientReceipts', tab('finance', 'ClientReceipts')], ['Retention', 'Commitments', tab('finance', 'Commitments')], ['Supplier Bills', 'SupplierInvoices', any(PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY)], ['Pay Suppliers', 'Payables', tab('finance', 'Payables')], ['Vouchers', 'Vouchers', nav('Vouchers')], ['Expenses', 'MyExpenses', always], ['Sales', 'Sales', tab('finance', 'Sales')], ['Tally', 'Tally', tab('finance', 'Tally')]],
  people: [['Team', 'Team', nav('Team')], ['My Attendance', 'Attendance', tab('hr', 'Attendance')], ['Team Attendance', 'TeamAttendance', tab('hr', 'TeamAttendance')], ['Payroll', 'Payroll', tab('hr', 'Payroll')], ['My Payslips', 'Payslips', tab('hr', 'Payslips')]],
  analysis: [['Overview', 'Overview', any(PERMS.PROJECT_MANAGE)], ['Project Cost', 'Costing', nav('Costing')]],
  settings: [['Settings', 'Settings', nav('Settings')], ['Clients', 'Clients', any(PERMS.PROJECT_MANAGE)], ['Who Is Responsible', 'Responsible', always], ['Units', 'Units', always], ['Password', 'ChangePassword', always]],
};

export const companyMenu = (u: User | null, org?: Organization | null): MenuSection[] => SECTIONS
  .map((s) => ({ ...s, items: COMPANY[s.key].filter(([, , show]) => show(u, org)).map(([label, route, , params]) => ({ id: params ? `${route}-${label}` : route, label, route, params, also: params ? [] : route === 'Dashboard' ? (['Projects', ...alsoOf('Projects').filter((r) => r !== 'Clients')] as Route[]) : alsoOf(route) })) }))
  .filter((s) => s.items.length);

// Inside a project: only that project's pages. Keys are PROJECT_NAV entries, which carry the rule for who sees them.
export const PROJECT_MENU: Record<Exclude<SectionKey, 'settings'>, [key: string, label: string][]> = {
  dashboard: [['overview', 'Project Home'], ['approvals', 'Approvals'], ['reminders', 'Reminders'], ['documents', 'Documents'], ['activity', 'History']],
  boq: [['boq', 'BOQ Items'], ['variations', 'Changes'], ['measurement', 'Quantities']],
  request: [['requests', 'Requests']],
  purchase: [['procurement', 'To Buy'], ['purchase-orders', 'Orders'], ['receiving', 'Deliveries'], ['local-purchases', 'Local Purchase']],
  store: [['store', 'Project Store'], ['challans', 'Challans'], ['returns', 'Returns'], ['tools', 'Tools'], ['products', 'Material Status']],
  site: [['execution', 'Work Done'], ['site-check', 'Site Check'], ['testing', 'Testing'], ['subcontract', 'Contractors'], ['handover', 'Handover']],
  bills: [['billing', 'Client Bills'], ['vouchers', 'Vouchers']],
  people: [['attendance', 'Attendance']],
  analysis: [['costing', 'Project Cost'], ['reports', 'Reports']],
};
export const projectMenu = (u: User | null, projectId: string): MenuSection[] => SECTIONS
  .filter((s) => s.key !== 'settings')
  .map((s) => ({
    ...s,
    items: PROJECT_MENU[s.key as keyof typeof PROJECT_MENU].flatMap(([key, label]) => {
      const i = PROJECT_NAV.find((x) => x.key === key);
      return i?.show(u) ? [{ id: key, label, route: i.route, params: i.params(projectId), also: i.also }] : [];
    }),
  }))
  .filter((s) => s.items.length);

// Pages that open from a list stay on that list in the menu (one order on Orders, one supplier on Suppliers).
const OPENS_FROM: Partial<Record<Route, Route>> = {
  NewRfq: 'Rfqs', RfqDetail: 'Rfqs', RfqComparison: 'Rfqs', SelectionDetail: 'Rfqs',
  PurchaseOrderDetail: 'PurchaseOrders', NewPurchaseOrder: 'PurchaseOrders',
  VendorDetail: 'Vendors', VendorRanking: 'Vendors', LocalPurchaseDetail: 'AllLocalPurchases',
  NewExpense: 'MyExpenses', ExpenseForm: 'MyExpenses', ExpenseCategories: 'MyExpenses', ExpenseReport: 'MyExpenses',
};

// Which section and entry a page belongs to: the entry itself first, then the entry the page opens from.
export function activeEntry(menu: MenuSection[], route: string | undefined, tab?: unknown): { section: SectionKey; id: string } | null {
  for (const match of [(i: MenuEntry) => Boolean(tab) && i.route === route && (i.params as { tab?: string } | undefined)?.tab === tab, (i: MenuEntry) => i.route === route, (i: MenuEntry) => i.route === OPENS_FROM[route as Route], (i: MenuEntry) => Boolean(i.also?.includes(route as Route))]) {
    for (const s of menu) { const i = s.items.find(match); if (i) return { section: s.key, id: i.id }; }
  }
  return null;
}
