import { api } from '../../shared/api/apiClient';

export type Client = { id: string; name: string; companyName: string; gstNumber: string; clientPoNumber: string; address: string; createdAt: string };
export type ClientInput = Pick<Client, 'name' | 'companyName' | 'gstNumber' | 'clientPoNumber' | 'address'>;
export const clientApi = {
  list: (q = '') => api<Client[]>(`/clients${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  get: (id: string) => api<Client>(`/clients/${id}`),
  create: (body: ClientInput) => api<Client>('/clients', { method: 'POST', body }),
  update: (id: string, body: Partial<ClientInput>) => api<Client>(`/clients/${id}`, { method: 'PATCH', body }),
  projects: (id: string) => api<{ id: string; code: string; name: string; status: string }[]>(`/clients/${id}/projects`),
};
