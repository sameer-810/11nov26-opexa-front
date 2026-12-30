import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { brandFile } from '../../../shared/brand';
import { colors } from '../../../shared/designSystem';
import { saveBlob } from '../../../shared/download';
import { formatDate } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { downloadCsv } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Bar, Panel, Progress, Row, SearchBox, Two, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { useAction, useData } from '../../inventory/ui';
import { Fill } from '../../invoice/components/Fill';
import { rupees } from '../../invoice/money';
import { canPayExpenses, canSeeExpenseReport, expenseApi, STATUS_LABEL, statusTone, typeName, type Expense } from '../expenseApi';
import { lastMonths, monthEnd, monthName, monthOf, thisMonth } from '../months';

type Props = NativeStackScreenProps<RootStackParamList, 'MyExpenses'>;
const mineToDo = (e: Expense) => e.status === 'draft' || e.status === 'sent_back';
const forWhom = (e: Expense) => e.projectName ?? 'Office';
const by = (e: Expense) => e.employee?.name ?? e.payee;
const source = (e: Expense) => (e.billNo ? `Bill ${e.billNo}` : 'From voucher');
const sum = (rows: Expense[]) => rows.reduce((n, e) => n + (e.status === 'void' || e.status === 'rejected' ? 0 : e.amount), 0);
const Status = ({ e }: { e: Expense }) => <StatusChip label={STATUS_LABEL[e.status]} tone={statusTone(e.status)} />;

