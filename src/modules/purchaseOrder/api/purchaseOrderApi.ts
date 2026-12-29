import { api } from '../../../shared/api/apiClient';
import { listPages } from '../../../shared/api/pages';
import type { NewDispatch, NewPo, ProjectLot, PurchaseOrder } from '../types';

export const purchaseOrderApi = {
  pages: (projectId: string | undefined, pages: number) => listPages<PurchaseOrder>(`/purchase-orders${projectId ? `?projectId=${projectId}` : ''}`, pages),
  // q: a part of the order number.
  list: (q: { requisitionId?: string; projectId?: string; q?: string } = {}) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString();
    return api<PurchaseOrder[]>(`/purchase-orders${p ? `?${p}` : ''}`);
  },
  get: (id: string) => api<PurchaseOrder>(`/purchase-orders/${id}`),
  create: (body: NewPo) => api<PurchaseOrder>('/purchase-orders', { method: 'POST', body }),
  cancel: (id: string, reason: string) => api<PurchaseOrder>(`/purchase-orders/${id}/cancel`, { method: 'POST', body: { reason } }),
  dispatch: (id: string, body: NewDispatch) => api<{ id: string; lotNo: number; purchaseOrder: PurchaseOrder }>(`/purchase-orders/${id}/dispatches`, { method: 'POST', body }),
  projectLots: (projectId: string) => api<ProjectLot[]>(`/projects/${projectId}/lots`),
};
