import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Icon } from '../../../shared/ui/Icon';
import { Lines, List, Panel, Split, Two, useWide } from '../../../shared/ui/page';
import { Fill } from '../../invoice/components/Fill';
import { dayMonth, rupees } from '../../invoice/money';
import { byPerson, inProjectCost, voucherLines, type Entry, type Line, type PersonTotal } from '../voucherLines';

const orNone = (n: number) => (n ? rupees(n) : 'None');
const add = (rows: PersonTotal[], k: 'lines' | 'debit' | 'credit' | 'left') => rows.reduce((n, r) => n + r[k], 0);
const LATEST: Column<Line>[] = [
  { key: 'text', label: 'Latest Lines', width: 200, render: (l) => <Fill><Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{l.text}</Text></Fill> },
  { key: 'by', label: 'By', width: 110, render: (l) => l.by },
  { key: 'date', label: 'Date', width: 80, render: (l) => dayMonth(l.date, true) },
  { key: 'debit', label: 'Debit', width: 90, align: 'right', render: (l) => (l.debit ? rupees(l.debit) : '') },
  { key: 'credit', label: 'Credit', width: 90, align: 'right', render: (l) => (l.credit ? rupees(l.credit) : ''), textStyle: () => ({ color: colors.success, fontWeight: '600' }) },
];

// What every person spent on this project, what the office gave back, and how much of it is in the project cost.
export function EveryoneVoucher({ entries, onPerson, onOpen }: { entries: Entry[]; onPerson: (p: { id: string; name: string }) => void; onOpen: (id: string) => void }) {
  const phone = !useWide(600);
  const people = byPerson(entries);
  const cost = entries.filter(inProjectCost).reduce((n, e) => n + e.amount, 0);
  const open = (p: PersonTotal) => (p.id ? <Button title="Open" variant="outline" onPress={() => onPerson(p)} testID={`vl-person-${p.name}`} /> : null);
  if (phone) return (
    <>
      <List empty="Nobody has added to this voucher yet." testID="vl-people" items={people.map((p) => ({ key: p.id || 'office', title: p.name, sub: `Debit ${rupees(p.debit)}${p.credit ? `, credit ${rupees(p.credit)}` : ''}`, right: <Text style={styles.b}>{orNone(p.left)}</Text>, onPress: p.id ? () => onPerson(p) : undefined, testID: `vl-person-${p.name}` }))} />
      <Panel><Lines items={[{ label: 'Total debit', value: rupees(add(people, 'debit')) }, { label: 'Total credit', value: rupees(add(people, 'credit')) }, { label: 'To give back', value: rupees(add(people, 'left')) }, { label: 'Goes to project cost', value: rupees(cost) }]} /></Panel>
      <Text style={styles.text}>Approved debit goes to the project cost once it is paid. Credit is not counted.</Text>
    </>
  );
  const cols: Column<PersonTotal>[] = [
    { key: 'person', label: 'Person', width: 170, render: (p) => <Two title={p.name} />, csv: (p) => p.name, sort: (p) => p.name },
    { key: 'lines', label: 'Lines', width: 60, align: 'right', render: (p) => String(p.lines), total: (rs) => String(add(rs, 'lines')) },
    { key: 'debit', label: 'Debit', width: 90, align: 'right', render: (p) => rupees(p.debit), csv: (p) => p.debit, sort: (p) => p.debit, total: (rs) => rupees(add(rs, 'debit')) },
    { key: 'credit', label: 'Credit', width: 90, align: 'right', render: (p) => orNone(p.credit), csv: (p) => p.credit, total: (rs) => rupees(add(rs, 'credit')) },
    { key: 'left', label: 'To Give Back', width: 100, align: 'right', render: (p) => orNone(p.left), csv: (p) => p.left, textStyle: (p) => (p.left ? { fontWeight: '600' } : undefined), sort: (p) => p.left, total: (rs) => rupees(add(rs, 'left')) },
    { key: 'open', label: '', width: 90, noExport: true, render: open },
  ];
  return (
    <Split width={300} side={(
      <Panel title="Who Can See This">
        {['Owner', 'Project Manager', 'Purchaser', 'Accountant'].map((w) => <View key={w} style={styles.who}><Text style={styles.text}>{w}</Text><Icon name="check" size={18} color={colors.primary} /></View>)}
        <Text style={styles.text}>Anyone else with the right to see reports sees it too. Other people see only their own voucher.</Text>
        <Text style={styles.h2}>Goes To Project Cost</Text>
        <Text style={styles.big} testID="vl-cost">{rupees(cost)}</Text>
        <Text style={styles.muted}>Approved debit, counted once it is paid. Credit is not counted.</Text>
      </Panel>
    )} main={(
      <>
        <DataTable columns={cols} rows={people} keyOf={(p) => p.id || 'office'} testID="vl-people" exportName="Project voucher" footLabel="All People" empty="Nobody has added to this voucher yet." />
        {people.length ? <DataTable columns={LATEST} rows={voucherLines(entries).slice(-5).reverse()} keyOf={(l) => l.key} testID="vl-latest" onRowPress={(l) => onOpen(l.entry.id)} /> : null}
      </>
    )} />
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  b: { fontSize: 15, fontWeight: '600', color: colors.text },
  h2: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text, marginTop: 6 },
  big: { fontSize: 24, fontWeight: '700', color: colors.text },
  who: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, backgroundColor: colors.primarySoft },
});
