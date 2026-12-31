import { api, apiBlob } from '../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../requisition/api/requisitionApi';
import type { Variation, VariationInput, VariationRevision } from './types';

const base = (projectId: string) => `/projects/${projectId}/variations`;

export const variationApi = {
  list: (projectId: string, status?: 'open') => api<Variation[]>(`${base(projectId)}${status ? `?status=${status}` : ''}`),
  create: (projectId: string, body: VariationInput) => api<Variation>(base(projectId), { method: 'POST', body }),
  // Everything typed on the BOQ sheet: one variation, one approval.
  sendAll: (projectId: string, lines: { workOrderItemId: string; revisedQty: number; reason: string }[]) => api<{ number: string; status: string; count: number }>(`${base(projectId)}/batch`, { method: 'POST', body: { lines } }),
  submit: (projectId: string, id: string) => api<Variation>(`${base(projectId)}/${id}/submit`, { method: 'POST', body: {} }),
  // A material change while it waits for approval, or after approval, makes a new revision and asks the approver again.
  revise: (projectId: string, id: string, body: VariationRevision) => api<Variation>(`${base(projectId)}/${id}`, { method: 'PATCH', body }),
  resubmit: (projectId: string, id: string, body: { revisedQty?: number; extraQty?: number; reason: string }) => api<Variation>(`${base(projectId)}/${id}/resubmit`, { method: 'POST', body }),
  addAttachment: (projectId: string, id: string, picked: PickedFile) => api<Variation>(`${base(projectId)}/${id}/attachments`, { method: 'POST', body: attachmentForm(picked) }),
  downloadAttachment: (projectId: string, id: string, docId: string) => apiBlob(`${base(projectId)}/${id}/attachments/${docId}`),
  cancel: (projectId: string, id: string, reason: string) => api<Variation>(`${base(projectId)}/${id}/cancel`, { method: 'POST', body: { reason } }),
};
