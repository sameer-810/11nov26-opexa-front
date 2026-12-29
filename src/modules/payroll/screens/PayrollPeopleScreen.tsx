import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, Lines, Panel, SearchBox, Split, Two, useWide } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { errText } from '../../inventory/ui';
import { openPrint } from '../../invoice/invoiceApi';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { PayDialog } from '../components/PayDialog';
import { monthToPay, useMakePay } from '../makePay';
import { monthLabel, payrollApi, payslipLines, type Employee, type Run, type RunSummary, rupees } from '../payrollApi';

type Props = NativeStackScreenProps<RootStackParamList, 'PayrollPeople'>;
const PER = { monthly: '', daily: ' a day', hourly: ' an hour' };
const COLS: Column<Employee>[] = [
  { key: 'name', label: 'Name', width: 190, render: (e) => <Two title={e.user.name} />, csv: (e) => e.user.name, sort: (e) => e.user.name, search: (e) => `${e.user.name} ${e.profile?.employeeCode ?? ''}` },
  { key: 'rate', label: 'Month Pay', width: 130, align: 'right', render: (e) => (e.profile ? `${rupees(e.profile.rate)}${PER[e.profile.payType]}` : 'Not Set'), sort: (e) => e.profile?.rate ?? 0 },
  { key: 'ot', label: 'Extra Hour', width: 110, align: 'right', render: (e) => (e.profile?.otRatePerHour ? rupees(e.profile.otRatePerHour) : 'None'), csv: (e) => e.profile?.otRatePerHour ?? 0, sort: (e) => e.profile?.otRatePerHour ?? 0 },
  { key: 'advance', label: 'Advance Left', width: 120, align: 'right', render: (e) => (e.advanceOutstanding ? rupees(e.advanceOutstanding) : 'None'), csv: (e) => e.advanceOutstanding, sort: (e) => e.advanceOutstanding },
];

export function PayrollPeopleScreen({ navigation, route }: Props) {
  const phone = !useWide(700);
  const [rows, setRows] = useState<Employee[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [last, setLast] = useState<Run | null>(null); // the newest month: its lines are the payslips
  const page = useRowPage(navigation, route); // one person's pay and payslip
  const [edit, setEdit] = useState<Employee | null>(null);
  const [q, setQ] = useState('');
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [printError, setPrintError] = useState('');
  const pay = useMakePay(navigation, runs);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await payrollApi.employees());
      projectApi.list().then(setProjects).catch(() => undefined);
      payrollApi.runs().then(async (r) => { setRuns(r); if (r[0]) setLast(await payrollApi.run(r[0].id)); }).catch(() => undefined);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const person = rows?.find((e) => e.user.id === page.open);
  const line = last?.lines.find((l) => l.userId === person?.user.id);
  const done = last?.status === 'finalized';
  const print = async () => {
    setPrintError('');
    try { await openPrint((await payrollApi.payslipLink(last!.month, line!.userId)).url); } catch (e) { setPrintError(errText(e)); }
  };
  const month = monthToPay(runs);
  const make = <Button title={`${runs.some((r) => r.month === month) ? 'Open' : 'Make'} ${monthLabel(month, false)} Pay`} onPress={() => void pay.make(month)} loading={pay.busy} style={phone ? styles.grow : undefined} testID="pp-make" />;
  const change = (e: Employee) => <Button title={e.profile ? 'Change' : 'Set Pay'} variant="outline" onPress={() => { setMessage(''); setEdit(e); }} testID={`pp-open-${e.user.name}`} />;
  const dialog = edit ? <PayDialog person={edit} projects={projects} onClose={() => setEdit(null)} onSaved={(m) => { setEdit(null); setMessage(m); void load(); }} /> : null;
  if (person) {
    return (
      <AppScreen title={person.user.name} onBack={page.hide} testID="payroll-person-page">
        {message ? <Text style={styles.ok} testID="pp-message">{message}</Text> : null}
        <Split
          main={(
            <Panel title="Pay" right={change(person)}>
              <Lines items={[
                { label: 'Month pay', value: person.profile ? `${rupees(person.profile.rate)}${PER[person.profile.payType]}` : 'Not Set' },
                { label: 'Extra hour', value: person.profile?.otRatePerHour ? rupees(person.profile.otRatePerHour) : 'None' },
                { label: 'Advance left', value: person.advanceOutstanding ? rupees(person.advanceOutstanding) : 'None' },
              ]} />
            </Panel>
          )}
          side={line && last ? (
            <Panel title={`Payslip, ${line.name}`} testID="pp-payslip" footer={done ? <Button title="Print" variant="outline" onPress={() => void print()} testID="pp-print" /> : <Text style={styles.muted}>It can be printed after the month is finished.</Text>}>
              <Lines items={[{ label: 'Month', value: monthLabel(last.month) }, ...payslipLines(line), { label: done ? 'Paid' : 'To pay', value: rupees(line.net) }]} />
              {printError ? <ErrorBanner message={printError} /> : null}
            </Panel>
          ) : last ? <Text style={styles.muted}>{person.user.name} has no pay in {monthLabel(last.month)}.</Text> : null}
        />
        {dialog}
      </AppScreen>
    );
  }
  return (
    <AppScreen title="Pay Rates" onBack={() => navigation.navigate('Payroll')} right={phone ? undefined : make} footer={phone ? make : undefined} testID="payroll-people-screen">
      {loadError ? <ErrorState message={loadError} onRetry={load} /> : null}
      {pay.error ? <ErrorBanner message={pay.error} /> : null}
      {message ? <Text style={styles.ok} testID="pp-message">{message}</Text> : null}
      {!rows && !loadError ? <ActivityIndicator /> : null}
      {(rows?.length ?? 0) > 8 ? <Bar><SearchBox label="Search A Name" value={q} onChange={setQ} testID="pp-search" /></Bar> : null}
      {rows ? (
        <DataTable
          columns={[...COLS, { key: 'act', label: '', width: 120, align: 'right', noExport: true, render: change }]}
          phoneRow={(e) => ({ title: e.user.name, sub: e.profile ? [`${rupees(e.profile.rate)}${PER[e.profile.payType] || ' a month'}`, e.advanceOutstanding ? `advance left ${rupees(e.advanceOutstanding)}` : ''].filter(Boolean).join(', ') : 'Pay is not set', right: change(e) })}
          rows={rows} keyOf={(e) => e.user.id} testID="pp-table" rowTestID={(e) => `pp-${e.user.name}`} search={q} onRowPress={(e) => page.show(e.user.id)}
          empty="People will show here once they join the team, so you can set their pay." exportName="Pay Rates"
        />
      ) : null}
      {dialog}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  ok: { fontSize: 15, color: colors.success, fontWeight: '600' },
});
