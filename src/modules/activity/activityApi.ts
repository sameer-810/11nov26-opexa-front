import { api } from '../../shared/api/apiClient';
import { can, PERMS } from '../../shared/permissions';
import type { User } from '../auth/types';

export type AuditValue = string | number | boolean | null;
export type ActivityEntry = {
  id: string;
  entityType: string;
  entityId: string;
  entityNumber: string | null;
  action: string;
  projectId: string | null;
  project: { code: string; name: string } | null;
  workOrderItemId: string | null;
  user: { id: string; name: string | null; role: string | null } | null;
  at: string;
  changes: { field: string; old: AuditValue; new: AuditValue }[];
  approvalStatus: string | null;
  approverId: string | null;
  remarks: string | null;
  documentIds: string[];
  // Phase 11: where it happened, what it came from and who must act (names resolved by the server).
  siteId?: string | null; site?: string | null; warehouseId?: string | null; store?: string | null;
  source?: { type: string; id: string; number: string | null } | null; assignedUserId?: string | null; assignedTo?: string | null;
};
export type ActivityPage = { items: ActivityEntry[]; total: number; page: number; limit: number };
export type ActivityFilters = { projectId?: string; entityType?: string; userId?: string; from?: string; to?: string; page?: number; limit?: number };

// Record types written to the history, as people call them.
export const ENTITY_LABEL: Record<string, string> = {
  project: 'Project', boq: 'BOQ', boq_item: 'BOQ Line', boq_revision: 'BOQ Change', milestone: 'Plan Step', requisition: 'Material Request', requisition_line: 'Material Request Line',
  purchase_order: 'Order', rfq: 'Price Asking', selection: 'Supplier Choice', quote: 'Quote', supplier_invoice: 'Supplier Bill', supplier_payment: 'Supplier Payment', supplier_price: 'Supplier Price', vendor: 'Supplier',
  delivery_challan: 'Challan', stock_transfer: 'Material Transfer', transfer: 'Material Transfer', site_transfer: 'Material Transfer', stock_adjustment: 'Stock Change', material_return: 'Return', over_receipt: 'Extra Material', stock_damage: 'Damaged Material',
  invoice: 'Bill', client_receipt: 'Money From Client', expense: 'Voucher', amc: 'AMC', asset: 'Machine', user: 'Person', access: 'Page',
  attendance: 'Attendance', attendance_correction: 'Attendance Change', leave: 'Leave', additional_work: 'Extra Work', work_order: 'Contractor Order', subcontract_work_order: 'Contractor Order', work_certificate: 'Contractor Bill', subcontract_certificate: 'Contractor Bill', subcontractor: 'Contractor',
  change_request: 'Change Request', retention_release: 'Held Money', project_estimate: 'Project Estimate', project_document: 'Document', site_verification: 'Site Check', commissioning_test: 'Test',
  subcontract_progress: 'Contractor Work', material_issue: 'Material Issue', goods_receipt: 'Material Received', usage: 'Work Done', local_purchase: 'Local Purchase', boq_variation: 'BOQ Change', closure_exception: 'Close Project Request',
  warehouse: 'Main Store', physical_count: 'Store Count', stock_level: 'Stock Level', tool: 'Tool', payroll_run: 'Salary', pay_profile: 'Salary Details', salary_advance: 'Salary Advance',
};
export const words = (t: string) => t.replace(/_/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
export const entityLabel = (t: string) => ENTITY_LABEL[t] ?? words(t);
const ACTION: Record<string, string> = {
  created: 'Made', drafted: 'Started', updated: 'Changed', revised: 'Changed', submitted: 'Asked For Approval', approval_submitted: 'Asked For Approval', requested: 'Asked For', approval_approved: 'Approved', approval_rejected: 'Rejected', approval_sent_back: 'Sent Back',
  approve: 'Approved', cancel: 'Cancelled', rematch: 'Checked Again', dispatched: 'Sent', confirmed: 'Received', installed: 'Fixed', issued: 'Given Out', routed: 'Sent To', recorded: 'Added', counted: 'Counted', corrected: 'Corrected', uploaded: 'Added', version_added: 'Added New Version Of', note_added: 'Added',
  attachment_added: 'Added A File To', quotation_received: 'Quote Came For', repair_sent: 'Sent For Repair', tool_returning: 'Coming Back', access_denied: 'Was Not Allowed To Open', deleted: 'Deleted', archived: 'Moved To Old Files',
};
export const actionLabel = (a: string) => ACTION[a] ?? words(a.replace(/^approval_/, ''));
// "Asked For Approval, Material Request MR-0014"
export function whatHappened(e: Pick<ActivityEntry, 'action' | 'entityType' | 'entityNumber'>): string {
  if (e.action === 'login') return 'Signed In';
  if (e.entityType === 'invoice' && e.action === 'issued') return `Sent Bill ${e.entityNumber ?? ''}`.trim();
  const what = [entityLabel(e.entityType), e.entityNumber].filter(Boolean).join(' ');
  return `${actionLabel(e.action)} ${what}`;
}

// Stored field names (projectManagerId, plannedDate…) as people read them: "Project Manager", "Planned Date".
export const fieldLabel = (f: string) => {
  const t = f.replace(/Id$/, '').replace(/At$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return words(t);
};

// The company-wide log is for people with audit.view; project members read their project's activity.
export const canSeeActivityLog = (u: User | null | undefined) => can(u, PERMS.AUDIT_VIEW);

const qs = (f: ActivityFilters) => {
  const p = Object.entries(f).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`);
  return p.length ? `?${p.join('&')}` : '';
};

export const activityApi = {
  list: (f: ActivityFilters) => api<ActivityPage>(`/activity${qs(f)}`),
  forEntity: (entityType: string, entityId: string) => api<ActivityEntry[]>(`/activity/${entityType}/${entityId}`),
};
