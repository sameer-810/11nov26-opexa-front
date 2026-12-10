import { api, apiBlob } from '../../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../../requisition/api/requisitionApi';
import type { AssignmentInput, AssignmentOptions, Assignments, EmployeeDoc, MemberUpdate, NewMemberInput, TeamMember, TeamMeta } from '../types';

export const teamApi = {
  meta: () => api<TeamMeta>('/users/meta'),
  list: () => api<TeamMember[]>('/users'),
  get: (id: string) => api<TeamMember>(`/users/${id}`),
  create: (body: NewMemberInput) => api<TeamMember>('/users', { method: 'POST', body }),
  update: (id: string, body: MemberUpdate) => api<TeamMember>(`/users/${id}`, { method: 'PATCH', body }),
  resetPassword: (id: string, password: string) => api<TeamMember>(`/users/${id}/reset-password`, { method: 'POST', body: { password } }),
  assignmentOptions: () => api<AssignmentOptions>('/users/assignment-options'),
  assignments: (id: string) => api<Assignments>(`/users/${id}/assignments`),
  documents: (id: string) => api<EmployeeDoc[]>(`/users/${id}/documents`),
  uploadDocument: (id: string, picked: PickedFile, label: string) => api<EmployeeDoc[]>(`/users/${id}/documents`, { method: 'POST', body: attachmentForm(picked, label) }),
  downloadDocument: (id: string, docId: string) => apiBlob(`/users/${id}/documents/${docId}`),
  saveAssignments: (id: string, assignments: AssignmentInput[]) => api<Assignments>(`/users/${id}/assignments`, { method: 'PUT', body: { assignments } }),
};
