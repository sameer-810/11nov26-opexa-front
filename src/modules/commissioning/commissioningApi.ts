import { api } from '../../shared/api/apiClient';

export const TEST_TYPES = ['pressure', 'leak', 'airflow', 'water_balancing', 'electrical', 'performance', 'other'] as const;
export type TestType = (typeof TEST_TYPES)[number];
export type TestResult = 'pending' | 'passed' | 'failed';
export const TEST_LABEL: Record<TestType, string> = { pressure: 'Pressure test', leak: 'Leak test', airflow: 'Airflow / air balancing', water_balancing: 'Water balancing', electrical: 'Electrical', performance: 'Performance run', other: 'Other' };

export type CommissioningTest = { id: string; system: string; testType: TestType; testDate: string; result: TestResult; readings: string; witnessedBy: string; remarks: string; testedBy: { id: string; name: string } | null; updatedAt: string };
export type TestInput = { system: string; testType: TestType; testDate: string; result: TestResult; readings: string; witnessedBy: string; remarks: string };
export type TestList = { tests: CommissioningTest[]; summary: { count: number; passed: number; failed: number; pending: number }; canEdit: boolean };

const base = (projectId: string) => `/projects/${projectId}/commissioning`;
export const commissioningApi = {
  list: (projectId: string) => api<TestList>(base(projectId)),
  add: (projectId: string, body: TestInput) => api<TestList>(base(projectId), { method: 'POST', body }),
  update: (projectId: string, id: string, body: TestInput) => api<TestList>(`${base(projectId)}/${id}`, { method: 'PATCH', body }),
  remove: (projectId: string, id: string) => api<TestList>(`${base(projectId)}/${id}`, { method: 'DELETE' }),
};
