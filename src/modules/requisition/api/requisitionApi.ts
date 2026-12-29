import { api, apiBlob } from '../../../shared/api/apiClient';
import { countOf, listPages } from '../../../shared/api/pages';
import type { ApproverOption, Attachment, BalanceRow, IssueSheet, NewRequisition, Requisition, TimelineEvent } from '../types';

// A file picked on the phone ({ uri, name, type }) or in the browser (Blob).
export type PickedFile = { name: string; file: Blob | { uri: string; name: string; type: string } };

// Multipart body with one picked file under "file".
export function attachmentForm(picked: PickedFile, label?: string): FormData {
  const f = new FormData();
  if (label) f.append('label', label);
  if (typeof Blob !== 'undefined' && picked.file instanceof Blob) f.append('file', picked.file, picked.name);
  // React Native's FormData takes { uri, name, type } for a file on the phone.
  else f.append('file', picked.file as unknown as Blob);
  return f;
}

const listPath = (q: { projectId?: string; overBoq?: boolean }) => {
  const params = new URLSearchParams();
  if (q.projectId) params.set('projectId', q.projectId);
  if (q.overBoq) params.set('overBoq', 'true');
  const s = params.toString();
  return `/requisitions${s ? `?${s}` : ''}`;
};

export const requisitionApi = {
  approvers: (projectId: string) => api<ApproverOption[]>(`/projects/${projectId}/requisition-approvers`),
  balance: (projectId: string) => api<BalanceRow[]>(`/projects/${projectId}/boq-balance`),
  create: (projectId: string, body: NewRequisition) => api<Requisition>(`/projects/${projectId}/requisitions`, { method: 'POST', body }),
  resubmit: (id: string, body: NewRequisition) => api<Requisition>(`/requisitions/${id}`, { method: 'PUT', body }),
  list: (q: { projectId?: string; overBoq?: boolean } = {}) => api<Requisition[]>(listPath(q)),
  pages: (q: { projectId?: string; overBoq?: boolean }, pages: number) => listPages<Requisition>(listPath(q), pages),
  countOpen: () => countOf<Requisition>('/requisitions?status=open', (r) => r.status === 'open'),
  get: (id: string) => api<Requisition>(`/requisitions/${id}`),
  issues: (id: string) => api<IssueSheet>(`/requisitions/${id}/issues`),
  timeline: (id: string) => api<TimelineEvent[]>(`/requisitions/${id}/timeline`),
  cancel: (id: string, reason: string) => api<Requisition>(`/requisitions/${id}/cancel`, { method: 'POST', body: { reason } }),
  close: (id: string, reason?: string) => api<Requisition>(`/requisitions/${id}/close`, { method: 'POST', body: reason ? { reason } : {} }),
  printLink: (id: string) => api<{ url: string }>(`/requisitions/${id}/print-link`),
  addAttachment: (id: string, picked: PickedFile) => api<Requisition>(`/requisitions/${id}/attachments`, { method: 'POST', body: attachmentForm(picked) }),
  removeAttachment: (id: string, attachmentId: string) => api<Requisition>(`/requisitions/${id}/attachments/${attachmentId}`, { method: 'DELETE' }),
  downloadAttachment: (id: string, a: Pick<Attachment, 'id'>) => apiBlob(`/requisitions/${id}/attachments/${a.id}`),
  addLineImage: (id: string, lineId: string, picked: PickedFile) => api<Requisition>(`/requisitions/${id}/lines/${lineId}/images`, { method: 'POST', body: attachmentForm(picked) }),
  removeLineImage: (id: string, lineId: string, imageId: string) => api<Requisition>(`/requisitions/${id}/lines/${lineId}/images/${imageId}`, { method: 'DELETE' }),
  downloadLineImage: (id: string, lineId: string, imageId: string) => apiBlob(`/requisitions/${id}/lines/${lineId}/images/${imageId}`),
};
