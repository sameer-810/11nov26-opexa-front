import { formatDate, todayLocal } from '../../shared/format';

const dayOf = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : todayLocal(new Date(iso)));
const daysAway = (iso: string) => Math.round((Date.parse(dayOf(iso)) - Date.parse(todayLocal())) / 86400000);
const NEAR: Record<number, string> = { [-1]: 'Yesterday', 0: 'Today', 1: 'Tomorrow' };

// "Today", "Tomorrow", "12 December"; the year only when it is another year.
export function dayText(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = dayOf(iso).split('-').map(Number) as [number, number, number];
  if (Number.isNaN(y)) return formatDate(iso);
  return NEAR[daysAway(iso)] ?? new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}
export const timeText = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
// "Today, 10:20 AM"
export const whenText = (iso: string | null | undefined) => (iso ? `${dayText(iso)}, ${timeText(iso)}` : '');
export const isPastOrToday = (iso: string) => daysAway(iso) <= 0;
