import { fireEvent, screen } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openMenu } from './helpers/phoneMenu';
import { groupedNav, groupOf, NAV_GROUPS, NAV_ITEMS } from '../src/navigation/navItems';
import { activeEntry, companyMenu, projectMenu, PROJECT_MENU } from '../src/navigation/menu';
import { PROJECT_NAV } from '../src/navigation/projectNav';
import { quickActions } from '../src/modules/dashboard/components/QuickActions';
import { PERMS as P } from '../src/shared/permissions';
import type { Role, User } from '../src/modules/auth/types';

const user = (role: Role, permissions: string[]) => ({ id: 'u', name: 'U', email: 'u@x.in', phone: null, role, organizationId: 'o', permissions, isActive: true, mustChangePassword: false }) as User;
const engineer = user('engineer', [P.REQUISITION_CREATE, P.RECEIVING_RECORD, P.ATTENDANCE_SELF]);
const buyer = user('purchaser', [P.PURCHASE_MANAGE, P.REPORTS_VIEW, P.ATTENDANCE_SELF]);
const manager = user('project_manager', [P.PROJECT_MANAGE, P.ATTENDANCE_SELF, P.APPROVAL_ACT]);
const accounts = user('accounts', [P.INVOICE_CREATE, P.INVOICE_EDIT, P.REPORTS_VIEW, P.ATTENDANCE_SELF, P.SUPPLIER_INVOICE_VERIFY]);
const staff = user('staff', [P.ATTENDANCE_SELF]);

test('menu groups: every entry sits in exactly one group, in the fixed order, and none is lost', () => {
  const groups = groupedNav(NAV_ITEMS);
  expect(groups.map((g) => g.group)).toEqual(NAV_GROUPS.filter((g) => NAV_ITEMS.some((i) => groupOf(i) === g)));
  expect(groups.flatMap((g) => g.items)).toHaveLength(NAV_ITEMS.length);
  expect(new Set(groups.flatMap((g) => g.items)).size).toBe(NAV_ITEMS.length);
  const of = (label: string) => groupOf(NAV_ITEMS.find((i) => i.label === label)!);
  expect([of('Material requests'), of('Purchase'), of('Store'), of('BOQ'), of('Finance'), of('Team'), of('Settings')]).toEqual(['Material Request', 'Purchase', 'Store', 'BOQ', 'Bills', 'People', 'Settings']);
});

test('the menu has the same nine parts everywhere, and only pages the person may open', () => {
  const pages = (u: User) => companyMenu(u).flatMap((s) => s.items.map((i) => i.route));
  expect(companyMenu(manager).map((s) => s.label).filter((l) => l !== 'Settings')).toEqual(['Dashboard', 'BOQ', 'Material Request', 'Purchase', 'Store', 'Site Work', 'Bills', 'People', 'Analysis']);
  expect(pages(manager)).toEqual(expect.arrayContaining(['Projects', 'Approvals', 'Boqs', 'Requisitions', 'Store']));
  expect(pages(engineer)).toContain('Requisitions');
  expect(pages(buyer)).toEqual(expect.arrayContaining(['Requisitions', 'Procurement', 'PurchaseOrders', 'Vendors']));
  expect(pages(accounts)).toEqual(expect.arrayContaining(['Invoices', 'Payables', 'Vouchers']));
  expect(pages(staff)).toContain('Reminders');
  for (const hidden of ['Store', 'Procurement', 'Invoices', 'Costing', 'Settings', 'Payroll']) expect(pages(staff)).not.toContain(hidden);
});

test('inside a project every page is in the menu once, and every link stays in that project', () => {
  expect(Object.values(PROJECT_MENU).flat().map(([key]) => key).sort()).toEqual(PROJECT_NAV.map((i) => i.key).sort());
  const menu = projectMenu(manager, 'p1');
  for (const i of menu.flatMap((s) => s.items)) expect(Object.values(i.params ?? {})).toContain('p1');
  expect(menu.flatMap((s) => s.items.map((i) => i.label))).toContain('Project Store');
  expect(menu.flatMap((s) => s.items.map((i) => i.label))).not.toContain('Main Store'); // the main store is for all projects only
  expect(activeEntry(menu, 'ProjectStore')).toEqual({ section: 'store', id: 'store' });
  expect(activeEntry(menu, 'RequisitionDetail')).toEqual({ section: 'request', id: 'requests' });
});

test('home quick actions follow what the person may do and never offer a page they cannot open', () => {
  const routes = (u: User) => quickActions(u).map((a) => a.route);
  expect(routes(manager)).toEqual(expect.arrayContaining(['NewProject', 'Approvals', 'Boqs']));
  expect(routes(engineer)).toEqual(['Boqs', 'Requisitions', 'Challans', 'Vouchers', 'Reminders']);
  expect(routes(buyer)).toEqual(expect.arrayContaining(['Requisitions', 'PurchaseOrders', 'Challans', 'Store']));
  expect(routes(buyer)).not.toContain('NewProject');
  expect(routes(accounts)).toEqual(expect.arrayContaining(['Invoices', 'Payables', 'Vouchers']));
  expect(routes(staff)).toEqual(['Vouchers', 'Reminders']);
  for (const u of [manager, engineer, buyer, accounts, staff]) expect(quickActions(u).length).toBeLessThanOrEqual(6);
});

test('phone: five places in the bottom bar; More lists the modules that are not tabs, in groups', async () => {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), 'owner@airtech.in');
  await fireEvent.changeText(screen.getByTestId('signin-password'), 'Owner12345');
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await screen.findByTestId('dashboard-screen');
  expect(screen.getByTestId('home-actions')).toBeTruthy();
  for (const id of ['tab-dashboard', 'tab-boq', 'tab-request', 'tab-store', 'tab-fab', 'phone-place', 'tab-Notifications']) expect(await screen.findByTestId(id)).toBeTruthy();
  expect(screen.queryByTestId('tab-Requisitions')).toBeNull();
  await openMenu();
  for (const id of ['menu-requisitions', 'menu-boqs', 'menu-reminders']) expect(screen.getByTestId(id)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('menu-requisitions'));
  expect(screen.queryByTestId('phone-menu')).toBeNull(); // the sheet closes when a page opens
});
