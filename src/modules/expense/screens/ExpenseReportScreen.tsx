import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { brandFile } from '../../../shared/brand';
import { colors } from '../../../shared/designSystem';
import { saveBlob } from '../../../shared/download';
import { formatDate, todayLocal } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, FormGrid, Lines, Panel, Row, SearchBox, Two } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { approvalApi } from '../../approval/api/approvalApi';
import { useAction, useData } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { Fill } from '../../invoice/components/Fill';
import { rupees } from '../../invoice/money';
import { projectApi } from '../../project/api/projectApi';
import { ENTRY_LABEL, expenseApi, MODE_LABEL, STATUS_LABEL, statusTone, typeName, type Expense, type ExpenseStatus, type ReportFilters } from '../expenseApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ExpenseReport'>;
type Option = { value: string; label: string };
const STATUSES: ExpenseStatus[] = ['submitted', 'sent_back', 'rejected', 'approved', 'paid', 'void'];
const by = (e: Expense) => e.employee?.name ?? e.payee;
const paid = (e: Expense) => (e.payment ? `${MODE_LABEL[e.payment.mode]}, ${formatDate(e.payment.paidDate)}` : '');
const lines = (n: number) => `${n} ${n === 1 ? 'line' : 'lines'}`;
const byType = (rows: { category: string; amount: number; count: number }[]) => {
  const m = new Map<string, { category: string; amount: number; count: number }>();
  for (const r of rows) { const category = typeName(r.category); const x = m.get(category); m.set(category, { category, amount: r.amount + (x?.amount ?? 0), count: r.count + (x?.count ?? 0) }); }
  return [...m.values()];
};
const half = { flexGrow: 1, flexBasis: 280 };
const small = { fontSize: 14, lineHeight: 19, color: colors.textMuted };
const COLS: Column<Expense>[] = [
  { key: 'expense', label: 'Expense', width: 200, render: (e) => <Fill><Two title={e.note || e.category} sub={[e.entryType === 'expense' ? typeName(e.category) : ENTRY_LABEL[e.entryType], e.billNo && `bill ${e.billNo}`].filter(Boolean).join(', ')} /></Fill>, search: (e) => `${e.number} ${e.note} ${e.category} ${e.billNo}`, sort: (e) => e.category },
  { key: 'date', label: 'Date', width: 100, render: (e) => formatDate(e.date), sort: (e) => e.date },
  { key: 'for', label: 'For', width: 130, render: (e) => e.projectName ?? 'Office', search: (e) => e.projectName ?? 'Office', sort: (e) => e.projectName ?? 'Office' },
  { key: 'by', label: 'By', width: 110, render: by, search: by, sort: by },
  { key: 'amount', label: 'Amount', width: 90, align: 'right', render: (e) => rupees(e.amount), sort: (e) => e.amount, total: (rs) => rupees(rs.reduce((n, e) => n + (e.status === 'void' ? 0 : e.amount), 0)) },
  { key: 'status', label: 'Status', width: 130, render: (e) => <Fill><StatusChip label={STATUS_LABEL[e.status]} tone={statusTone(e.status)} />{e.payment ? <Text style={small}>{paid(e)}</Text> : null}</Fill>, search: (e) => STATUS_LABEL[e.status], sort: (e) => e.status },
];

