import { todayLocal } from '../../shared/format';
import type { Invoice } from './invoiceApi';

// A client has 30 days to pay: the same rule as the "payment overdue" message.
const TERMS_DAYS = 30;
const DAY = 86400000;
const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getTime();

export const dueOf = (i: Pick<Invoice, 'invoiceDate'>) => new Date(utc(i.invoiceDate) + TERMS_DAYS * DAY).toISOString().slice(0, 10);
export const lateDays = (i: Pick<Invoice, 'invoiceDate'>) => Math.round((utc(todayLocal()) - utc(dueOf(i))) / DAY);
export const daysWord = (n: number) => `${n} ${n === 1 ? 'day' : 'days'} late`;

// Where a bill is: to check (saved), to send (an approval it needed is through), waiting for money, paid.
export type BillStage = 'making' | 'check' | 'send' | 'waiting' | 'paid' | 'cancelled';
export const stageOf = (i: Invoice): BillStage => {
  if (i.status === 'cancelled') return 'cancelled';
  if (i.status === 'issued') return (i.outstanding ?? 0) > 0.5 ? 'waiting' : 'paid';
  const asked = i.earlyBilling?.status;
  return asked === 'approved' ? 'send' : asked === 'rejected' || asked === 'sent_back' ? 'making' : 'check';
};
export const billName = (i: Invoice) => i.raLabel ?? (i.status === 'draft' ? i.label : i.invoiceType === 'advance' ? 'Advance Bill' : i.label);
