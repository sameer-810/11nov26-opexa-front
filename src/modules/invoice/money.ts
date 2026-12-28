import { formatMoney, formatShortMoney } from '../../shared/format';

// Whole rupees read without paise: ₹1,72,800 and not ₹1,72,800.00.
const trim = (s: string) => s.replace(/\.00$/, '');
export const rupees = (n: number) => trim(formatMoney(n));
export const shortRupees = (n: number) => trim(formatShortMoney(n));
// 2 January; with short: 2 Jan
export const dayMonth = (iso: string | null | undefined, short = false) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: short ? 'short' : 'long' }) : '');
