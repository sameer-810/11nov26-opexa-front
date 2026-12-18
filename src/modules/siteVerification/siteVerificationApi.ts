import { api, apiBlob } from '../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../requisition/api/requisitionApi';

export type VerificationOutcome = 'matches' | 'additional' | 'reduced' | 'changed' | 'extra_material';
export type SiteVerification = {
  id: string; number: string; siteId: string; siteName: string; boqNumber: string; workOrderItemId: string | null; serialNo: string; description: string; unit: string;
  outcome: VerificationOutcome; originalQty: number; approvedQty: number; actualQty: number | null; additionalQty: number; reducedQty: number;
  specDifference: string; reason: string; siteRemarks: string; extraMaterial: { description: string; unit: string; qty: number } | null;
  variation: { id: string; number: string; status: string } | null; requisitionId: string | null;
  inspectedBy: { id: string; name: string } | null; inspectedAt: string; attachments: { id: string; name: string }[];
};
export type VerificationInput = {
  siteId: string; outcome: VerificationOutcome; workOrderItemId?: string; actualQty?: number; changedQty?: number; revisedRate?: number; changeKind?: string;
  specDifference?: string; reason?: string; siteRemarks?: string; extraMaterial?: { description: string; unit: string; qty: number };
};
const base = (id: string) => `/projects/${id}/site-verifications`;

export const siteVerificationApi = {
  list: (id: string, siteId?: string) => api<SiteVerification[]>(`${base(id)}${siteId ? `?siteId=${siteId}` : ''}`),
  create: (id: string, body: VerificationInput) => api<SiteVerification>(base(id), { method: 'POST', body }),
  download: (id: string, vid: string, docId: string) => apiBlob(`${base(id)}/${vid}/attachments/${docId}`),
  raiseRequisition: (id: string, vid: string, body: { qty?: number; materialId?: string }) => api<{ id: string; number: string }>(`${base(id)}/${vid}/requisition`, { method: 'POST', body }),
  attach: (id: string, vid: string, picked: PickedFile) => api<SiteVerification>(`${base(id)}/${vid}/attachments`, { method: 'POST', body: attachmentForm(picked) }),
};
export const OUTCOME_LABEL: Record<VerificationOutcome, string> = { matches: 'Matches BOQ', additional: 'Additional work', reduced: 'Reduced work', changed: 'Changed work', extra_material: 'Extra material' };