// Money spent on the work in one month: everybody's for people who may see reports, else the person's own.
export function MyExpensesScreen({ navigation }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const everybody = canSeeExpenseReport(user);
  const [month, setMonth] = useState(thisMonth());
  const [q, setQ] = useState('');
  const { data, error, reload } = useData(useCallback(async () => {
    const [mine, all] = await Promise.all([expenseApi.mine(), everybody ? expenseApi.report({ from: `${month}-01`, to: monthEnd(month) }) : null]);
    return { todo: mine.filter(mineToDo), rows: (all?.rows ?? mine.filter((e) => monthOf(e.date) === month)).filter((e) => !mine.some((m) => m.id === e.id && mineToDo(m))) };
  }, [month, everybody]));
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const { busy, problem, run } = useAction(() => undefined);
  const types = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of data?.rows ?? []) if (sum([e])) m.set(typeName(e.category), (m.get(typeName(e.category)) ?? 0) + e.amount);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [data]);
  const back = () => navigation.navigate('Dashboard');
  if (error) return <AppScreen title="Expenses" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;

  const rows = data?.rows ?? [];
  const cols: Column<Expense>[] = [
    { key: 'expense', label: 'Expense', width: 190, render: (e) => <Fill><Two title={e.note || e.category} sub={source(e)} /></Fill>, search: (e) => `${e.note} ${e.category} ${e.billNo} ${e.number}`, sort: (e) => e.date },
    { key: 'for', label: 'For', width: 140, render: forWhom, search: forWhom, sort: forWhom },
    { key: 'by', label: 'By', width: 120, render: by, search: by, sort: by },
    { key: 'amount', label: 'Amount', width: 90, align: 'right', render: (e) => rupees(e.amount), sort: (e) => e.amount, total: (rs) => rupees(sum(rs)) },
    { key: 'status', label: 'Status', width: 120, render: (e) => <Status e={e} />, sort: (e) => e.status },
  ];
  const excel = () => run('excel', async () => {
    const name = `expenses-${month}`;
    const saved = everybody ? saveBlob(await expenseApi.reportExcel({ from: `${month}-01`, to: monthEnd(month) }), brandFile(`${name}.xlsx`))
      : downloadCsv(`${name}.csv`, { title: 'Expenses', head: ['Date', 'Expense', 'Type', 'For', 'Amount', 'Status'], rows: rows.map((e) => [formatDate(e.date), e.note, e.category, forWhom(e), e.amount, STATUS_LABEL[e.status]]) });
    if (!saved) throw new Error('Open this on the web to download the Excel file.');
  });
  const open = (e: Expense) => navigation.navigate('ExpenseForm', { id: e.id });
  const add = <Button title="Add Expense" icon="plus" onPress={() => navigation.navigate('NewExpense')} testID="exp-new" style={phone ? styles.flex : undefined} />;
  const download = <Button title="Download Excel" icon="download" variant="outline" onPress={excel} loading={busy === 'excel'} testID="exp-excel" />;

  return (
    <AppScreen title="Expenses" onBack={back} right={phone ? undefined : <>{download}{add}</>} footer={phone ? add : undefined} testID="my-expenses-screen">
      {problem ? <ErrorBanner message={problem} /> : null}
      {data?.todo.length ? (
        <DataTable testID="exp-todo" rows={data.todo} keyOf={(e) => e.id} rowTestID={(e) => `exp-${e.number ?? e.id}`} onRowPress={open} columns={[
          { key: 'expense', label: 'Your Turn', width: 220, render: (e) => e.note || e.category },
          { key: 'for', label: 'For', width: 160, render: forWhom },
          { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (e) => rupees(e.amount) },
          { key: 'status', label: 'Status', width: 260, render: (e) => (e.status === 'sent_back' ? `Sent back: ${e.reviewComment}` : 'Not sent yet') },
          { key: 'act', label: '', width: 100, align: 'right', noExport: true, render: (e) => <Text style={styles.link}>{e.status === 'sent_back' ? 'Correct' : 'Finish'}</Text> },
        ]} />
      ) : null}
          <Bar>
            <View style={styles.month}><SelectField label="Month" compact value={month} onChange={setMonth} options={lastMonths()} testID="exp-month" /></View>
            {rows.length > 8 ? <SearchBox value={q} onChange={setQ} placeholder="Expense, project or person" testID="exp-search" /> : null}
          </Bar>
          {data ? <DataTable columns={cols} rows={rows} keyOf={(e) => e.id} testID="exp-table" rowTestID={(e) => `exp-${e.number ?? e.id}`} onRowPress={open} search={q} empty={`No expense in ${monthName(month)}.`} footLabel={month === thisMonth() ? `${monthName(month)} So Far` : `${monthName(month)} Total`}
            phoneRow={(e) => ({ title: `${e.note || e.category}, ${rupees(e.amount)}`, sub: `${forWhom(e)}, ${by(e)}`, right: <Status e={e} /> })} /> : <ActivityIndicator />}
          {types.length ? (
            <Panel title="By Type" testID="exp-by-type" footer={can(user, PERMS.SETTINGS_MANAGE) ? <Button title="Change Types" variant="outline" onPress={() => navigation.navigate('ExpenseCategories')} testID="open-expense-categories" style={styles.self} /> : undefined}>
              {types.map(([name, amount]) => <View key={name} style={styles.type}><View style={styles.between}><Text style={styles.text}>{name}</Text><Text style={styles.b}>{rupees(amount)}</Text></View><Progress value={(amount / types[0][1]) * 100} /></View>)}
            </Panel>
          ) : null}
          {canPayExpenses(user) || everybody || phone ? (
            <Panel title="More">
              <Row style={styles.row}>
                {canPayExpenses(user) ? <Button title="Pay Approved Expenses" icon="rupee" variant="outline" onPress={() => navigation.navigate('ExpensesToPay')} testID="open-expenses-to-pay" /> : null}
                {everybody ? <Button title="Expense Report" icon="chart" variant="outline" onPress={() => navigation.navigate('ExpenseReport')} testID="open-expense-report" /> : null}
                {phone ? download : null}
              </Row>
            </Panel>
          ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  self: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  type: { gap: 6 },
  month: { width: 200 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  link: { fontSize: 15, fontWeight: '600', color: colors.primary },
});
