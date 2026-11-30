import { api } from '../../shared/api/apiClient';
import type { Variation, VariationInput } from './types';

const base = (projectId: string) => `/projects/${projectId}/variations`;

export const variationApi = {
  list: (projectId: string, status?: 'open') => api<Variation[]>(`${base(projectId)}${status ? `?status=${status}` : ''}`),
  create: (projectId: string, body: VariationInput) => api<Variation>(base(projectId), { method: 'POST', body }),
  resubmit: (projectId: string, id: string, body: { extraQty: number; reason: string }) => api<Variation>(`${base(projectId)}/${id}/resubmit`, { method: 'POST', body }),
  cancel: (projectId: string, id: string, reason: string) => api<Variation>(`${base(projectId)}/${id}/cancel`, { method: 'POST', body: { reason } }),
};
