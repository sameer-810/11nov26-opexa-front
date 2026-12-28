import { api, apiBlob } from '../../shared/api/apiClient';
import { formatMoney } from '../../shared/format';

export type PayType = 'monthly' | 'daily' | 'hourly';
export type ProfileVersion = { effectiveFrom: string; payType: PayType; rate: number; otRatePerHour: number; fixedAllowance: number; at: string };
export type Profile = { employeeCode: string; payType: PayType; rate: number; otRatePerHour: number; fixedAllowance: number; tallyLedger: string; effectiveFrom: string | null; allocation: { projectId: string; pct: number }[]; history: ProfileVersion[] };
export type HeadRow = { code: string; name: string; kind: 'earning' | 'deduction'; amount: number };
export type Allocation = { id: string; number: string; project: { id: string; code: string; name: string } | null; description: string; amount: number; note: string };
export type Employee = { user: { id: string; name: string; role: string }; profile: Profile | null; advanceOutstanding: number };
// Days, month pay, earned and extra hours money: auto is what attendance gave, manual is what was typed over it.
export type PayFigures = { days: number; rate: number; basePay: number; otPay: number };
export type Line = {
  auto?: PayFigures; manual?: Partial<PayFigures>;
  id: string; userId: string; name: string; employeeCode: string; payType: PayType; rate: number; otRatePerHour: number;
  daysPresent: number; leaveDays?: number; workedMinutes: number; netMinutes?: number; otMinutes: number; workingDays: number; flaggedDays: number;
  basePay: number; otPay: number; allowance: number; heads?: HeadRow[]; headEarnings?: number; headDeductions?: number; adjustment: number; gross: number;
  advanceOutstanding: number; advanceDeduction: number; otherDeduction: number; net: number; note: string; edited: boolean;
};
export type Totals = { gross: number; advanceDeduction: number; otherDeduction: number; net: number };
export type Run = { id: string; month: string; status: 'draft' | 'finalized'; totals: Totals; calculatedAt: string; finalizedAt: string | null; reopenReason: string | null; lines: Line[] };
export type RunSummary = { id: string; month: string; status: 'draft' | 'finalized'; totals: Totals; people: number; finalizedAt: string | null };
export type Settings = { tallyCompany: string; salaryLedger: string; advanceLedger: string; deductionLedger: string; payableLedger: string };
export type Payslip = { month: string; finalizedAt?: string | null; daysPresent: number; leaveDays?: number; workingDays?: number; headEarnings?: number; headDeductions?: number; workedMinutes: number; otMinutes: number; basePay: number; otPay: number; allowance: number; adjustment: number; gross: number; advanceDeduction: number; otherDeduction: number; net: number; note: string };

export const payrollApi = {
  employees: () => api<Employee[]>('/payroll/employees'),
  setProfile: (userId: string, body: Omit<Profile, 'employeeCode' | 'tallyLedger' | 'effectiveFrom' | 'allocation' | 'history'> & { employeeCode?: string; tallyLedger?: string; effectiveFrom?: string; allocation?: { projectId: string; pct: number }[] }) => api<Employee>(`/payroll/employees/${userId}`, { method: 'PUT', body }),
  addAdvance: (body: { userId: string; date: string; amount: number; note?: string }) => api<unknown>('/payroll/advances', { method: 'POST', body }),
  runs: () => api<RunSummary[]>('/payroll/runs'),
  createRun: (month: string) => api<Run>('/payroll/runs', { method: 'POST', body: { month } }),
  run: (id: string) => api<Run>(`/payroll/runs/${id}`),
  recalculate: (id: string) => api<Run>(`/payroll/runs/${id}/recalculate`, { method: 'POST' }),
  editLine: (id: string, lineId: string, body: Partial<Pick<Line, 'adjustment' | 'advanceDeduction' | 'otherDeduction' | 'note'>> & { [K in keyof PayFigures]?: number | null }) => api<Run>(`/payroll/runs/${id}/lines/${lineId}`, { method: 'PATCH', body }),
  finalize: (id: string) => api<Run>(`/payroll/runs/${id}/finalize`, { method: 'POST' }),
  allocations: (id: string) => api<Allocation[]>(`/payroll/runs/${id}/allocations`),
  reopen: (id: string, reason: string) => api<Run>(`/payroll/runs/${id}/reopen`, { method: 'POST', body: { reason } }),
  excel: (id: string) => apiBlob(`/payroll/runs/${id}/export.xlsx`),
  tally: (id: string) => apiBlob(`/payroll/runs/${id}/tally.xml`),
  settings: () => api<Settings>('/payroll/settings'),
  setSettings: (body: Settings) => api<Settings>('/payroll/settings', { method: 'PUT', body }),
  // A finished month only. userId: payroll staff open anyone's.
  payslipLink: (month: string, userId?: string) => api<{ url: string }>(`/payroll/payslips/${month}/print-link${userId ? `?userId=${userId}` : ''}`),
  myPayslips: () => api<{ advanceOutstanding: number; payslips: Payslip[] }>('/payroll/my-payslips'),
};

export const PAY_TYPE_LABEL: Record<PayType, string> = { monthly: 'Pay per month', daily: 'Pay per day', hourly: 'Pay per hour' };
// ₹42,000 and not ₹42,000.00; paise are shown only when there are some.
export const rupees = (n: number) => formatMoney(n).replace(/\.00$/, '');
export const hours = (mins: number) => Math.round((mins / 60) * 10) / 10;
export const monthLabel = (month: string, year = true) => new Date(`${month}-15T12:00:00`).toLocaleDateString('en-IN', year ? { month: 'long', year: 'numeric' } : { month: 'long' });

// The lines of a payslip that add up to what is paid. Lines with nothing in them are left out, except the day and pay lines.
type SlipFigures = Pick<Payslip, 'daysPresent' | 'leaveDays' | 'workingDays' | 'otMinutes' | 'basePay' | 'otPay' | 'allowance' | 'adjustment' | 'headEarnings' | 'headDeductions' | 'advanceDeduction' | 'otherDeduction'>;
export function payslipLines(p: SlipFigures): { label: string; value: string; sub?: string }[] {
  const money = (label: string, v = 0, sub?: string) => (v ? [{ label, value: rupees(v), sub }] : []);
  return [
    { label: 'Days', value: `${p.daysPresent}${p.workingDays ? ` of ${p.workingDays}` : ''}`, sub: p.leaveDays ? `and ${p.leaveDays} paid leave` : undefined },
    { label: 'Pay', value: rupees(p.basePay) },
    ...money('Extra hours', p.otPay, `${hours(p.otMinutes)} hours`),
    ...money('Allowance', p.allowance),
    ...money('Other earnings', p.headEarnings),
    ...money(p.adjustment > 0 ? 'Added' : 'Taken off', p.adjustment),
    ...money('Advance cut', -p.advanceDeduction),
    ...money('Fixed cuts', -(p.headDeductions ?? 0)),
    ...money('Other cut', -p.otherDeduction),
  ];
}