// Every expense and voucher by date, status, project, type and person, with totals.
export function ExpenseReportScreen({ navigation }: Props) {
  const [f, setF] = useState({ from: `${todayLocal().slice(0, 8)}01`, to: todayLocal(), status: '', projectId: '', category: '', employeeId: '' });
  const [options, setOptions] = useState<{ projects: Option[]; types: Option[]; people: Option[] }>({ projects: [], types: [], people: [] });
  const [q, setQ] = useState('');
  useEffect(() => {
    void Promise.all([projectApi.list(), expenseApi.categories(true), approvalApi.people()])
      .then(([p, c, u]) => setOptions({ projects: p.map((x) => ({ value: x.id, label: x.name })), types: c.map((x) => ({ value: x.name, label: x.name })), people: u.map((x) => ({ value: x.id, label: x.name })) }))
      .catch(() => undefined); // the report still opens; only these choices are missing
  }, []);
  const ready = [f.from, f.to].every((d) => !d || /^\d{4}-\d{2}-\d{2}$/.test(d)); // not while a date is half typed
  const key = ready ? JSON.stringify(f) : '';
  const [asked, setAsked] = useState(key);
  useEffect(() => { if (key) setAsked(key); }, [key]);
  const filters = useCallback(() => Object.fromEntries(Object.entries(JSON.parse(asked) as typeof f).filter(([, v]) => v)) as ReportFilters, [asked]);
  const { data, error } = useData(useCallback(() => expenseApi.report(filters()), [filters]));
  const { busy, problem, run } = useAction(() => undefined);
  const excel = () => run('xlsx', async () => { if (!saveBlob(await expenseApi.reportExcel(filters()), brandFile(`expenses-${f.from || 'all'}-to-${f.to || 'today'}.xlsx`))) throw new Error('Open this on the web to download the Excel file.'); });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const pick = (k: keyof typeof f, label: string, all: string, rest: Option[]) => <SelectField label={label} value={f[k]} onChange={set(k)} options={[{ value: '', label: all }, ...rest]} testID={`exp-report-${k}`} />;

  return (
    <AppScreen title="Expense Report" onBack={() => navigation.navigate('MyExpenses')} right={<Button title="Download Excel" icon="download" variant="outline" onPress={excel} loading={busy === 'xlsx'} testID="exp-report-excel" />} testID="expense-report-screen">
      {problem || error ? <ErrorBanner message={problem || error} testID="exp-report-problem" /> : null}
      <Panel>
        <FormGrid columns={3}>
          <DateField label="From" value={f.from} onChange={set('from')} testID="exp-report-from" />
          <DateField label="To" value={f.to} onChange={set('to')} testID="exp-report-to" />
          {pick('status', 'Status', 'All', STATUSES.map((x) => ({ value: x, label: STATUS_LABEL[x] })))}
          {pick('projectId', 'For', 'All', [{ value: 'office', label: 'Office' }, ...options.projects])}
          {pick('category', 'Type', 'All', options.types)}
          {pick('employeeId', 'Person', 'Everyone', options.people)}
        </FormGrid>
      </Panel>
      {data ? (
        <>
          <DataTable columns={COLS} rows={data.rows} keyOf={(e) => e.id} testID="exp-report-rows" rowTestID={(e) => `exp-row-${e.number ?? e.id}`} onRowPress={(e) => navigation.navigate('ExpenseForm', { id: e.id })} footLabel="Total" empty="Nothing in these dates."
            search={q} toolbar={data.rows.length > 8 ? <Bar><SearchBox value={q} onChange={setQ} placeholder="Expense, project or person" testID="exp-report-search" /></Bar> : undefined}
            phoneRow={(e) => ({ title: `${e.note || e.category}, ${rupees(e.amount)}`, sub: [formatDate(e.date), e.projectName ?? 'Office', by(e), paid(e)].filter(Boolean).join(', '), right: <StatusChip label={STATUS_LABEL[e.status]} tone={statusTone(e.status)} /> })} />
          <Row>
            <Panel title="By Type" testID="exp-report-by-category" style={half}><Lines items={byType(data.byCategory).map((c) => ({ label: c.category, value: rupees(c.amount), sub: lines(c.count) }))} /></Panel>
            <Panel title="By Project" testID="exp-report-by-project" style={half}><Lines items={data.byProject.map((p) => ({ label: options.projects.find((x) => x.value === p.projectId)?.label ?? p.project, value: rupees(p.amount), sub: lines(p.count) }))} /></Panel>
          </Row>
        </>
      ) : error ? null : <ActivityIndicator />}
    </AppScreen>
  );
}
