import { api, apiBlob } from '../../../shared/api/apiClient';
import { listPages } from '../../../shared/api/pages';
import { attachmentForm, type PickedFile } from '../../requisition/api/requisitionApi';
import type { Attachment } from '../../requisition/types';
import type { ExecutionSource, IssueReturn, MaterialReturn, NewReturn, NewStockCount, NewUsage, ProjectStore, StockCount, Usage, WarehouseChoice } from '../types';

export type TransferTarget = { id: string; code: string; name: string };
export type TargetItem = { id: string; serialNo: string; description: string; unit: string };

const keyed = (key?: string) => (key ? { 'Idempotency-Key': key } : undefined);

export const materialApi = {
  transferTargets: () => api<TransferTarget[]>('/transfer-targets'),
  transferTargetItems: (projectId: string) => api<TargetItem[]>(`/transfer-targets/${projectId}/items`),
  returnPages: (projectId: string | undefined, pages: number) => listPages<MaterialReturn>(projectId ? `/projects/${projectId}/returns` : '/returns', pages),
  returns: (projectId?: string, status?: string) =>
    api<MaterialReturn[]>(`${projectId ? `/projects/${projectId}/returns` : '/returns'}${status ? `?status=${status}` : ''}`),
  getReturn: (id: string) => api<MaterialReturn>(`/returns/${id}`),
  createReturn: (projectId: string, body: NewReturn, key?: string) => api<MaterialReturn>(`/projects/${projectId}/returns`, { method: 'POST', body, headers: keyed(key) }),
  // receivedLines: on acceptance, what actually arrived per line when less than sent.
  decide: (id: string, decision: 'accepted' | 'rejected', note?: string, receivedLines?: { lineId: string; qtyReceived: number }[]) =>
    api<MaterialReturn>(`/returns/${id}/decision`, { method: 'POST', body: { decision, note, ...(receivedLines?.length ? { receivedLines } : {}) } }),
  warehouses: () => api<WarehouseChoice[]>('/transfer-targets/warehouses'),
  // Phase 8 routed store returns.
  routeReturn: (id: string, warehouseId: string, note?: string) => api<MaterialReturn>(`/returns/${id}/route`, { method: 'POST', body: { warehouseId, note } }),
  rejectReturn: (id: string, reason: string) => api<MaterialReturn>(`/returns/${id}/reject`, { method: 'POST', body: { reason } }),
  dispatchReturn: (id: string, body: { vehicleNo?: string; challanNo?: string; note?: string; lines?: { lineId: string; qty: number }[] }) => api<MaterialReturn>(`/returns/${id}/dispatch`, { method: 'POST', body }),
  receiveReturn: (id: string, body: { note?: string; lines?: { lineId: string; qtyReceived: number; qtyDamaged?: number }[] }, key?: string) => api<MaterialReturn>(`/returns/${id}/receive`, { method: 'POST', body, headers: keyed(key) }),
  resolveReturn: (id: string, body: { remarks: string; lines: { lineId: string; action: 'found' | 'shortage' | 'back_to_site' }[] }, key?: string) => api<MaterialReturn>(`/returns/${id}/resolve`, { method: 'POST', body, headers: keyed(key) }),
  addAttachment: (id: string, picked: PickedFile) => api<MaterialReturn>(`/returns/${id}/attachments`, { method: 'POST', body: attachmentForm(picked) }),
  downloadAttachment: (id: string, a: Pick<Attachment, 'id'>) => apiBlob(`/returns/${id}/attachments/${a.id}`),
  printLink: (id: string, kind: 'challan' | 'gatepass') => api<{ url: string }>(`/returns/${id}/print-link/${kind}`),
  store: (projectId: string) => api<ProjectStore>(`/projects/${projectId}/store`),
  usage: (projectId: string) => api<Usage[]>(`/projects/${projectId}/usage`),
  addUsage: (projectId: string, body: NewUsage) => api<Usage>(`/projects/${projectId}/usage`, { method: 'POST', body }),
  accept: (projectId: string, usageId: string, body: { receiverName?: string }, key: string) => api<Usage>(`/projects/${projectId}/usage/${usageId}/accept`, { method: 'POST', body, headers: keyed(key) }),
  cancelUsage: (projectId: string, usageId: string, reason: string, key: string) => api<Usage>(`/projects/${projectId}/usage/${usageId}/cancel`, { method: 'POST', body: { reason }, headers: keyed(key) }),
  issueReturn: (projectId: string, usageId: string, body: IssueReturn, key: string) => api<MaterialReturn>(`/projects/${projectId}/usage/${usageId}/returns`, { method: 'POST', body, headers: keyed(key) }),
  sources: (projectId: string, workOrderItemId?: string) => api<{ executionQty: number; sources: ExecutionSource[] }>(`/projects/${projectId}/usage/sources${workOrderItemId ? `?workOrderItemId=${workOrderItemId}` : ''}`),
  counts: (projectId: string) => api<StockCount[]>(`/projects/${projectId}/stock-counts`),
  count: (projectId: string, id: string) => api<StockCount>(`/projects/${projectId}/stock-counts/${id}`),
  addCount: (projectId: string, body: NewStockCount) => api<StockCount>(`/projects/${projectId}/stock-counts`, { method: 'POST', body }),
};
