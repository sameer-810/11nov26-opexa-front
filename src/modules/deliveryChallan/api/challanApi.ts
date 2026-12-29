import { api, apiBlob } from '../../../shared/api/apiClient';
import { listPages } from '../../../shared/api/pages';
import { attachmentForm, type PickedFile } from '../../requisition/api/requisitionApi';
import type { Attachment } from '../../requisition/types';
import type { LotToReceive } from '../../receiving/api/receivingApi';
import type { DeliveryChallan, NewChallan } from '../types';

export const challanApi = {
  // Supplier lots of every project the person can see, received ones too.
  lots: (pages: number) => listPages<LotToReceive>('/lots/to-receive?all=true', pages),
  pages: (projectId: string | undefined, pages: number) => listPages<DeliveryChallan>(`/delivery-challans${projectId ? `?projectId=${projectId}` : ''}`, pages),
  list: (q: { projectId?: string; requisitionId?: string; q?: string } = {}) => {
    const params = new URLSearchParams();
    if (q.projectId) params.set('projectId', q.projectId);
    if (q.requisitionId) params.set('requisitionId', q.requisitionId);
    if (q.q) params.set('q', q.q);
    const s = params.toString();
    return api<DeliveryChallan[]>(`/delivery-challans${s ? `?${s}` : ''}`);
  },
  get: (id: string) => api<DeliveryChallan>(`/delivery-challans/${id}`),
  create: (body: NewChallan) => api<DeliveryChallan>('/delivery-challans', { method: 'POST', body }),
  confirm: (id: string) => api<DeliveryChallan>(`/delivery-challans/${id}/confirm`, { method: 'POST' }),
  cancel: (id: string, reason: string) => api<DeliveryChallan>(`/delivery-challans/${id}/cancel`, { method: 'POST', body: { reason } }),
  printLink: (id: string) => api<{ url: string }>(`/delivery-challans/${id}/print-link`),
  addAttachment: (id: string, picked: PickedFile) => api<DeliveryChallan>(`/delivery-challans/${id}/attachments`, { method: 'POST', body: attachmentForm(picked) }),
  downloadAttachment: (id: string, a: Pick<Attachment, 'id'>) => apiBlob(`/delivery-challans/${id}/attachments/${a.id}`),
};
