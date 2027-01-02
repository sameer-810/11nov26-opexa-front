import type { Role } from '../auth/types';
import type { PermissionInfo } from './types';

// The access page shows the rights of the server as parts of the app with See, Add, Edit and Approve.
// One right can open several boxes (whoever buys sees quotes and orders), so those boxes always change together.
// '' = there is no separate right for that box.
export const ACTIONS = ['See', 'Add', 'Edit', 'Approve'] as const;
export type Part = { name: string; keys: [see: string, add: string, edit: string, approve: string] };
export const SEES_ALL = 'project.view'; // the Full / Own choice above the table

const buy = 'purchase.manage';
const site = 'receiving.record';
const ask = 'requisition.create';
const run = 'project.manage';
const yes = 'approval.act';
const PARTS: Part[] = [
  { name: 'BOQ', keys: ['', 'boq.create', 'boq.edit', yes] },
  { name: 'BOQ Rates', keys: ['commercial.view', '', '', ''] },
  { name: 'Material Request', keys: ['', ask, ask, yes] },
  { name: 'More Than The BOQ', keys: ['', '', '', 'requisition.overrideBoq'] },
  { name: 'Quotes', keys: [buy, buy, buy, yes] },
  { name: 'Supplier Order', keys: [buy, buy, buy, yes] },
  { name: 'Local Purchase', keys: [site, site, site, yes] },
  { name: 'Main Store', keys: ['store.manage', 'store.manage', 'store.manage', ''] },
  { name: 'Make A New Store', keys: ['', 'warehouse.manage', 'warehouse.manage', ''] },
  { name: 'Project Store', keys: [site, site, site, ''] },
  { name: 'Challans', keys: [site, site, site, ''] },
  { name: 'Tools', keys: ['store.manage', 'store.manage', 'store.manage', ''] },
  { name: 'Projects', keys: ['', run, run, ''] },
  { name: 'Work Done', keys: [site, site, '', run] },
  { name: 'Site Check, Testing', keys: ['', ask, ask, ''] },
  { name: 'Contractors', keys: ['', run, run, yes] },
  { name: 'Service Calls', keys: ['service.view', 'service.manage', 'service.manage', ''] },
  { name: 'Client Bills', keys: ['', 'invoice.create', 'invoice.edit', ''] },
  { name: 'Supplier Bills', keys: ['supplierInvoice.verify', 'supplierInvoice.verify', 'supplierInvoice.verify', yes] },
  { name: 'Expenses', keys: ['', '', '', yes] },
  { name: 'Sales', keys: ['sales.manage', 'sales.manage', 'sales.manage', ''] },
  { name: 'Attendance', keys: ['attendance.viewAll', 'attendance.self', '', ''] },
  { name: 'Payroll', keys: ['payroll.manage', 'payroll.manage', 'payroll.manage', ''] },
  { name: 'Reports', keys: ['reports.view', '', '', ''] },
  { name: 'People', keys: ['team.view', 'team.manage', 'team.manage', ''] },
  { name: 'History', keys: ['audit.view', '', '', ''] },
  { name: 'Company Settings', keys: ['', '', 'settings.manage', ''] },
  { name: 'Approval Rules', keys: ['', '', 'approval.manage', ''] },
];

export const keysOf = (p: Part) => [...new Set(p.keys.filter(Boolean))];

// Only rights this server knows; a right added there later still gets a row of its own, with the server's words.
export function partsFor(catalog: PermissionInfo[]): Part[] {
  const known = new Set(catalog.map((c) => c.key));
  const parts = PARTS.map((p) => ({ ...p, keys: p.keys.map((k) => (known.has(k) ? k : '')) as Part['keys'] })).filter((p) => keysOf(p).length);
  const shown = new Set([SEES_ALL, ...parts.flatMap(keysOf)]);
  return [...parts, ...catalog.filter((c) => !shown.has(c.key)).map((c): Part => ({ name: c.label, keys: ['', '', c.key, ''] }))];
}

// Same rule as the server: these roles look at every project of the company, whatever is ticked.
const WIDE_ROLES: Role[] = ['project_manager', 'purchaser', 'accounts'];
export const roleSeesAll = (role: string) => role === 'owner' || WIDE_ROLES.includes(role as Role);
export const seesAll = (m: { role: string; permissions: string[] }) => roleSeesAll(m.role) || m.permissions.includes(SEES_ALL);

// GPS attendance switch: only these roles may change it for someone else (the server enforces it too, and blocks your own).
export const GPS_ROLES: string[] = ['owner', 'admin', 'project_manager'];
export const canManageGps = (me: { id: string; role: string } | null | undefined, personId: string) => !!me && GPS_ROLES.includes(me.role) && me.id !== personId;
export const GPS_OPTIONS = [{ value: 'gps', label: 'GPS Tracking Enabled' }, { value: 'standard', label: 'Standard Attendance — No GPS' }];
