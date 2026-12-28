import { api, apiBlob } from '../../shared/api/apiClient';
import { attachmentForm, type PickedFile } from '../requisition/api/requisitionApi';
import type { Attachment } from '../requisition/types';

export type SubType = 'labour' | 'supply_and_install' | 'specialist' | 'transport' | 'other';
export type Contact = { name: string; role?: string; phone?: string; email?: string };
export type Subcontractor = { id: string; code: string; name: string; type: SubType; contacts: Contact[]; contactPerson?: string; phone: string; email?: string; gstin: string | null; pan?: string | null; address?: string; categories: string[]; isActive: boolean };
export type Agreement = { id: string; number: string; subcontractorId: string; projectId: string; title: string; retentionPct: number; advanceRecoveryPct: number; status: string; revision: number; dlpEndsOn?: string | null };
export type WoLine = { id: string; workOrderItemId: string | null; quotedRate: number | null; serialNo: string; description: string; unit: string; qty: number; rate: number; value: number; approvedQty: number; enteredQty: number; pendingQty: number; progressPct: number };
export type WoStage = 'quotation' | 'negotiated' | 'final';
export type WorkOrder = { id: string; number: string; agreementId: string; subcontractorId: string; projectId: string; description: string; terms: string; workType: string; stage: WoStage; status: string; revision: number; value: number; quotedValue: number; approvedValue: number; progressPct: number; attachments: number; lines: WoLine[]; history: { revision: number; stage: string | null; at: string; reason: string; lines: { serialNo: string; description: string; qty: number; rate: number }[] }[] };
export type WorkOrderDetail = WorkOrder & { documents: Attachment[]; certificates: { id: string; number: string; status: string; gross: number; net: number; paid: number; createdAt: string }[] };
export type WoLineIn = { workOrderItemId?: string; description?: string; unit?: string; qty: number; rate: number };
export type Progress = { id: string; workOrderId: string; lineId: string; date: string; qty: number; labourCount: number | null; enteredBy: string; verifiedQty: number | null; approvedQty: number | null; location: string; remarks: string; status: string; certificateId: string | null; photoIds?: string[]; history: { status: string; qty: number; at: string; note: string }[] };
export type Payment = { index: number; amount: number; date: string; reference: string; mode: 'bank' | 'cheque' | 'upi' | 'cash'; proofId: string | null };
export type CertLine = { lineId: string; description: string; unit: string; qty: number; reportedQty?: number | null; rate: number; amount: number };
export type Certificate = { id: string; number: string; workOrderId: string; subcontractorId: string; projectId: string; status: string; lines?: CertLine[]; extraLines: { description: string; amount: number }[]; gross: number; gstPct: number; gstAmount: number; tdsPct: number; tdsAmount: number; retention: number; advanceRecovery: number; otherDeductions: { label: string; amount: number }[]; net: number; invoiceNo: string; invoiceDate: string | null; attachments: number; paid: number; outstanding: number; paymentStatus: 'unpaid' | 'part_paid' | 'paid' | null; payments: Payment[]; createdAt: string };
export type CertLineCum = CertLine & { contractQty: number; contractValue: number; previousQty: number; previousAmount: number; cumulativeQty: number; cumulativeAmount: number };
export type CertificateDetail = Omit<Certificate, 'lines'> & { lines: CertLineCum[]; workOrderNumber: string; contractValue: number; previousGross: number; cumulativeGross: number; documents: Attachment[] };
export type CertifyInput = { workOrderId: string; extraLines?: { description: string; amount: number }[]; gstPct?: number; tdsPct?: number; invoiceNo?: string; invoiceDate?: string; allowNoWork?: boolean };
export type SubcontractorFile = Subcontractor & { documents: Attachment[]; history: { at: string; action: string; by: string; remarks: string; changes: { field: string; old: unknown; new: unknown }[] }[]; agreements: { id: string; number: string; projectId: string; title: string; status: string; retentionPct: number }[]; workOrders: { id: string; number: string; projectId: string; stage: WoStage; status: string; value: number }[]; position: { workOrders: number; orderedValue: number; certifiedGross: number; netCertified: number; paid: number; outstanding: number; retentionHeld: number } };
export const SUB_TYPE: Record<SubType, string> = { labour: 'Labour Only', supply_and_install: 'Supply And Fixing', specialist: 'Specialist', transport: 'Transport', other: 'Other' };
export const STAGE_LABEL: Record<WoStage, string> = { quotation: 'Quotation', negotiated: 'Price Being Agreed', final: 'Price Agreed' };
export const PAY_MODE = { bank: 'Bank', cheque: 'Cheque', upi: 'UPI', cash: 'Cash' } as const;
export type SummaryRow = { subcontractorId: string; name: string; orderedValue: number; approvedValue: number; pendingWorkValue: number; certifiedGross: number; retentionHeld: number; retentionReleased?: number; advanceBalance: number; paid: number; outstanding: number; uncertifiedApprovedValue: number };

