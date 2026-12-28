import { STATUS_LABEL, type Expense, type ExpenseStatus, type LedgerLine } from './expenseApi';

// One expense as the voucher pages need it. person is null when the office paid it straight away.
export type Entry = { id: string; number: string | null; date: string; text: string; type: string; forName: string; projectId: string | null; status: ExpenseStatus; amount: number; person: { id: string; name: string } | null; paidOn: string | null; credit: boolean; comment: string };
export type Line = { key: string; no: number; date: string; text: string; type: string; forName: string; by: string; debit: number; credit: number; left: number; status: string; entry: Entry };

export const fromExpense = (e: Expense): Entry => ({
  id: e.id, number: e.number, date: e.date, text: e.note || e.category, type: e.category, forName: e.projectName ?? 'Office', projectId: e.projectId, status: e.status, amount: e.amount,
  person: e.direct || !e.employee?.id ? null : { id: e.employee.id, name: e.employee.name ?? '' }, paidOn: e.payment?.paidDate ?? null, credit: e.side === 'credit', comment: e.reviewComment,
});
export const fromLedger = (r: LedgerLine): Entry => ({
  id: r.id, number: r.number, date: r.date, text: r.note || r.particular, type: r.category ?? '', forName: r.projectName ?? r.projectCode ?? 'Office', projectId: r.projectId ?? null, status: r.status, amount: r.dr ?? r.cr ?? 0,
  person: r.person?.id ? { id: r.person.id, name: r.person.name ?? '' } : null, paidOn: r.paidDate ?? null, credit: r.cr != null, comment: '',
});

// Not in the voucher: still being written, sent back, rejected or cancelled.
export const inVoucher = (e: Entry) => ['submitted', 'approved', 'paid'].includes(e.status);
// The same rule as the project cost: what is paid counts, money taken back never does.
export const inProjectCost = (e: Entry) => e.status === 'paid' && !e.credit;

// The voucher of one or more people: a debit for each expense, and a credit on the day the office paid it back.
export function voucherLines(entries: Entry[]): Line[] {
  const lines = entries.filter(inVoucher).flatMap((e) => {
    const base = { date: e.date, type: e.type, forName: e.forName, by: e.person?.name ?? 'Office', left: 0, no: 0, entry: e };
    const first = { ...base, key: e.id, text: e.text, debit: e.credit ? 0 : e.amount, credit: e.credit ? e.amount : 0, status: e.status === 'paid' ? 'Approved' : STATUS_LABEL[e.status] };
    return e.person && e.status === 'paid' ? [first, { ...base, key: `${e.id}-back`, date: e.paidOn ?? e.date, text: 'Received from office', type: '', forName: '', debit: 0, credit: e.amount, status: 'Received' }] : [first];
  });
  lines.sort((a, b) => a.date.localeCompare(b.date) || a.credit - b.credit);
  let left = 0;
  return lines.map((l, i) => { left += l.debit - l.credit; return { ...l, no: i + 1, left }; });
}

export const totals = (lines: Line[]) => ({ debit: lines.reduce((n, l) => n + l.debit, 0), credit: lines.reduce((n, l) => n + l.credit, 0) });

export type PersonTotal = { id: string; name: string; lines: number; debit: number; credit: number; left: number };
// One row for each person. What the office paid straight away is one row with nothing to give back.
export function byPerson(entries: Entry[]): PersonTotal[] {
  const people = new Map<string, Entry[]>();
  for (const e of entries.filter(inVoucher)) people.set(e.person?.id ?? '', [...(people.get(e.person?.id ?? '') ?? []), e]);
  return [...people].map(([id, own]) => {
    const lines = voucherLines(own);
    const t = totals(lines);
    return { id, name: own[0].person?.name ?? 'Paid by the office', lines: lines.length, ...t, left: id ? t.debit - t.credit : 0 };
  }).sort((a, b) => (a.id ? 0 : 1) - (b.id ? 0 : 1) || b.left - a.left);
}
