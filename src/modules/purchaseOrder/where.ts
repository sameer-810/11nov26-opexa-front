import { formatMoney, formatNumber, todayLocal } from '../../shared/format';
import { DELIVERY_LABEL, type PurchaseOrder } from './types';

type Order = Pick<PurchaseOrder, 'status' | 'deliveryStatus' | 'expectedDate' | 'lines' | 'lots'>;
const DAY = 86400000;

// "28 December", with the year only when it is not this year.
export const dayMonth = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};
// Whole rupees without .00, as in the design.
export const rupees = (n: number) => formatMoney(n).replace(/\.00$/, '');
export const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;
export const daysLate = (date: string | null | undefined) => (date ? Math.max(0, Math.round((Date.parse(todayLocal()) - Date.parse(date.slice(0, 10))) / DAY)) : 0);

export const came = (l: PurchaseOrder['lines'][number]) => l.delivery?.accepted ?? 0;
export const toCome = (l: PurchaseOrder['lines'][number]) => l.delivery?.pending ?? l.pending;
export const allCame = (o: Order) => o.lines.length > 0 && o.lines.every((l) => l.delivery !== undefined && toCome(l) <= 0);
export const lastCame = (o: Order) => o.lots.map((l) => l.receivedAt ?? '').sort().pop() || null;
export const isLate = (o: Order) => o.status === 'issued' && !allCame(o) && daysLate(o.expectedDate) > 0;

// Where an order is, in a few words: late, partly come, due or received.
export function whereIsIt(o: Order): { text: string; bad?: boolean } {
  if (o.status === 'cancelled') return { text: 'Cancelled' };
  if (allCame(o)) return { text: lastCame(o) ? `Received ${dayMonth(lastCame(o))}` : 'Received' };
  if (isLate(o)) return { text: `${plural(daysLate(o.expectedDate), 'day')} late`, bad: true };
  const some = o.lines.filter((l) => came(l) > 0);
  if (some.length && o.lines.length === 1) return { text: `${formatNumber(came(o.lines[0]))} of ${formatNumber(o.lines[0].qty)} ${o.lines[0].unit} received` };
  if (some.length) return { text: `${o.lines.filter((l) => toCome(l) <= 0).length} of ${o.lines.length} items received` };
  return { text: o.expectedDate ? `Due ${dayMonth(o.expectedDate)}` : DELIVERY_LABEL[o.deliveryStatus] };
}
