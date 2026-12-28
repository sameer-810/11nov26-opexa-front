import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NAV_ITEMS } from '../src/navigation/navItems';
import type { User } from '../src/modules/auth/types';
import { AddToVoucher } from '../src/modules/expense/components/AddToVoucher';
import { expenseApi } from '../src/modules/expense/expenseApi';
import { ProjectCostingTab } from '../src/modules/costing/ProjectCostingTab';

jest.mock('../src/modules/project/api/projectApi', () => ({ projectApi: {
  list: async () => [{ id: 'p7', code: 'P-007', name: 'ABC Mall', clientName: 'ABC', status: 'active', siteAddress: 'Andheri', clientPoNumber: 'PO-9', projectManager: { id: 'm', name: 'Ravi' } }, { id: 'p8', code: 'P-008', name: 'Closed', clientName: 'X', status: 'closed' }],
} }));
jest.mock('../src/modules/expense/expenseApi', () => ({ ...jest.requireActual('../src/modules/expense/expenseApi'), expenseApi: {
  categories: async () => [{ id: 'c2', name: 'Travel', receiptRequired: false, tallyLedger: '', isActive: true }], create: jest.fn(async () => ({ id: 'e1' })), update: jest.fn(async () => ({ id: 'e1' })), submit: jest.fn(async () => ({ id: 'e1' })),
} }));
const mockRow = (id: string, source: string, category: string, amount: number, extra = {}) => ({ id, source, sourceId: null, date: null, serialNo: '', description: id, category, qty: null, unit: '', rate: null, amount, reference: '', status: 'approved', counted: true, ...extra });
jest.mock('../src/modules/costing/costingApi', () => ({
  ...jest.requireActual('../src/modules/costing/costingApi'),
  ledgerApi: { statement: async () => ({
    project: { id: 'p7', code: 'P-007', name: 'ABC Mall', clientName: 'ABC', status: 'active' },
    summary: { contractValue: 100000, tenderValue: 90000, approvedVariations: 10000, estimatedCost: 70000, billed: 50000, received: 20000, outstanding: 30000, actualCost: 9000, marginOnBilled: 41000, marginOnContract: 91000, pendingEntries: 1,
      commitments: { poOrdered: 40000, poReceived: 5000, supplierInvoiced: 5900, supplierPaid: 2000, localPurchaseCommitted: 0, localPurchasePendingApproval: 0 },
      breakdown: { material: 5000, vouchers: 1500, employee: 2000, subcontractor: 500, other: 0, localPurchases: 800 } },
    byCategory: [], shownTotal: 9000, total: 9000,
    rows: [mockRow('Copper pipe', 'boq_material', 'material', 5000), mockRow('Tempo', 'expense_voucher', 'transport', 1500), mockRow('Salman', 'attendance', 'labour', 2000), mockRow('Cert 1', 'payment_certificate', 'installation', 500), mockRow('Crane', 'manual', 'equipment', 300, { status: 'submitted', counted: false, entryId: 'e1' })],
  }) },
}));
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { role: 'owner', permissions: ['project.manage'] } }) }));

const user = (permissions: string[]) => ({ id: 'u', name: 'U', email: 'u@x.in', phone: null, role: 'accounts', organizationId: 'o', permissions, isActive: true, mustChangePassword: false }) as unknown as User;

test('one Finance and one HR & Payroll entry; Local purchases only inside Vouchers', () => {
  const u = user(['sales.manage', 'invoice.create', 'invoice.edit', 'supplier_invoice.verify', 'attendance.self', 'purchase.manage']);
  const labels = NAV_ITEMS.filter((i) => i.show(u)).map((i) => i.label);
  expect(labels).toEqual(expect.arrayContaining(['Vouchers', 'Finance', 'HR & Payroll']));
  ['Sales', 'Invoices', 'Receivables', 'Supplier payables', 'Local purchases', 'Attendance', 'Payroll'].forEach((l) => expect(labels).not.toContain(l));
  // Finance opens the first tab this person may use.
  const finance = NAV_ITEMS.find((i) => i.id === 'Finance');
  expect(finance?.to?.(user(['invoice.edit']))).toBe('Invoices');
  expect(finance?.show(user(['attendance.self']))).toBe(false);
  expect(NAV_ITEMS.find((i) => i.route === 'Vouchers')?.also).toEqual(expect.arrayContaining(['AllLocalPurchases', 'LocalPurchaseDetail']));
});

test('add to a project voucher: closed projects are not offered; the project shows its client and site', async () => {
  await render(<NavigationContainer><AddToVoucher onClose={jest.fn()} onDone={jest.fn()} /></NavigationContainer>);
  await fireEvent.press(await screen.findByTestId('av-kind-project'));
  await fireEvent.press(screen.getByTestId('av-project'));
  expect(await screen.findByTestId('av-project-p7')).toHaveTextContent(/ABC Mall.*ABC, Andheri/);
  expect(screen.queryByTestId('av-project-p8')).toBeNull();
});

test('add to a project voucher: each line is written, gets its photo and goes for approval; a failed line stays', async () => {
  const onDone = jest.fn();
  await render(<NavigationContainer><AddToVoucher projectId="p7" onClose={jest.fn()} onDone={onDone} /></NavigationContainer>);
  await fireEvent.changeText(await screen.findByTestId('av-text-0'), 'Taxi to site');
  await fireEvent.press(screen.getByTestId('av-send'));
  expect(screen.getByTestId('av-problem')).toHaveTextContent('Line 1: choose the type');
  await fireEvent.press(screen.getByTestId('av-type'));
  await fireEvent.press(await screen.findByTestId('av-type-c2'));
  await fireEvent.changeText(screen.getByTestId('av-amount-0'), '180');
  jest.mocked(expenseApi.submit).mockRejectedValueOnce(new Error('No connection'));
  await fireEvent.press(screen.getByTestId('av-send'));
  expect(await screen.findByTestId('av-problem')).toBeTruthy();
  expect(onDone).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('av-send'));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  // The second try changes the line that is already saved; it is never added twice.
  expect(expenseApi.create).toHaveBeenCalledTimes(1);
  expect(expenseApi.create).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'p7', categoryId: 'c2', amount: 180, note: 'Taxi to site' }));
  expect(expenseApi.update).toHaveBeenCalledTimes(1);
});

test('project costing: estimated, committed and actual apart; each row in its costing column', async () => {
  await render(<ProjectCostingTab projectId="p7" onOpenStatement={jest.fn()} />);
  expect(await screen.findByTestId('pcost-po-ordered')).toHaveTextContent(/40,000/);
  expect(screen.getByTestId('pcost-actual')).toHaveTextContent(/9,000/);
  expect(screen.getByTestId('pcost-vouchers')).toHaveTextContent(/1,500/);
  expect(screen.getByTestId('pcost-lp-note')).toHaveTextContent(/800.*not added again/);
  expect(screen.getByTestId('pcost-row-Tempo')).toHaveTextContent(/Tempo.*1,500.*1,500/); // total and Project Expenses
  expect(screen.getByTestId('pcost-row-Cert 1')).toHaveTextContent(/Cert 1.*500.*500/);
  expect(screen.getByTestId('pcost-total-vouchers')).toHaveTextContent(/1,500/);
  expect(screen.getByTestId('pcost-total-other')).toHaveTextContent(/0/); // the unapproved manual row does not count
  expect(screen.getByTestId('pcost-approve-e1')).toBeTruthy();
});
