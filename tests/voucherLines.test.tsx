import type { Entry } from '../src/modules/expense/voucherLines';
import { byPerson, inProjectCost, voucherLines } from '../src/modules/expense/voucherLines';

const entry = (id: string, date: string, amount: number, over: Partial<Entry> = {}): Entry => ({ id, number: id, date, text: id, type: 'Travel', forName: 'Office', projectId: null, status: 'approved', amount, person: { id: 'u1', name: 'Sunil' }, paidOn: null, credit: false, comment: '', ...over });

test('debit on the day of the expense, credit on the day it was paid back, and the balance after each', () => {
  const lines = voucherLines([entry('b', '2026-12-05', 240), entry('a', '2026-12-02', 500, { status: 'paid', paidOn: '2026-12-09' }), entry('c', '2026-12-10', 90, { status: 'draft' })]);
  expect(lines.map((l) => [l.no, l.date, l.debit, l.credit, l.left, l.status])).toEqual([[1, '2026-12-02', 500, 0, 500, 'Approved'], [2, '2026-12-05', 240, 0, 740, 'Approved'], [3, '2026-12-09', 0, 500, 240, 'Received']]);
});

test('everyone: one row a person; what the office paid itself is not given back; only paid debit is project cost', () => {
  const all = [entry('a', '2026-12-02', 500, { status: 'paid', paidOn: '2026-12-09' }), entry('b', '2026-12-05', 240), entry('o', '2026-12-06', 1000, { person: null, status: 'paid' }), entry('r', '2026-12-07', 50, { person: null, status: 'paid', credit: true })];
  expect(byPerson(all)).toEqual([{ id: 'u1', name: 'Sunil', lines: 3, debit: 740, credit: 500, left: 240 }, { id: '', name: 'Paid by the office', lines: 2, debit: 1000, credit: 50, left: 0 }]);
  expect(all.filter(inProjectCost).map((e) => e.id)).toEqual(['a', 'o']);
});
