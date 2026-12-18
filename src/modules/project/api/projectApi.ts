import { api, apiBlob } from '../../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../../requisition/api/requisitionApi';
import type { AssignableUser, ProjectSite, SiteDetail, SiteRow, SiteUsage, SiteWorkflow, SiteStockRow, SiteMoveInput, ClosureCheck, ClosureException, SiteInput, BoqColumn, BoqFormat, BoqItem, BoqItemInput, BoqView, ImportResult, MilestoneInput, MilestoneList, Project, ProjectInput } from '../types';

export const projectApi = {
  list: () => api<Project[]>('/projects'),
  get: (id: string) => api<Project>(`/projects/${id}`),
  create: (body: ProjectInput & { memberIds?: string[] }) => api<Project>('/projects', { method: 'POST', body }),
  update: (id: string, body: Partial<ProjectInput>) => api<Project>(`/projects/${id}`, { method: 'PATCH', body }),
  setMembers: (id: string, memberIds: string[]) => api<Project>(`/projects/${id}/members`, { method: 'PUT', body: { memberIds } }),
  assignableUsers: () => api<AssignableUser[]>('/projects/assignable-users'),
  // Phase 2 access: a project's sites (people limited to some sites get only theirs).
  sites: (id: string) => api<ProjectSite[]>(`/projects/${id}/sites`),
  addSite: (id: string, body: SiteInput) => api<ProjectSite>(`/projects/${id}/sites`, { method: 'POST', body }),
  updateSite: (id: string, siteId: string, body: Partial<SiteInput> & { isActive?: boolean }) => api<ProjectSite>(`/projects/${id}/sites/${siteId}`, { method: 'PATCH', body }),
  site: (id: string, siteId: string) => api<SiteDetail>(`/projects/${id}/sites/${siteId}`),
  siteUsage: (id: string, siteId: string) => api<SiteUsage[]>(`/projects/${id}/sites/${siteId}/usage`),
  siteStock: (id: string, siteId: string) => api<SiteStockRow[]>(`/projects/${id}/sites/${siteId}/stock`),
  closureCheck: (id: string) => api<ClosureCheck>(`/projects/${id}/closure-check`),
  requestClosureException: (id: string, body: { reason: string; responsibleUserId: string; remarks?: string }) => api<ClosureException>(`/projects/${id}/closure-exceptions`, { method: 'POST', body }),
  addClosureDocument: (id: string, exId: string, picked: PickedFile) => api<{ id: string; name: string }>(`/projects/${id}/closure-exceptions/${exId}/documents`, { method: 'POST', body: attachmentForm(picked) }),
  moveBetweenSites: (id: string, body: SiteMoveInput) => api<{ number: string }>(`/projects/${id}/site-transfers`, { method: 'POST', body }),
  allSites: () => api<SiteRow[]>('/sites'),
  // One project's sites with their PM, engineer and pending work (the project hub cards).
  siteCards: (projectId: string) => api<SiteRow[]>(`/sites?projectId=${projectId}`),
  siteWorkflow: (id: string, siteId: string) => api<SiteWorkflow>(`/projects/${id}/sites/${siteId}/workflow`),
  siteEngineers: (id: string) => api<{ id: string; name: string }[]>(`/projects/${id}/site-engineers`),
  setSiteEngineer: (id: string, siteId: string, body: { userId: string | null; note?: string }) => api<SiteDetail>(`/projects/${id}/sites/${siteId}/engineer`, { method: 'PUT', body }),

  boq: (id: string) => api<BoqItem[]>(`/projects/${id}/boq`),
  addItem: (id: string, body: BoqItemInput) => api<BoqItem>(`/projects/${id}/boq`, { method: 'POST', body }),
  updateItem: (id: string, itemId: string, body: Partial<BoqItemInput>) => api<BoqItem>(`/projects/${id}/boq/${itemId}`, { method: 'PATCH', body }),
  duplicateItem: (id: string, itemId: string) => api<BoqItem>(`/projects/${id}/boq/${itemId}/duplicate`, { method: 'POST', body: {} }),
  deleteItem: (id: string, itemId: string) => api<{ deleted: boolean }>(`/projects/${id}/boq/${itemId}`, { method: 'DELETE' }),
  importBoq: (id: string, form: FormData, dryRun: boolean, upsert = false) =>
    api<ImportResult>(`/projects/${id}/boq/import?${[dryRun ? 'dryRun=true' : '', upsert ? 'mode=upsert' : ''].filter(Boolean).join('&')}`, { method: 'POST', body: form }),
  template: (format: BoqFormat = 'sitc') => apiBlob(`/projects/boq-template${format === 'sitc' ? '' : `?format=${format}`}`),
  boqView: (id: string) => api<BoqView>(`/projects/${id}/boq-view`),
  exportBoq: (id: string, format: 'xlsx' | 'csv' = 'xlsx') => apiBlob(`/projects/${id}/boq-export${format === 'csv' ? '?format=csv' : ''}`),
  boqPrintLink: (id: string) => api<{ url: string }>(`/projects/${id}/boq-print-link`),
  saveColumns: (id: string, columns: BoqColumn[]) => api<BoqColumn[]>(`/projects/${id}/boq-columns`, { method: 'PUT', body: { columns } }),

  milestones: (id: string) => api<MilestoneList>(`/projects/${id}/milestones`),
  addMilestone: (id: string, body: MilestoneInput) => api<MilestoneList>(`/projects/${id}/milestones`, { method: 'POST', body }),
  updateMilestone: (id: string, mid: string, body: Partial<MilestoneInput>) => api<MilestoneList>(`/projects/${id}/milestones/${mid}`, { method: 'PATCH', body }),
  removeMilestone: (id: string, mid: string) => api<MilestoneList>(`/projects/${id}/milestones/${mid}`, { method: 'DELETE' }),
};
