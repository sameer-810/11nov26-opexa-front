import { api, apiBlob } from '../../shared/api/apiClient';

export type Base = 'taxable' | 'gross';
export type Kept = { projectId: string; projectCode: string; projectName: string; client: string; held: number; released: number; claimedOpen: number; outstanding: number; releaseDueDate: string | null; due: boolean; daysToRelease: number | null; retentionPct: number | null; retentionBase: Base; dlpMonths?: number; handoverDate?: string | null };
export type KeptBill = { invoiceId: string; number: string; retention: number; retentionPct: number; retentionBase: string; expectedRelease: string };
export type Claim = { id: string; amount: number; reference: string; status: string; releasedAmount: number };
export type Guarantee = { id: string; number: string; type: string; bank: string; beneficiary: string; amount: number; expiryDate: string; status: string; daysToExpiry: number; expiringSoon: boolean; expiredNotClosed: boolean; renewals: unknown[]; alertDays: number | null; leadDays: number };
export type GuaranteeIn = { number: string; bank: string; beneficiary: string; amount: number; issueDate: string; expiryDate: string; type: string };

const C = '/commitments';
const post = (path: string, body: unknown) => api(`${C}${path}`, { method: 'POST', body });
const put = (path: string, body: unknown) => api(`${C}${path}`, { method: 'PUT', body });
export const commitmentsApi = {
  kept: () => api<{ rows: Kept[]; totalOutstanding: number; byClient: { client: string; outstanding: number }[] }>(`${C}/retention`),
  keptOf: (projectId: string) => api<{ claims: Claim[]; batches: KeptBill[] }>(`${C}/retention/${projectId}`),
  setTerms: (projectId: string, body: { handoverDate?: string; dlpMonths: number; retentionPct: number | null; retentionBase: Base }) => put(`/retention/${projectId}/terms`, body),
  claim: (projectId: string, body: { amount: number; claimedOn: string; reference: string }) => post(`/retention/${projectId}/claims`, body),
  released: (projectId: string, claimId: string, reference: string) => post(`/retention/${projectId}/claims/${claimId}/decision`, { decision: 'released', reference }),
  guarantees: () => api<{ rows: Guarantee[]; outstanding: number; expiringSoon: number; expiredNotClosed: number; leadDays: number }>(`${C}/bank-guarantees`),
  addGuarantee: (body: GuaranteeIn) => post('/bank-guarantees', body),
  renew: (id: string, newExpiry: string, reference: string) => post(`/bank-guarantees/${id}/renew`, { newExpiry, reference }),
  close: (id: string, reference: string) => post(`/bank-guarantees/${id}/close`, { action: 'released', reference }),
  setAlert: (id: string, alertDays: number | null) => put(`/bank-guarantees/${id}/alert`, { alertDays }),
  setAlertForAll: (alertLeadDays: number) => put('/settings', { alertLeadDays }),
  keptExcel: () => apiBlob(`${C}/retention/export`),
  guaranteesExcel: () => apiBlob(`${C}/bank-guarantees/export`),
  printLink: () => api<{ url: string }>(`${C}/retention/print-link`),
};
