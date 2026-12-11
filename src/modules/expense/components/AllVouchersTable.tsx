import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { BRAND } from '../../../shared/brand';
import { saveBlob } from '../../../shared/download';
import { formatDate, formatMoney, todayLocal } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { approvalApi } from '../../approval/api/approvalApi';
import { errText, s } from '../../inventory/ui';
import { ENTRY_LABEL, expenseApi, STATUS_LABEL, statusTone, type Expense, type ExpenseReport, type ExpenseStatus, type ReportFilters } from '../expenseApi';

type Option = { value: string; label: string };
const STATUSES: ExpenseStatus[] = ['submitted', 'sent_back', 'rejected', 'approved', 'paid', 'void'];
const project = (e: Expense) => (e.projectCode ? `${e.projectCode} ${e.projectName ?? ''}`.trim() : 'Office');
const COLS: Column<Expense>[] = [
  { key: 'number', label: 'Voucher no.', width: 110, render: (e) => e.number ?? 'Direct', sort: (e) => e.number, search: (e) => e.number },
  { key: 'date', label: 'Date', width: 100, render: (e) => formatDate(e.date), sort: (e) => e.date },
  { key: 'type', label: 'Type', width: 120, render: (e) => ENTRY_LABEL[e.entryType], sort: (e) => e.entryType },
  { key: 'employee', label: 'Employee / payee', width: 150, render: (e) => e.employee?.name ?? e.payee, sort: (e) => e.employee?.name ?? e.payee, search: (e) => `${e.employee?.name ?? ''} ${e.payee}` },
  { key: 'project', label: 'Project', width: 150, render: project, sort: project, search: project },
  { key: 'category', label: 'Category', width: 120, render: (e) => e.category, sort: (e) => e.category, search: (e) => e.category },
  { key: 'note', label: 'Description', width: 180, render: (e) => e.note, search: (e) => `${e.note} ${e.billNo}` },
  { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (e) => formatMoney(e.amount), sort: (e) => e.amount, total: (rows) => formatMoney(rows.reduce((a, e) => a + (e.status === 'void' ? 0 : e.amount), 0)) },
  { key: 'status', label: 'Status', width: 160, sort: (e) => e.status, search: (e) => STATUS_LABEL[e.status], render: (e) => <StatusChip label={STATUS_LABEL[e.status]} tone={statusTone(e.status)} /> },
  { key: 'paid', label: 'Payment', width: 130, render: (e) => (e.payment ? `${e.payment.mode.toUpperCase()} ${formatDate(e.payment.paidDate)}` : e.paymentStatus === 'unpaid' ? 'Unpaid' : '—') },
  { key: 'receipts', label: 'Receipts', width: 80, align: 'right', render: (e) => String(e.attachments.length) },
];

// Every voucher of the company the viewer may see (same rules as the expense report), with project, employee,
// status and date filters and the Excel download.
export function AllVouchersTable({ projects }: { projects: Option[] }) {
  const [f, setF] = useState({ from: `${todayLocal().slice(0, 8)}01`, to: todayLocal(), status: '', projectId: '', employeeId: '' });
  const [applied, setApplied] = useState(f);
  const [people, setPeople] = useState<Option[]>([]);
  const [q, setQ] = useState('');
  const [data, setData] = useState<ExpenseReport | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => { void approvalApi.people().then((u) => setPeople(u.map((x) => ({ value: x.id, label: x.name })))).catch(() => setPeople([])); }, []);
  const filters = useCallback((): ReportFilters => ({ from: applied.from || undefined, to: applied.to || undefined, status: (applied.status || undefined) as ExpenseStatus | undefined, projectId: applied.projectId || undefined, employeeId: applied.employeeId || undefined }), [applied]);
  useEffect(() => {
    setBusy('load'); setProblem('');
    expenseApi.report(filters()).then(setData, (e: unknown) => setProblem(errText(e))).finally(() => setBusy(''));
  }, [filters]);
  const excel = async () => {
    setBusy('xlsx');
    try { if (!saveBlob(await expenseApi.reportExcel(filters()), `${BRAND.filePrefix}-vouchers-${applied.from || 'all'}-to-${applied.to || 'today'}.xlsx`)) setProblem('Open this on the web to download the Excel file.'); } catch (e) { setProblem(errText(e)); } finally { setBusy(''); }
  };
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <View style={s.list} testID="all-vouchers">
      <View style={s.form}>
        <View style={s.row}>
          <View style={s.cell}><TextField label="From (YYYY-MM-DD)" value={f.from} onChangeText={set('from')} testID="av-from" /></View>
          <View style={s.cell}><TextField label="To (YYYY-MM-DD)" value={f.to} onChangeText={set('to')} testID="av-to" /></View>
        </View>
        <ChoiceChips label="Status" value={f.status} onChange={set('status')} options={[{ value: '', label: 'All' }, ...STATUSES.map((x) => ({ value: x, label: STATUS_LABEL[x] }))]} testID="av-status" />
        <ChoiceChips label="Project" value={f.projectId} onChange={set('projectId')} options={[{ value: '', label: 'All' }, { value: 'office', label: 'Office' }, ...projects]} testID="av-project" />
        <ChoiceChips label="Employee" value={f.employeeId} onChange={set('employeeId')} options={[{ value: '', label: 'Everyone' }, ...people]} testID="av-employee" />
        <View style={s.row}>
          <Button title="Show" onPress={() => setApplied(f)} loading={busy === 'load'} testID="av-show" />
          <Button title="Excel" variant="outline" onPress={() => void excel()} loading={busy === 'xlsx'} testID="av-excel" />
        </View>
      </View>
      {problem ? <ErrorBanner message={problem} testID="av-problem" /> : null}
      {!data && busy === 'load' ? <ActivityIndicator /> : null}
      {data ? (
        <>
          <Text style={s.title} testID="av-total">{data.total.count} voucher(s) · {formatMoney(data.total.amount)} (void excluded)</Text>
          <DataTable exportName="All vouchers"
            testID="av-rows"
            columns={COLS}
            rows={data.rows}
            keyOf={(e) => e.id}
            serial
            search={q}
            toolbar={<TextField label="Search voucher, employee, project, note" value={q} onChangeText={setQ} testID="av-search" />}
            rowTestID={(e) => `av-${e.number ?? e.id}`}
          />
        </>
      ) : null}
    </View>
  );
}
