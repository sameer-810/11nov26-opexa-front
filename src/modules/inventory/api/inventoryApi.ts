import { api, apiBlob } from '../../../shared/api/apiClient';
import { listPages } from '../../../shared/api/pages';
import type { Adjustment, AgeingRow, MaterialHistory, MaterialPrices, MaterialTrace, DamagedInput, Issue, LedgerRow, Material, MaterialInput, Party, Receiver, Resolution, StockCount, StockLevel, StockRow, Tool, ProjectTools, ToolHistory, ToolMaintenance, Transfer, Warehouse, WarehouseInput } from '../types';

const qs = (q: Record<string, string | undefined>) => {
  const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString();
  return p ? `?${p}` : '';
};
type Loc = { kind: 'warehouse' | 'site'; id: string; siteId?: string };
type LineIn = { materialId?: string; workOrderItemId?: string; billable?: boolean; qty: number };

export const inventoryApi = {
  materials: (q: { q?: string; verification?: 'pending' } = {}) => api<Material[]>(`/inventory/materials${qs(q)}`),
  // Without store/purchase rights the material is saved as "new – verify" for the purchaser.
  createMaterial: (body: MaterialInput) => api<Material>('/inventory/materials', { method: 'POST', body }),
  verifyMaterial: (id: string, body: Partial<Pick<MaterialInput, 'name' | 'unit' | 'category'>> = {}) => api<Material>(`/inventory/materials/${id}/verify`, { method: 'POST', body }),
  mergeMaterial: (id: string, intoId: string) => api<Material>(`/inventory/materials/${id}/merge`, { method: 'POST', body: { intoId } }),
  updateMaterial: (id: string, body: Partial<Material>) => api<Material>(`/inventory/materials/${id}`, { method: 'PATCH', body }),
  warehouses: (activeOnly = false) => api<Warehouse[]>(`/inventory/warehouses${activeOnly ? '?active=true' : ''}`),
  warehouseManagers: () => api<{ id: string; name: string; role: string }[]>('/inventory/warehouses/manager-options'),
  createWarehouse: (body: WarehouseInput) => api<Warehouse>('/inventory/warehouses', { method: 'POST', body }),
  updateWarehouse: (id: string, body: Partial<WarehouseInput>) => api<Warehouse>(`/inventory/warehouses/${id}`, { method: 'PATCH', body }),
  stock: (q: { kind?: string; locationId?: string; low?: string } = {}) => api<StockRow[]>(`/inventory/stock${qs(q)}`),
  movements: (q: Record<string, string | undefined> = {}) => api<LedgerRow[]>(`/inventory/movements${qs(q)}`),
  ageing: (warehouseId?: string) => api<AgeingRow[]>(`/inventory/reports/ageing${warehouseId ? `?warehouseId=${warehouseId}` : ''}`),
  trace: (id: string, q: { projectId?: string; kind?: string; locationId?: string } = {}) => api<MaterialTrace>(`/inventory/materials/${id}/trace${qs(q)}`),
  materialHistory: (id: string) => api<MaterialHistory>(`/inventory/materials/${id}/history`),
  materialPrices: (id: string) => api<MaterialPrices>(`/inventory/materials/${id}/prices`),
  valuation: () => api<{ locations: { location: { kind: string; id: string; name: string }; items: number; value: number }[]; total: number }>('/inventory/reports/valuation'),
  reconciliation: () => api<{ ok: boolean; checked: number; mismatches: unknown[]; negatives: unknown[] }>('/inventory/reconciliation'),
  transferPages: (projectId: string | undefined, pages: number) => listPages<Transfer>(`/inventory/transfers${qs({ projectId })}`, pages),
  transfers: (q: { status?: string; projectId?: string } = {}) => api<Transfer[]>(`/inventory/transfers${qs(q)}`),
  transfer: (id: string) => api<Transfer>(`/inventory/transfers/${id}`),
  createTransfer: (body: { fromWarehouseId: string; to: Loc; reason?: string; lines: LineIn[] }) => api<Transfer>('/inventory/transfers', { method: 'POST', body }),
  receivers: (id: string) => api<Receiver[]>(`/inventory/transfers/${id}/receivers`),
  confirm: (id: string, body: { note?: string; lines: { lineId: string; accepted: number; damaged: number; short: number }[] }) => api<Transfer>(`/inventory/transfers/${id}/confirm`, { method: 'POST', body }),
  resolve: (id: string, body: { remarks: string; lines: { lineId: string; action: Resolution }[] }) => api<Transfer>(`/inventory/transfers/${id}/resolve`, { method: 'POST', body }),
  dispatch: (id: string, body: { vehicleNo?: string; receiverId?: string; lines?: { lineId: string; qty: number }[] } = {}) => api<Transfer>(`/inventory/transfers/${id}/dispatch`, { method: 'POST', body }),
  receive: (id: string, lines: { lineId: string; qty: number }[]) => api<Transfer>(`/inventory/transfers/${id}/receive`, { method: 'POST', body: { lines } }),
  closeTransfer: (id: string, reason: string) => api<Transfer>(`/inventory/transfers/${id}/close`, { method: 'POST', body: { reason } }),
  issues: (q: { projectId?: string; status?: string; mine?: 'true' } = {}) => api<Issue[]>(`/inventory/issues${qs(q)}`),
  acceptIssue: (id: string) => api<Issue>(`/inventory/issues/${id}/accept`, { method: 'POST' }),
  rejectIssue: (id: string, reason: string) => api<Issue>(`/inventory/issues/${id}/reject`, { method: 'POST', body: { reason } }),
  resolveIssue: (id: string, note: string) => api<Issue>(`/inventory/issues/${id}/resolve`, { method: 'POST', body: { note } }),
  createIssue: (body: { from: Loc; issuedTo: { kind: 'subcontractor' | 'employee' | 'other'; name: string; refId?: string | null; workOrderId?: string }; purpose?: string; lines: LineIn[] }) => api<Issue>('/inventory/issues', { method: 'POST', body }),
  settleIssue: (id: string, action: 'return' | 'consume', lines: { lineId: string; qty: number }[]) => api<Issue>(`/inventory/issues/${id}/settle`, { method: 'POST', body: { action, lines } }),
  adjustments: (q: { status?: string } = {}) => api<Adjustment[]>(`/inventory/adjustments${qs(q)}`),
  createAdjustment: (body: { location: Loc; reason: string; lines: (Omit<LineIn, 'qty'> & { physicalQty: number })[] }) => api<Adjustment>('/inventory/adjustments', { method: 'POST', body }),
  decideAdjustment: (id: string, decision: 'approved' | 'rejected', note?: string) => api<Adjustment>(`/inventory/adjustments/${id}/decision`, { method: 'POST', body: { decision, note } }),
  markDamaged: (body: DamagedInput) => api<{ id: string; number: string }>('/inventory/damaged/mark', { method: 'POST', body }),
  writeOffDamaged: (body: DamagedInput) => api<{ id: string; number: string; status: string }>('/inventory/damaged/write-off', { method: 'POST', body }),
  returnDamaged: (body: DamagedInput) => api<{ id: string; number: string }>('/inventory/damaged/return', { method: 'POST', body }),
  settings: () => api<{ overReceiptTolerancePercent: number }>('/inventory/settings'),
  saveSettings: (body: { overReceiptTolerancePercent: number }) => api<{ overReceiptTolerancePercent: number }>('/inventory/settings', { method: 'PUT', body }),
  tools: (q: { status?: string; q?: string; due?: 'service' } = {}) => api<Tool[]>(`/inventory/tools${qs(q)}`),
  // The tools at one project, and the site's two messages to the main store about them.
  projectTools: (projectId: string) => api<ProjectTools>(`/projects/${projectId}/tools`),
  askForTool: (projectId: string, note: string) => api<null>(`/projects/${projectId}/tools/ask`, { method: 'POST', body: { note } }),
  sendToolBack: (projectId: string, toolId: string) => api<Tool>(`/projects/${projectId}/tools/${toolId}/send-back`, { method: 'POST', body: {} }),
  tool: (id: string) => api<ToolHistory>(`/inventory/tools/${id}`),
  createTool: (body: { name: string; serialNo?: string; category?: string }) => api<Tool>('/inventory/tools', { method: 'POST', body }),
  issueTool: (id: string, body: { holder: Party; projectId?: string; expectedReturn?: string; condition?: 'good' | 'fair' | 'needs_repair'; note?: string }) => api<Tool>(`/inventory/tools/${id}/issue`, { method: 'POST', body }),
  returnTool: (id: string, condition: 'good' | 'fair' | 'needs_repair' | 'damaged', extra: { returnedAt?: string; remarks?: string } = {}) => api<Tool>(`/inventory/tools/${id}/return`, { method: 'POST', body: { condition, ...extra } }),
  toolStatus: (id: string, action: 'missing' | 'damaged' | 'scrapped' | 'found', note: string, extra: { responsible?: Party; recoveryAmount?: number } = {}) => api<Tool>(`/inventory/tools/${id}/status`, { method: 'POST', body: { action, note, ...extra } }),
  sendForRepair: (id: string, body: { vendor?: string; notes?: string; date?: string; projectId?: string }) => api<Tool>(`/inventory/tools/${id}/repair`, { method: 'POST', body }),
  markRepaired: (id: string, body: { cost?: number; vendor?: string; notes?: string; date?: string; nextDueDate?: string; projectId?: string }) => api<Tool>(`/inventory/tools/${id}/repaired`, { method: 'POST', body }),
  addMaintenance: (id: string, body: { type: 'repair' | 'service' | 'calibration'; cost?: number; vendor?: string; notes?: string; date?: string; nextDueDate?: string; projectId?: string }) => api<ToolMaintenance>(`/inventory/tools/${id}/maintenance`, { method: 'POST', body }),
  counts: (q: { status?: string; kind?: string } = {}) => api<StockCount[]>(`/inventory/counts${qs(q)}`),
  count: (id: string) => api<StockCount>(`/inventory/counts/${id}`),
  startCount: (body: { location: Loc; countDate?: string; scope?: { type: 'all' | 'category' | 'selected'; category?: string; materialIds?: string[] }; note?: string }) => api<StockCount>('/inventory/counts', { method: 'POST', body }),
  // rate: only for lines with no known rate (systemRate 0); 0 clears an entered rate.
  saveCount: (id: string, lines: { materialId: string; countedQty: number; damagedQty?: number; rate?: number; reason?: string }[]) => api<StockCount>(`/inventory/counts/${id}/lines`, { method: 'PUT', body: { lines } }),
  submitCount: (id: string) => api<StockCount>(`/inventory/counts/${id}/submit`, { method: 'POST' }),
  cancelCount: (id: string, reason: string) => api<StockCount>(`/inventory/counts/${id}/cancel`, { method: 'POST', body: { reason } }),
  countExcel: (id: string) => apiBlob(`/inventory/counts/${id}/report.xlsx`),
  stockLevels: (q: { kind?: string; locationId?: string } = {}) => api<StockLevel[]>(`/inventory/stock-levels${qs(q)}`),
  saveStockLevel: (body: { materialId: string; location: Loc; minQty: number | null; reorderQty?: number }) => api<StockLevel>('/inventory/stock-levels', { method: 'PUT', body }),
};
