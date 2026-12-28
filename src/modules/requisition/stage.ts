import { todayLocal, formatNumber } from '../../shared/format';
import type { Requisition, RequisitionLine } from './types';

export type Stage = 'asked' | 'buy' | 'way' | 'site';
export const STAGES: { key: Stage; title: string; none: string }[] = [
  { key: 'asked', title: 'Asked', none: 'Nothing is waiting for an answer' }, { key: 'buy', title: 'To Buy', none: 'Nothing to buy' },
  { key: 'way', title: 'On The Way', none: 'Nothing is on the way' }, { key: 'site', title: 'At Site', none: 'Nothing has reached the site yet' },
];

// Where a request is on its way from the site's question to the site. A cancelled request is nowhere.
export function stageOf(r: Requisition): Stage | null {
  if (r.status === 'cancelled') return null;
  if (r.status !== 'open') return 'asked';
  if (r.closedAt || r.purchaseStatus === 'closed' || r.purchaseStatus === 'received') return 'site';
  return r.purchaseStatus === 'ordered' ? 'way' : 'buy';
}

export const STATUS_WORD = { draft: 'Draft, Not Sent', pending_approval: 'Waiting For Approval', open: 'Approved', rejected: 'Rejected', sent_back: 'Sent Back', cancelled: 'Cancelled' } as const;

export const dayMonth = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(new Date(iso).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) : '');
export const items = (n: number) => `${n} Item${n === 1 ? '' : 's'}`;
export const daysLate = (date: string | null | undefined) => (date ? Math.max(0, Math.round((Date.parse(todayLocal()) - Date.parse(date.slice(0, 10))) / 86400000)) : 0);
const waits = (l: RequisitionLine) => l.status !== 'rejected' && (l.pending ?? 0) > 0;
export const lateBy = (r: Requisition) => (r.status === 'open' && !r.closedAt && r.lines.some(waits) ? daysLate(r.neededBy) : 0);

// What a card says is in the request: the first item and how many more; on the way, how much of it came; and what is late.
export function inside(r: Requisition): { detail: string[]; bad?: string } {
  const stage = stageOf(r);
  const lines = r.lines.filter((l) => r.status !== 'open' || l.status !== 'rejected');
  const late = lateBy(r);
  const lateLine = late ? lines.find(waits) : undefined;
  const bad = lateLine ? `${lateLine.description}, ${late} day${late === 1 ? '' : 's'} late` : undefined;
  const asked = (l: RequisitionLine) => (r.status === 'open' ? l.qtyApproved ?? l.qtyRequested : l.qtyRequested);
  const text = (l: RequisitionLine) => (stage === 'way' && (l.received ?? 0) > 0 ? `${l.description}, ${formatNumber(l.received ?? 0)} of ${formatNumber(asked(l))} ${l.unit} came` : `${l.description}, ${formatNumber(asked(l))} ${l.unit}`);
  const shown = lines.filter((l) => l !== lateLine || lines.length === 1).slice(0, 1);
  const more = lines.length - shown.length - (lateLine && !shown.includes(lateLine) ? 1 : 0);
  return { detail: [...shown.map(text), ...(more > 0 ? [`${more} More Item${more === 1 ? '' : 's'}`] : [])], bad };
}
