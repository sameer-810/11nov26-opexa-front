import { api, apiBlob } from '../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../requisition/api/requisitionApi';
import type { LocalPurchase, LpDocKind, NewLocalPurchase } from './types';

const qs = (status?: string) => (status ? `?status=${status}` : '');
export const localPurchaseApi = {
  list: (projectId: string, status?: string) => api<LocalPurchase[]>(`/projects/${projectId}/local-purchases${qs(status)}`),
  listAll: (status?: string, payment?: 'unpaid') => api<LocalPurchase[]>(`/local-purchases${status ? qs(status) : payment ? '?payment=unpaid' : ''}`),
  get: (id: string) => api<LocalPurchase>(`/local-purchases/${id}`),
  create: (projectId: string, body: NewLocalPurchase) => api<LocalPurchase>(`/projects/${projectId}/local-purchases`, { method: 'POST', body }),
  update: (id: string, body: Partial<NewLocalPurchase> & { note: string }) => api<LocalPurchase>(`/local-purchases/${id}`, { method: 'PATCH', body }),
  receive: (id: string, body: { qtyReceived?: number; note?: string }) => api<LocalPurchase>(`/local-purchases/${id}/receive`, { method: 'POST', body }),
  addDocument: (id: string, picked: PickedFile, kind: LpDocKind) => {
    const form = attachmentForm(picked);
    form.append('kind', kind);
    return api<LocalPurchase>(`/local-purchases/${id}/attachments`, { method: 'POST', body: form });
  },
  document: (id: string, docId: string) => apiBlob(`/local-purchases/${id}/attachments/${docId}?inline=1`),
};
