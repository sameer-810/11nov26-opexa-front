import { api, apiBlob } from '../../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../../requisition/api/requisitionApi';
import type { AssignableUser, ProjectEngineer, ProjectOverviewRow, ProjectWorkspace, SiteUsage, SiteWorkflow, SiteStockRow, ClosureCheck, ClosureException, BoqColumn, BoqFormat, BoqItem, BoqItemInput, BoqView, ImportResult, MilestoneInput, MilestoneList, Project, ProjectInput } from '../types';

// Which BOQ of the project; without it the tender BOQ (and, for the raw item list, every line).
const query = (...parts: (string | undefined)[]) => { const q = parts.filter(Boolean).join('&'); return q ? `?${q}` : ''; };
const boqQ = (boqId?: string) => (boqId ? `boqId=${boqId}` : undefined);

export const projectApi = {
  list: () => api<Project[]>('/projects'),
  get: (id: string) => api<Project>(`/projects/${id}`),
  create: (body: ProjectInput & { memberIds?: string[] }) => api<Project>('/projects', { method: 'POST', body }),
  update: (id: string, body: Partial<ProjectInput>) => api<Project>(`/projects/${id}`, { method: 'PATCH', body }),
  setMembers: (id: string, memberIds: string[]) => api<Project>(`/projects/${id}/members`, { method: 'PUT', body: { memberIds } }),
  assignableUsers: () => api<AssignableUser[]>('/projects/assignable-users'),
  // One project = one site: its stock, BOQ use, workflow and primary engineer are the project's own.
  stock: (id: string) => api<SiteStockRow[]>(`/projects/${id}/stock`),
  boqUsage: (id: string) => api<SiteUsage[]>(`/projects/${id}/boq-usage`),
  closureCheck: (id: string) => api<ClosureCheck>(`/projects/${id}/closure-check`),
  requestClosureException: (id: string, body: { reason: string; responsibleUserId: string; remarks?: string }) => api<ClosureException>(`/projects/${id}/closure-exceptions`, { method: 'POST', body }),
  addClosureDocument: (id: string, exId: string, picked: PickedFile) => api<{ id: string; name: string }>(`/projects/${id}/closure-exceptions/${exId}/documents`, { method: 'POST', body: attachmentForm(picked) }),
  workspace: (projectId: string) => api<ProjectWorkspace>(`/projects/${projectId}/workspace`),
  overview: (projectId: string) => api<ProjectOverviewRow[]>(`/projects-overview?projectId=${projectId}`),
  workflow: (id: string) => api<SiteWorkflow>(`/projects/${id}/workflow`),
  siteEngineers: (id: string) => api<{ id: string; name: string }[]>(`/projects/${id}/site-engineers`),
  engineer: (id: string) => api<ProjectEngineer>(`/projects/${id}/engineer`),
  setEngineer: (id: string, body: { userId: string | null; note?: string }) => api<ProjectEngineer>(`/projects/${id}/engineer`, { method: 'PUT', body }),

  boq: (id: string, boqId?: string) => api<BoqItem[]>(`/projects/${id}/boq${query(boqQ(boqId))}`),
  addItem: (id: string, body: BoqItemInput) => api<BoqItem>(`/projects/${id}/boq`, { method: 'POST', body }),
  updateItem: (id: string, itemId: string, body: Partial<BoqItemInput>) => api<BoqItem>(`/projects/${id}/boq/${itemId}`, { method: 'PATCH', body }),
  duplicateItem: (id: string, itemId: string) => api<BoqItem>(`/projects/${id}/boq/${itemId}/duplicate`, { method: 'POST', body: {} }),
  deleteItem: (id: string, itemId: string) => api<{ deleted: boolean }>(`/projects/${id}/boq/${itemId}`, { method: 'DELETE' }),
  importBoq: (id: string, form: FormData, dryRun: boolean, upsert = false) =>
    api<ImportResult>(`/projects/${id}/boq/import?${[dryRun ? 'dryRun=true' : '', upsert ? 'mode=upsert' : ''].filter(Boolean).join('&')}`, { method: 'POST', body: form }),
  boqView: (id: string, boqId?: string) => api<BoqView>(`/projects/${id}/boq-view${query(boqQ(boqId))}`),
  exportBoq: (id: string, format: 'xlsx' | 'csv' = 'xlsx', boqId?: string) => apiBlob(`/projects/${id}/boq-export${query(format === 'csv' ? 'format=csv' : undefined, boqQ(boqId))}`),
  boqPrintLink: (id: string, boqId?: string) => api<{ url: string }>(`/projects/${id}/boq-print-link${query(boqQ(boqId))}`),
  // A variation that was sent back: its corrected new total goes to the approver again.
  resubmitVariation: (id: string, variationId: string, body: { revisedQty: number; reason: string }) => api<unknown>(`/projects/${id}/variations/${variationId}/resubmit`, { method: 'POST', body }),
  saveColumns: (id: string, columns: BoqColumn[]) => api<BoqColumn[]>(`/projects/${id}/boq-columns`, { method: 'PUT', body: { columns } }),

  milestones: (id: string) => api<MilestoneList>(`/projects/${id}/milestones`),
  addMilestone: (id: string, body: MilestoneInput) => api<MilestoneList>(`/projects/${id}/milestones`, { method: 'POST', body }),
  updateMilestone: (id: string, mid: string, body: Partial<MilestoneInput>) => api<MilestoneList>(`/projects/${id}/milestones/${mid}`, { method: 'PATCH', body }),
  removeMilestone: (id: string, mid: string) => api<MilestoneList>(`/projects/${id}/milestones/${mid}`, { method: 'DELETE' }),
};
