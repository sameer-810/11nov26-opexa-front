import { colors } from '../../shared/designSystem';
import type { IconName } from '../../shared/ui/Icon';
import type { AppNotification } from './api/notificationApi';

export type Look = { label: string; icon: IconName; color: string; back: string };

const BLUE = { color: colors.info, back: '#E8F0FD' };
const GREEN = { color: colors.success, back: '#E3F3E9' };
const ORANGE = { color: colors.warning, back: '#FCEEDD' };
const RED = { color: colors.danger, back: '#FBE7E3' };

// What a message is about, by the first part of its type ("po.created" is a purchase order). Everything the server
// sends is listed; a type that comes later falls back to the plain bell.
const KINDS: [RegExp, Look][] = [
  [/^boq\./, { label: 'BOQ', icon: 'table', ...BLUE }],
  [/^(requisition\.|reminder\.requisition)/, { label: 'Material Request', icon: 'clipboard', ...BLUE }],
  [/^(po|rfq|selection|supplier_invoice|local)\.|^reminder\.po/, { label: 'Purchase', icon: 'cart', ...BLUE }],
  [/^(dispatch|challan|lot|over_receipt)\.|^reminder\.(lot|returnable)/, { label: 'Delivery', icon: 'truck', ...GREEN }],
  [/^transfer\./, { label: 'Store Transfer', icon: 'swap', ...GREEN }],
  [/^(issue|return|stock)\./, { label: 'Store', icon: 'box', ...GREEN }],
  [/^tool\./, { label: 'Tools', icon: 'tool', ...GREEN }],
  [/^attendance\./, { label: 'Attendance', icon: 'calendar', ...ORANGE }],
  [/^(payroll|expense|payment|retention|bg|amc\.creditNote|subcontract\.paid)/, { label: 'Finance', icon: 'rupee', ...ORANGE }],
  [/^(project|site|handover|closure|subcontract)\.|^reminder\.milestone/, { label: 'Project', icon: 'folder', ...BLUE }],
  [/^reminder\./, { label: 'Reminder', icon: 'clock', ...ORANGE }],
  [/^(service|amc)\./, { label: 'Service', icon: 'tool', ...BLUE }],
  [/^sales\./, { label: 'Sales', icon: 'trend', ...BLUE }],
];
const PLAIN: Look = { label: 'Message', icon: 'bell', ...BLUE };
// Something went wrong or is late: the same picture, in red.
const TROUBLE = /(rejected|short|low|overdue|mismatch|discrepancy|damaged|cancelled|exception|costOverrun|variance|expiry)$/;

export function lookOf(n: Pick<AppNotification, 'type' | 'meta'>): Look {
  let look = KINDS.find(([re]) => re.test(n.type))?.[1];
  // An approval shows the kind of record it is about.
  if (!look && n.type.startsWith('approval.')) {
    const about = (n.meta?.approvalType ?? '').toLowerCase();
    const of = (type: string) => KINDS.find(([re]) => re.test(type))?.[1];
    look = { ...(about.includes('boq') ? of('boq.') : /requi|request/.test(about) ? of('requisition.') : /purchase|supplier/.test(about) ? of('po.') : { ...PLAIN, icon: 'check' as const })!, label: 'Approval' };
  }
  look ??= PLAIN;
  return TROUBLE.test(n.type) ? { ...look, ...RED } : look;
}
