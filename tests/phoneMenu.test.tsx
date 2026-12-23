import { phoneMenu } from '../src/navigation/phoneMenu';
import type { Role, User } from '../src/modules/auth/types';

const user = (role: Role, permissions: string[]) => ({ id: 'u', name: 'U', email: 'u@x.in', phone: null, role, organizationId: 'o', permissions, isActive: true, mustChangePassword: false }) as User;
const ids = (u: User, org?: Parameters<typeof phoneMenu>[1]) => phoneMenu(u, org).map((i) => i.id);

// Every module a phone user could open from the old Quick access tiles is in the "+" menu, by the same permission.
test('phone menu lists each module only for the people allowed to open it', () => {
  const owner = ids(user('owner', ['project.manage', 'purchase.manage', 'store.manage', 'team.manage', 'payroll.manage', 'sales.manage', 'service.manage', 'commercial.view', 'invoice.create', 'invoice.edit', 'attendance.self', 'attendance.viewAll', 'supplierPayment.view', 'supplierPayment.manage']));
  expect(owner).toEqual(expect.arrayContaining(['store', 'procurement', 'team', 'payroll', 'expenses', 'sales', 'service', 'costing', 'receivables', 'password']));

  expect(ids(user('store_incharge', ['store.manage', 'receiving.record', 'attendance.self']))).toEqual(['store', 'returns', 'subcontract', 'service', 'expenses', 'payslips', 'password']);
  expect(ids(user('purchaser', ['purchase.manage']))).toEqual(['store', 'returns', 'procurement', 'pos', 'vendors', 'payables', 'expenses', 'password']);
  expect(ids(user('hr', ['attendance.viewAll', 'payroll.manage', 'attendance.self', 'team.view']))).toEqual(['service', 'expenses', 'payroll', 'payslips', 'team-attendance', 'team', 'password']);
  expect(ids(user('contractor', []))).toEqual(['expenses', 'password']);
  // Payroll switched off for the company: no payroll or payslips.
  expect(ids(user('hr', ['payroll.manage', 'attendance.self']), { features: { payroll: false } } as never)).toEqual(['service', 'expenses', 'password']);
});
