import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, Panel, Two, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Fill } from '../../invoice/components/Fill';
import { dayMonth, rupees } from '../../invoice/money';
import { STATUS_LABEL, statusTone } from '../expenseApi';
import { monthName, monthOf, thisMonth } from '../months';
import { inVoucher, totals, voucherLines, type Entry, type Line } from '../voucherLines';

type Props = { entries: Entry[]; inProject: boolean; exportName: string; onOpen: (id: string) => void };
const ALL = 'all';
const amount = (n: number) => (n ? rupees(n) : '');
const tone = (l: Line) => (l.status === 'Waiting' ? 'warning' : 'success');

// The voucher of one person, like a ledger: debit is money paid, credit is money the office gave back.
export function VoucherTable({ entries, inProject, exportName, onOpen }: Props) {
  const phone = !useWide(700);
  const all = voucherLines(entries);
  const months = [...new Set([thisMonth(), ...all.map((l) => monthOf(l.date))])].sort().reverse();
  const [month, setMonth] = useState(thisMonth());
  const shown = month === ALL ? all : all.filter((l) => monthOf(l.date) === month);
  const before = month === ALL ? 0 : all.filter((l) => monthOf(l.date) < month).at(-1)?.left ?? 0;
  const rows = shown.map((l, i) => ({ ...l, no: i + 1 }));
  const t = totals(rows);
  const left = before + t.debit - t.credit;
  const label = month === ALL ? 'Total' : `${monthName(month)} Total`;
  const out = entries.filter((e) => !inVoucher(e));

  const wide: Column<Line>[] = [
    { key: 'no', label: 'Sr. No.', width: 60, noExport: true, render: (l) => String(l.no) },
    { key: 'date', label: 'Date', width: 75, render: (l) => dayMonth(l.date, true) },
    { key: 'text', label: 'Particulars', width: 210, render: (l) => <Fill><Text style={[styles.text, l.credit > 0 && styles.b]}>{l.text}</Text></Fill>, csv: (l) => l.text, total: () => label },
    inProject ? { key: 'type', label: 'Type', width: 120, render: (l) => l.type || '—' } : { key: 'for', label: 'For', width: 130, render: (l) => l.forName || '—' },
    { key: 'debit', label: 'Debit', width: 90, align: 'right', render: (l) => amount(l.debit), csv: (l) => l.debit || '', total: () => rupees(t.debit) },
    { key: 'credit', label: 'Credit', width: 90, align: 'right', render: (l) => amount(l.credit), csv: (l) => l.credit || '', textStyle: () => styles.credit, total: () => rupees(t.credit) },
    { key: 'left', label: 'To Receive', width: 100, align: 'right', render: (l) => rupees(l.left), csv: (l) => l.left, total: () => rupees(left) },
    { key: 'status', label: 'Status', width: 110, render: (l) => <StatusChip label={l.status} tone={tone(l)} />, csv: (l) => l.status },
  ];
  const narrow: Column<Line>[] = [
    { key: 'text', label: 'Particulars', width: 130, render: (l) => <Fill><Two title={`${l.no}. ${l.text}`} sub={`${dayMonth(l.date, true)}, ${l.status.toLowerCase()}`} /></Fill>, csv: (l) => l.text },
    { key: 'debit', label: 'Debit', width: 66, align: 'right', render: (l) => amount(l.debit), csv: (l) => l.debit || '', total: () => rupees(t.debit) },
    { key: 'credit', label: 'Credit', width: 66, align: 'right', render: (l) => amount(l.credit), csv: (l) => l.credit || '', textStyle: () => styles.credit, total: () => rupees(t.credit) },
  ];

  return (
    <View style={styles.gap} testID="my-voucher">
      {out.length ? (
        <DataTable testID="voucher-out" rows={out} keyOf={(e) => e.id} rowTestID={(e) => `vl-out-${e.number ?? e.id}`} onRowPress={(e) => onOpen(e.id)} columns={[
          { key: 'text', label: 'Not In The Voucher', width: 220, render: (e) => e.text },
          { key: 'date', label: 'Date', width: 90, render: (e) => dayMonth(e.date) },
          { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (e) => rupees(e.amount) },
          { key: 'why', label: 'Why', width: 220, render: (e) => (e.status === 'sent_back' ? `Sent back: ${e.comment}` : '') },
          { key: 'status', label: 'Status', width: 130, render: (e) => <StatusChip label={STATUS_LABEL[e.status]} tone={statusTone(e.status)} /> },
        ]} />
      ) : null}
      {months.length > 1 ? <Bar><View style={styles.month}><SelectField label="Month" compact value={month} onChange={setMonth} options={[...months.map((m) => ({ value: m, label: monthName(m, true) })), { value: ALL, label: 'All Months' }]} testID="vl-month" /></View></Bar> : null}
      {before ? <Text style={styles.text} testID="vl-before">To receive from earlier months: {rupees(before)}</Text> : null}
      <DataTable columns={phone ? narrow : wide} rows={rows} keyOf={(l) => l.key} compactBelow={0} testID="vl-lines" rowTestID={(l) => `vl-line-${l.entry.number ?? l.entry.id}${l.key.endsWith('-back') ? '-back' : ''}`} onRowPress={(l) => onOpen(l.entry.id)} exportName={exportName} footLabel={phone ? 'Total' : ''}
        empty={month === ALL ? 'Nothing in this voucher yet.' : `Nothing in ${monthName(month)}.`} />
      {phone ? <Panel><View style={styles.between}><Text style={styles.b}>To Receive</Text><Text style={styles.big} testID="vl-to-receive">{rupees(left)}</Text></View></Panel> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  month: { width: 200 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  big: { fontSize: 24, fontWeight: '700', color: colors.text },
  credit: { color: colors.success, fontWeight: '600' },
});
