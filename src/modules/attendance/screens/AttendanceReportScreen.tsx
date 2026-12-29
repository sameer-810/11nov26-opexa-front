import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { saveBlob } from '../../../shared/download';
import { brandName, todayLocal } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { TextField } from '../../../shared/ui/TextField';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { colors, spacing } from '../../../shared/designSystem';
import { Bar, FormGrid, Panel, Row, SearchBox, Stat, Two, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { DateBox } from '../../team/components/DateBox';
import { errText } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';
import { approvalApi } from '../../approval/api/approvalApi';
import { departmentApi } from '../../department/departmentApi';
import { attendanceApi } from '../api/attendanceApi';
import { clock, CODE_LABEL, dayName, type AttendanceReport, type MusterCode, type ReportFilters, type ReportRow } from '../types';
import { openPrint } from '../../invoice/invoiceApi';
import { BRAND } from '../../../shared/brand';

type Props = NativeStackScreenProps<RootStackParamList, 'AttendanceReport'>;
type Option = { value: string; label: string };
const ALL = '';
const CODE_COLOR: Record<MusterCode, string> = { P: '#166534', L: '#B45309', A: colors.danger, W: colors.textMuted, H: colors.primary, LV: '#2F5FB3', '': colors.textMuted };
const monthStart = () => `${todayLocal().slice(0, 8)}01`;
const lastMonth = () => { const d = new Date(`${monthStart()}T12:00:00`); d.setMonth(d.getMonth() - 1); const m = d.toISOString().slice(0, 7); const end = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return { from: `${m}-01`, to: `${m}-${String(end).padStart(2, '0')}` }; };

const n = (label: string, f: (r: ReportRow) => number, width = 72): Column<ReportRow> => ({ key: label, label, width, align: 'right', render: (r) => String(f(r)), sort: f, total: (rows) => String(rows.reduce((a, r) => a + f(r), 0)) });
const ROW_COLS: Column<ReportRow>[] = [
  { key: 'name', label: 'Name', width: 170, render: (r) => <Two title={r.user.name} sub={[r.user.designation, r.user.department].filter(Boolean).join(', ')} />, csv: (r) => r.user.name, sort: (r) => r.user.name, search: (r) => `${r.user.name} ${r.user.designation ?? ''} ${r.user.department ?? ''}` },
  n('Days Worked', (r) => r.daysPresent, 76), n('Leave', (r) => r.leaveDays ?? 0), n('Absent', (r) => r.daysAbsent), n('Late', (r) => r.lateDays),
  { key: 'hours', label: 'Hours', width: 76, align: 'right', render: (r) => clock(r.totalMinutes), sort: (r) => r.totalMinutes, total: (rows) => clock(rows.reduce((a, r) => a + r.totalMinutes, 0)) },
  n('Refused, Not At Site', (r) => r.outsideAttempts, 100), n('Out Away From Site', (r) => r.checkoutOutside, 100), n('No Check Out', (r) => r.missedCheckouts, 80), n('Corrected', (r) => r.corrections, 86),
];

// Attendance of everyone between two dates, with the day-by-day table, Excel and print.
export function AttendanceReportScreen({ navigation }: Props) {
  const [f, setF] = useState({ from: `${todayLocal().slice(0, 8)}01`, to: todayLocal(), projectId: ALL, departmentId: ALL, userId: ALL, designation: '', lateAfter: '09:30' });
  const phone = !useWide(700);
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState(f);
  const [options, setOptions] = useState<{ projects: Option[]; departments: Option[]; people: Option[] }>({ projects: [], departments: [], people: [] });
  const [data, setData] = useState<AttendanceReport | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    void Promise.all([projectApi.list(), departmentApi.list(), approvalApi.people()])
      .then(([p, d, u]) => setOptions({ projects: p.map((x) => ({ value: x.id, label: brandName(x.name) })), departments: d.map((x) => ({ value: x.id, label: x.name })), people: u.map((x) => ({ value: x.id, label: x.name })) }))
      .catch((e: unknown) => setProblem(errText(e)));
  }, []);
  const filters = useCallback((): ReportFilters => ({ from: applied.from, to: applied.to, projectId: applied.projectId || undefined, departmentId: applied.departmentId || undefined, userId: applied.userId || undefined, designation: applied.designation.trim() || undefined, lateAfter: applied.lateAfter || undefined }), [applied]);
  const load = useCallback(async () => {
    setProblem(''); setBusy('load');
    try { setData(await attendanceApi.report(filters())); } catch (e) { setProblem(errText(e)); } finally { setBusy(''); }
  }, [filters]);
  useEffect(() => { void load(); }, [load]);
  const download = async () => {
    setBusy('xlsx');
    try { if (!saveBlob(await attendanceApi.reportExcel(filters()), `${BRAND.filePrefix}-attendance-${applied.from}-to-${applied.to}.xlsx`)) setProblem('Open this on the web to download the Excel file.'); } catch (e) { setProblem(errText(e)); } finally { setBusy(''); }
  };
  const print = async () => {
    setBusy('print');
    try { await openPrint((await attendanceApi.reportPrintLink(filters())).url); } catch (e) { setProblem(errText(e)); } finally { setBusy(''); }
  };
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const all = (label: string, rest: Option[]) => [{ value: ALL, label }, ...rest];
  const grow = phone ? styles.grow : undefined;
  const buttons = (
    <>
      <Button title="Print" variant="outline" onPress={() => void print()} loading={busy === 'print'} style={grow} testID="ar-print" />
      <Button title="Excel" icon="download" variant="outline" onPress={() => void download()} loading={busy === 'xlsx'} style={grow} testID="ar-excel" />
    </>
  );

  return (
    <AppScreen title="Attendance Report" onBack={() => navigation.navigate('TeamAttendance')} right={phone ? undefined : buttons} footer={phone ? buttons : undefined} testID="attendance-report-screen">
      <Panel>
        <FormGrid columns={4}>
          <DateBox label="From" value={f.from} onChange={set('from')} testID="ar-from" />
          <DateBox label="To" value={f.to} onChange={set('to')} testID="ar-to" />
          <SelectField label="Place" value={f.projectId} onChange={set('projectId')} options={all('Everywhere', [{ value: 'office', label: 'Office' }, ...options.projects])} testID="ar-project" />
          <SelectField label="Person" value={f.userId} onChange={set('userId')} options={all('Everyone', options.people)} testID="ar-employee" />
          <SelectField label="Department" value={f.departmentId} onChange={set('departmentId')} options={all('All', options.departments)} testID="ar-department" />
          <TextField label="Job Title" value={f.designation} onChangeText={set('designation')} placeholder="Any" testID="ar-designation" />
          <DateBox type="time" label="Late After" value={f.lateAfter} onChange={set('lateAfter')} testID="ar-late" />
        </FormGrid>
        <Bar style={styles.left}>
          <Button title="Show" onPress={() => setApplied(f)} loading={busy === 'load'} testID="ar-show" />
          <Button title="This Month" variant="outline" onPress={() => { const x = { ...f, from: monthStart(), to: todayLocal() }; setF(x); setApplied(x); }} testID="ar-this-month" />
          <Button title="Last Month" variant="outline" onPress={() => { const x = { ...f, ...lastMonth() }; setF(x); setApplied(x); }} testID="ar-last-month" />
        </Bar>
      </Panel>
      {problem ? <ErrorBanner message={problem} testID="ar-problem" /> : null}
      {!data && busy === 'load' ? <ActivityIndicator /> : null}
      {data ? (
        <>
          <Row testID="ar-totals">
            <Stat label="People" value={String(data.totals.people)} sub={`${dayName(data.from)} to ${dayName(data.to)}`} />
            <Stat label="Days Worked" value={String(data.totals.daysPresent)} sub={`${data.totals.hours} hours`} />
            <Stat label="Came Late" value={String(data.totals.lateDays)} sub={`after ${data.lateAfter}`} />
            <Stat label="To Look At" value={String(data.totals.outsideAttempts)} sub={`not at the site, ${data.totals.corrections} corrected`} />
          </Row>
          {data.rows.length > 8 ? <Bar><SearchBox label="Search A Name Or Department" value={q} onChange={setQ} testID="ar-search" /></Bar> : null}
          <DataTable columns={ROW_COLS} rows={data.rows} keyOf={(r) => r.user.id} testID="ar-rows" empty="People and their days worked will show here." search={q} rowTestID={(r) => `ar-row-${r.user.id}`} footLabel="Total"
            phoneRow={(r) => ({ title: r.user.name, sub: `${r.daysPresent} days worked, ${r.leaveDays ?? 0} leave, ${r.daysAbsent} absent, ${r.lateDays} late`, right: <Text style={styles.hours}>{clock(r.totalMinutes)}</Text> })} />
          <Panel title="Day By Day" note={(['P', 'L', 'A', 'W', 'H', 'LV'] as MusterCode[]).map((c) => `${c} ${CODE_LABEL[c]}`).join(', ')}>
            <ScrollView horizontal testID="ar-muster">
              <View>
                <View style={styles.line}>
                  <Text style={styles.name}>Name</Text>
                  {data.dates.map((d) => <Text key={d} style={styles.cell}>{Number(d.slice(8))}</Text>)}
                </View>
                {data.muster.map((m) => (
                  <View key={m.userId} style={styles.line} testID={`ar-muster-${m.userId}`}>
                    <Text style={styles.name}>{m.name}</Text>
                    {m.cells.map((c) => <Text key={c.date} style={[styles.cell, { color: CODE_COLOR[c.code] }]}>{c.code || '·'}</Text>)}
                  </View>
                ))}
              </View>
            </ScrollView>
          </Panel>
        </>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  left: { justifyContent: 'flex-start' },
  line: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 8 },
  name: { minWidth: 150, fontSize: 15, fontWeight: '600', color: colors.text, paddingRight: spacing.sm },
  hours: { fontSize: 15, fontWeight: '600', color: colors.text },
  cell: { width: 30, textAlign: 'center', fontSize: 14, fontWeight: '600', color: colors.text },
});
