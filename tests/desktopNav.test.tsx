import { fireEvent, screen } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openModule } from './helpers/phoneMenu';
import { hubTabs } from '../src/navigation/hubs';
import { NAV_ITEMS } from '../src/navigation/navItems';
import { PERMS as P } from '../src/shared/permissions';
import type { Role, User } from '../src/modules/auth/types';

// Role defaults as on the server (opexa-backend/src/config/permissions.js).
const ROLE: Partial<Record<Role, string[]>> = {
  purchaser: [P.PURCHASE_MANAGE, P.REPORTS_VIEW, P.ATTENDANCE_SELF],
  engineer: [P.REQUISITION_CREATE, P.RECEIVING_RECORD, P.ATTENDANCE_SELF, P.SERVICE_MANAGE],
  supervisor: [P.RECEIVING_RECORD, P.ATTENDANCE_SELF],
  accounts: [P.ATTENDANCE_VIEW, P.PAYROLL_MANAGE, P.INVOICE_CREATE, P.INVOICE_EDIT, P.REPORTS_VIEW, P.ATTENDANCE_SELF, P.SUPPLIER_INVOICE_VERIFY],
  staff: [P.ATTENDANCE_SELF],
  project_manager: [P.PROJECT_MANAGE, P.ATTENDANCE_SELF, P.APPROVAL_ACT],
  director: [P.REPORTS_VIEW, P.ATTENDANCE_SELF, P.APPROVAL_ACT, P.PROJECT_VIEW, P.TEAM_VIEW, P.SERVICE_VIEW, P.ATTENDANCE_VIEW],
  hr: [P.ATTENDANCE_VIEW, P.PAYROLL_MANAGE, P.ATTENDANCE_SELF, P.TEAM_VIEW],
  contractor: [],
};
const user = (role: Role) => ({ id: 'u', name: 'U', email: 'u@x.in', phone: null, role, organizationId: 'o', permissions: ROLE[role] ?? [], isActive: true, mustChangePassword: false }) as User;
const finance = (role: Role) => hubTabs('finance', user(role)).map((t) => t.route);
const hr = (role: Role, org?: Parameters<typeof hubTabs>[2]) => hubTabs('hr', user(role), org).map((t) => t.route);
const sidebar = (role: Role) => NAV_ITEMS.filter((i) => i.show(user(role))).map((i) => i.label);

test('Finance tabs: Tally export, retention and supplier invoices only for the people allowed', () => {
  expect(finance('accounts')).toEqual(expect.arrayContaining(['Invoices', 'ClientReceipts', 'SupplierInvoices', 'Commitments', 'Tally']));
  expect(finance('accounts')).not.toContain('MyExpenses');
  // A purchaser opens supplier invoices from Purchase; no Tally export.
  expect(finance('purchaser')).toEqual(['Payables', 'Commitments']);
  expect(finance('project_manager')).toEqual(['Commitments']);
  expect(finance('director')).toEqual(expect.arrayContaining(['Commitments']));
  expect(finance('director')).not.toEqual(expect.arrayContaining(['Tally', 'SupplierInvoices', 'Sales']));
  for (const role of ['supervisor', 'staff', 'hr', 'engineer'] as Role[]) expect(finance(role)).toEqual([]);
  // A contractor login has no Vouchers entry: My expenses is its one Finance tab.
  expect(finance('contractor')).toEqual(['MyExpenses']);
  expect(sidebar('contractor')).toEqual(['Dashboard', 'Projects', 'Reminders', 'Finance', 'Unit management']);
});

test('HR & Payroll tabs: my payslips and team attendance', () => {
  expect(hr('hr')).toEqual(['Attendance', 'TeamAttendance', 'Payroll', 'Payslips']);
  expect(hr('accounts')).toEqual(['Attendance', 'TeamAttendance', 'Payroll', 'Payslips']);
  expect(hr('director')).toEqual(['Attendance', 'TeamAttendance', 'Payslips']);
  expect(hr('staff')).toEqual(['Attendance', 'Payslips']);
  expect(hr('project_manager')).toEqual(['Attendance', 'Payslips']);
  expect(hr('staff', { features: { payroll: false } } as never)).toEqual(['Attendance']);
  expect(hr('contractor')).toEqual([]);
});

test('sidebar: staff outside the service team get "My service jobs", the service team keeps "Service & AMC"', () => {
  for (const role of ['supervisor', 'staff', 'hr', 'purchaser'] as Role[]) {
    expect(sidebar(role)).toContain('My service jobs');
    expect(sidebar(role)).not.toContain('Service & AMC');
  }
  for (const role of ['engineer', 'project_manager', 'director', 'accounts'] as Role[]) {
    expect(sidebar(role)).toContain('Service & AMC');
    expect(sidebar(role)).not.toContain('My service jobs');
  }
  expect(sidebar('contractor')).not.toEqual(expect.arrayContaining(['My service jobs', 'Service & AMC']));
});

test('staff move between My payslips and Attendance by the HR & Payroll tabs, without a Payroll tab', async () => {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  api.addUser({ email: 'raju@airtech.in', password: 'Raju123456', role: 'staff', name: 'Raju' });
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), 'raju@airtech.in');
  await fireEvent.changeText(screen.getByTestId('signin-password'), 'Raju123456');
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await openModule('payslips');
  await screen.findByTestId('payslips-screen');
  expect(screen.getByTestId('hub-hr-Payslips')).toBeTruthy();
  expect(screen.queryByTestId('hub-hr-Payroll')).toBeNull();
  expect(screen.queryByTestId('hub-hr-TeamAttendance')).toBeNull();
  await fireEvent.press(screen.getByTestId('hub-hr-Attendance'));
  expect(await screen.findByTestId('hub-hr-Payslips')).toBeTruthy();
  expect(screen.queryByTestId('payslips-screen')).toBeNull();
});