export type RetentionPosition = { agreementId: string; dlpEndsOn: string | null; held: number; released: number; available: number };
export type RetentionRelease = { id: string; number: string; agreementId: string; subcontractorId: string; amount: number; basis: 'dlp_completed' | 'manual'; reason: string; status: string; paid: number; outstanding: number; createdAt: string };
export type RegisterRow = { date: string; type: 'certificate' | 'payment' | 'retention_release'; reference: string; subcontractor: string; gross: number; deductions: number; retention: number; advanceRecovery: number; payable: number; paid: number; balance: number };
export type PaymentRegister = { rows: RegisterRow[]; totals: { gross: number; deductions: number; retention: number; advanceRecovery: number; payable: number; paid: number; balance: number } };

const P = '/subcontract';
// Project workspace: the server returns only that project's records.
const ofProject = (projectId?: string) => (projectId ? `?projectId=${projectId}` : '');

export const subcontractApi = {
  subcontractors: () => api<Subcontractor[]>(`${P}/subcontractors`),
  createSubcontractor: (body: { name: string; phone?: string; gstin?: string; type?: SubType }) => api<Subcontractor>(`${P}/subcontractors`, { method: 'POST', body }),
  updateSubcontractor: (id: string, body: Partial<{ name: string; phone: string; email: string; gstin: string; pan: string; address: string; type: SubType; contacts: Contact[]; isActive: boolean }>) => api<Subcontractor>(`${P}/subcontractors/${id}`, { method: 'PATCH', body }),
  subcontractor: (id: string) => api<SubcontractorFile>(`${P}/subcontractors/${id}`),
  addSubcontractorDocument: (id: string, picked: PickedFile, label?: string) => api<Attachment>(`${P}/subcontractors/${id}/documents`, { method: 'POST', body: attachmentForm(picked, label) }),
  subcontractorDocument: (id: string, docId: string) => apiBlob(`${P}/subcontractors/${id}/documents/${docId}`),
  agreements: (projectId?: string) => api<Agreement[]>(`${P}/agreements${ofProject(projectId)}`),
  createAgreement: (body: { subcontractorId: string; projectId: string; title: string; retentionPct?: number; advanceRecoveryPct?: number; dlpEndsOn?: string }) => api<Agreement>(`${P}/agreements`, { method: 'POST', body }),
  workOrders: (projectId?: string) => api<WorkOrder[]>(`${P}/work-orders${ofProject(projectId)}`),
  createWorkOrder: (body: { agreementId: string; stage?: WoStage; terms?: string; description?: string; workType?: 'installation' | 'other'; lines: WoLineIn[] }) => api<WorkOrder>(`${P}/work-orders`, { method: 'POST', body }),
  workOrder: (id: string) => api<WorkOrderDetail>(`${P}/work-orders/${id}`),
  negotiate: (id: string, body: { stage: 'negotiated' | 'final'; reason: string; terms?: string; lines: { lineId: string; rate: number; qty?: number }[] }) => api<WorkOrder>(`${P}/work-orders/${id}/negotiate`, { method: 'POST', body }),
  addWorkOrderAttachment: (id: string, picked: PickedFile, label?: string) => api<Attachment>(`${P}/work-orders/${id}/attachments`, { method: 'POST', body: attachmentForm(picked, label) }),
  workOrderAttachment: (id: string, docId: string) => apiBlob(`${P}/work-orders/${id}/attachments/${docId}`),
  workOrderPrintLink: (id: string) => api<{ url: string }>(`${P}/work-orders/${id}/print-link`),
  progress: (q = '') => api<Progress[]>(`${P}/progress${q}`),
  addProgress: (body: { workOrderId: string; lineId: string; date: string; qty: number; labourCount?: number; location?: string; remarks?: string }) => api<Progress>(`${P}/progress`, { method: 'POST', body }),
  addProgressPhoto: (id: string, picked: PickedFile) => api<{ id: string }>(`${P}/progress/${id}/photos`, { method: 'POST', body: attachmentForm(picked) }),
  progressPhoto: (id: string, photoId: string) => apiBlob(`${P}/progress/${id}/photos/${photoId}`),
  review: (id: string, action: 'verify' | 'approve' | 'reject' | 'request_correction', qty?: number, note?: string) => api<Progress>(`${P}/progress/${id}/review`, { method: 'POST', body: { action, qty, note } }),
  correct: (id: string, body: { qty: number; labourCount?: number; remarks?: string }) => api<Progress>(`${P}/progress/${id}`, { method: 'PATCH', body }),
  certificates: (projectId?: string) => api<Certificate[]>(`${P}/certificates${ofProject(projectId)}`),
  certificatePrintLink: (id: string) => api<{ url: string }>(`${P}/certificates/${id}/print-link`),
  certify: (body: CertifyInput) => api<Certificate>(`${P}/certificates`, { method: 'POST', body }),
  certificate: (id: string) => api<CertificateDetail>(`${P}/certificates/${id}`),
  addCertificateAttachment: (id: string, picked: PickedFile, label?: string) => api<Attachment>(`${P}/certificates/${id}/attachments`, { method: 'POST', body: attachmentForm(picked, label) }),
  certificateAttachment: (id: string, docId: string) => apiBlob(`${P}/certificates/${id}/attachments/${docId}`),
  pay: (id: string, amount: number, reference?: string, mode: Payment['mode'] = 'bank') => api<Certificate>(`${P}/certificates/${id}/payments`, { method: 'POST', body: { amount, date: new Date().toISOString(), reference, mode } }),
  addPaymentProof: (id: string, index: number, picked: PickedFile) => api<Certificate>(`${P}/certificates/${id}/payments/${index}/proof`, { method: 'POST', body: attachmentForm(picked) }),
  voucherLink: (id: string, index: number) => api<{ url: string }>(`${P}/certificates/${id}/payments/${index}/voucher-link`),
  retention: (agreementId: string) => api<RetentionPosition>(`${P}/agreements/${agreementId}/retention`),
  releases: () => api<RetentionRelease[]>(`${P}/retention-releases`),
  requestRelease: (body: { agreementId: string; amount: number; basis: 'dlp_completed' | 'manual'; reason?: string }) => api<RetentionRelease>(`${P}/retention-releases`, { method: 'POST', body }),
  payRelease: (id: string, amount: number, reference?: string) => api<RetentionRelease>(`${P}/retention-releases/${id}/payments`, { method: 'POST', body: { amount, date: new Date().toISOString(), reference } }),
  register: (subcontractorId = '') => api<PaymentRegister>(`${P}/payment-register${subcontractorId ? `?subcontractorId=${subcontractorId}` : ''}`),
  registerExcel: (subcontractorId = '') => apiBlob(`${P}/payment-register.xlsx${subcontractorId ? `?subcontractorId=${subcontractorId}` : ''}`),
  summary: (projectId?: string) => api<{ rows: SummaryRow[]; pendingReview: number }>(`${P}/summary${ofProject(projectId)}`),
};
