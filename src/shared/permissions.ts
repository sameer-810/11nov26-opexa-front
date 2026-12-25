import type { Organization, User } from '../modules/auth/types';

export const PERMS = {
  TEAM_MANAGE: 'team.manage',
  PROJECT_MANAGE: 'project.manage',
  BOQ_EDIT: 'boq.edit',
  BOQ_CREATE: 'boq.create',
  COMMERCIAL_VIEW: 'commercial.view',
  REQUISITION_CREATE: 'requisition.create',
  PURCHASE_MANAGE: 'purchase.manage',
  RECEIVING_RECORD: 'receiving.record',
  ATTENDANCE_SELF: 'attendance.self',
  ATTENDANCE_VIEW: 'attendance.viewAll',
  SETTINGS_MANAGE: 'settings.manage',
  PAYROLL_MANAGE: 'payroll.manage',
  INVOICE_CREATE: 'invoice.create',
  INVOICE_EDIT: 'invoice.edit',
  REPORTS_VIEW: 'reports.view',
  SERVICE_MANAGE: 'service.manage',
  SALES_MANAGE: 'sales.manage',
  APPROVAL_MANAGE: 'approval.manage',
  APPROVAL_ACT: 'approval.act',
  SUPPLIER_INVOICE_VERIFY: 'supplierInvoice.verify',
  STORE_MANAGE: 'store.manage',
  WAREHOUSE_MANAGE: 'warehouse.manage',
  AUDIT_VIEW: 'audit.view',
  // Q28: read-only rights (directors, HR).
  PROJECT_VIEW: 'project.view',
  TEAM_VIEW: 'team.view',
  SERVICE_VIEW: 'service.view',
} as const;

export const can = (user: User | null | undefined, permission: string) => Boolean(user?.permissions?.includes(permission));

// Optional modules switched on in Settings (the server refuses switched-off modules too). Missing = on, for sessions saved before the flag existed.
export const hasPayroll = (org: Organization | null | undefined) => org?.features?.payroll !== false;

// Approvals screen: approvers, approval admins, purchasers (first level of the default chain, Q10) and
// accounts (last level of the default expense chain, Q12).
export const canSeeApprovals = (user: User | null | undefined) => [PERMS.APPROVAL_ACT, PERMS.APPROVAL_MANAGE, PERMS.PURCHASE_MANAGE].some((p) => can(user, p)) || user?.role === 'accounts' || user?.role === 'hr';

export const canEditBoq = (user: User | null | undefined) => can(user, PERMS.BOQ_EDIT) || can(user, PERMS.PROJECT_MANAGE);
// Same rule as the server: the owner, people who manage projects, and anyone given "Create BOQs".
export const canCreateBoq = (user: User | null | undefined) => can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.BOQ_CREATE);

// Phase 4 (department isolation), same rules as the server: margins and client money are not for every report viewer.
// Cost, margin and profit (the server's seesProfit): commercial viewers, the accounts team and the read-only director.
// The project manager and the buyer do not see them unless the owner grants commercial.view.
export const canSeeCosting = (user: User | null | undefined) => [PERMS.COMMERCIAL_VIEW, PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT].some((p) => can(user, p)) || (can(user, PERMS.REPORTS_VIEW) && can(user, PERMS.PROJECT_VIEW));
export const canSeeReceivables = (user: User | null | undefined) => [PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_VIEW].some((p) => can(user, p));
