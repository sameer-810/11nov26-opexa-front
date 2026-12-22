import { api, apiBlob } from '../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../requisition/api/requisitionApi';
import type { Variation, VariationInput } from './types';

const base = (projectId: string) => `/projects/${projectId}/variations`;

export const variationApi = {
  list: (projectId: string, status?: 'open') => api<Variation[]>(`${base(projectId)}${status ? `?status=${status}` : ''}`),
  create: (projectId: string, body: VariationInput) => api<Variation>(base(projectId), { method: 'POST', body }),
  submit: (projectId: string, id: string, approverId: string) => api<Variation>(`${base(projectId)}/${id}/submit`, { method: 'POST', body: { approverId } }),
  resubmit: (projectId: string, id: string, body: { extraQty: number; reason: string; approverId: string }) => api<Variation>(`${base(projectId)}/${id}/resubmit`, { method: 'POST', body }),
  addAttachment: (projectId: string, id: string, picked: PickedFile) => api<Variation>(`${base(projectId)}/${id}/attachments`, { method: 'POST', body: attachmentForm(picked) }),
  downloadAttachment: (projectId: string, id: string, docId: string) => apiBlob(`${base(projectId)}/${id}/attachments/${docId}`),
  cancel: (projectId: string, id: string, reason: string) => api<Variation>(`${base(projectId)}/${id}/cancel`, { method: 'POST', body: { reason } }),
};
