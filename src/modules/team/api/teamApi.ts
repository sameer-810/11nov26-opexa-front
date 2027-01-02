import { api, apiBlob } from '../../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../../requisition/api/requisitionApi';
import type { AssignmentInput, AssignmentOptions, Assignments, DeletedUser, EmployeeDoc, GpsPerson, MemberUpdate, NewMemberInput, TeamMember, TeamMeta } from '../types';

export const teamApi = {
  meta: () => api<TeamMeta>('/users/meta'),
  list: () => api<TeamMember[]>('/users'),
  get: (id: string) => api<TeamMember>(`/users/${id}`),
  create: (body: NewMemberInput) => api<TeamMember>('/users', { method: 'POST', body }),
  update: (id: string, body: MemberUpdate) => api<TeamMember>(`/users/${id}`, { method: 'PATCH', body }),
  // No password = the server makes the temporary one and returns it once (temporaryPassword).
  resetPassword: (id: string, password?: string) => api<TeamMember & { temporaryPassword?: string }>(`/users/${id}/reset-password`, { method: 'POST', body: password ? { password } : {} }),
  // Owner only, permanent. The replacement (optional) takes over what the person was responsible for.
  remove: (id: string, replacementUserId?: string | null) => api<DeletedUser>(`/users/${id}`, { method: 'DELETE', body: { replacementUserId: replacementUserId || null } }),
  assignmentOptions: () => api<AssignmentOptions>('/users/assignment-options'),
  assignments: (id: string) => api<Assignments>(`/users/${id}/assignments`),
  documents: (id: string) => api<EmployeeDoc[]>(`/users/${id}/documents`),
  uploadDocument: (id: string, picked: PickedFile, label: string) => api<EmployeeDoc[]>(`/users/${id}/documents`, { method: 'POST', body: attachmentForm(picked, label) }),
  downloadDocument: (id: string, docId: string) => apiBlob(`/users/${id}/documents/${docId}`),
  // GPS attendance switch: PUT one person; GET the people the caller may manage (owner/admin: everyone but self; PM: their projects' people).
  gpsList: () => api<GpsPerson[]>('/users/gps-tracking'),
  setGps: (id: string, gpsTracking: boolean) => api<GpsPerson>(`/users/${id}/gps-tracking`, { method: 'PUT', body: { gpsTracking } }),
  saveAssignments: (id: string, assignments: AssignmentInput[]) => api<Assignments>(`/users/${id}/assignments`, { method: 'PUT', body: { assignments } }),
};
