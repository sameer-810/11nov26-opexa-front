import { todayLocal } from '../../shared/format';

// "2026-12" for the month of a day, its name, and its first and last day.
export const monthOf = (ymd: string) => ymd.slice(0, 7);
export const thisMonth = () => monthOf(todayLocal());
export const monthName = (month: string, year = false) => new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', ...(year ? { year: 'numeric' } : {}) });
export const monthEnd = (month: string) => { const [y, m] = month.split('-').map(Number); return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };
// This month and the ones before it, newest first.
export const lastMonths = (count = 12) => {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => monthOf(todayLocal(new Date(now.getFullYear(), now.getMonth() - i, 1)))).map((m) => ({ value: m, label: monthName(m, true) }));
};
