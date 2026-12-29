import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { TextField } from '../../../shared/ui/TextField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Panel, Row, Two, useWide } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { DateBox } from '../../team/components/DateBox';
import { monthToPay, useMakePay } from '../makePay';
import { monthLabel, payrollApi, type RunSummary, type Settings, type Totals, rupees } from '../payrollApi';

const amt = (k: keyof Totals, label: string): Column<RunSummary> => ({ key: k, label, width: 120, align: 'right', render: (r) => rupees(r.totals[k]), csv: (r) => r.totals[k], sort: (r) => r.totals[k] });
const status = (r: RunSummary) => <StatusChip label={r.status === 'finalized' ? 'Finished' : 'Not Finished'} tone={r.status === 'finalized' ? 'success' : 'warning'} />;
const TALLY: [keyof Settings, string, string][] = [['tallyCompany', 'Company Name In Tally', 'tally-company'], ['salaryLedger', 'Salary Expense', 'tally-salary'], ['advanceLedger', 'Staff Advance', 'tally-advance'], ['deductionLedger', 'Other Cuts', 'tally-deduction'], ['payableLedger', 'Salary Payable', 'tally-payable']];

type Props = NativeStackScreenProps<RootStackParamList, 'Payroll'>;

export function PayrollScreen({ navigation }: Props) {
  const phone = !useWide(700);
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [month, setMonth] = useState('');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [showTally, setShowTally] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [saved, setSaved] = useState('');
  const pay = useMakePay(navigation, runs ?? []);
  const chosen = month || monthToPay(runs ?? []);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [r, s] = await Promise.all([payrollApi.runs(), payrollApi.settings()]);
      setRuns(r);
      setSettings(s);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const saveSettings = async () => {
    if (!settings) return;
    setError('');
    try {
      setSettings(await payrollApi.setSettings(settings));
      setSaved('Names in Tally saved.');
      setShowTally(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    }
  };

  const open = (r: RunSummary) => navigation.navigate('PayrollRun', { id: r.id });
  const rates = <Button title="Pay Rates" variant="outline" onPress={() => navigation.navigate('PayrollPeople')} style={phone ? styles.grow : undefined} testID="payroll-people" />;
  const make = <Button title={`${runs?.some((r) => r.month === chosen) ? 'Open' : 'Make'} ${monthLabel(chosen, false)} Pay`} onPress={() => void pay.make(chosen)} loading={pay.busy} style={phone ? styles.grow : undefined} testID="payroll-create" />;
  return (
    <AppScreen title="Payroll" onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : <>{rates}{make}</>} footer={phone ? <>{rates}{make}</> : undefined} testID="payroll-screen">
      <HubTabs hub="hr" />
      {loadError ? <ErrorState message={loadError} onRetry={load} /> : null}
      {pay.error ? <ErrorBanner message={pay.error} testID="payroll-error" /> : null}
      {saved ? <Text style={styles.ok}>{saved}</Text> : null}
      {!runs && !loadError ? <ActivityIndicator /> : null}
      {runs ? (
        <>
            <DataTable
              columns={[
                { key: 'month', label: 'Month', width: 160, render: (r) => <Two title={monthLabel(r.month)} />, csv: (r) => r.month, sort: (r) => r.month },
                { key: 'people', label: 'People', width: 80, align: 'right', render: (r) => r.people, sort: (r) => r.people },
                amt('gross', 'Earned'), amt('advanceDeduction', 'Advance Cut'), amt('net', 'To Pay'),
                { key: 'status', label: 'Status', width: 120, render: status, csv: (r) => r.status, sort: (r) => r.status },
                { key: 'act', label: '', width: 100, align: 'right', noExport: true, render: (r) => <Button title="Open" variant="outline" onPress={() => open(r)} testID={`payroll-open-${r.month}`} /> },
              ]}
              phoneRow={(r) => ({ title: monthLabel(r.month), sub: `${r.people} people, ${rupees(r.totals.net)}`, right: status(r) })}
              rows={runs} keyOf={(r) => r.id} testID="payroll-runs" rowTestID={(r) => `payroll-run-${r.month}`} onRowPress={open} empty="Each month of pay will show here. Choose a month and press the orange button." exportName="Payroll"
            />
            <Row>
              <View style={styles.half}><Panel title="Another Month" note="Choose the month, then press the orange button.">
                <DateBox type="month" label="Month" value={chosen} onChange={setMonth} testID="payroll-month" />
              </Panel></View>
              <View style={styles.half}><Panel title="Names In Tally" note="The names used when a finished month goes to Tally.">
                <Button title="Change" variant="outline" onPress={() => { setSaved(''); setShowTally(true); }} testID="payroll-settings" />
              </Panel></View>
            </Row>
        </>
      ) : null}
      {showTally && settings ? (
        <Dialog title="Names In Tally" help="Write each name exactly as it is in Tally. The name of each person is set in Pay Rates." onClose={() => setShowTally(false)}
          footer={<><Button title="Cancel" variant="outline" onPress={() => setShowTally(false)} /><Button title="Save" onPress={() => void saveSettings()} testID="tally-save" /></>}>
          {error ? <ErrorBanner message={error} /> : null}
          {TALLY.map(([k, label, id]) => <TextField key={k} label={label} value={settings[k]} onChangeText={(v) => setSettings({ ...settings, [k]: v })} testID={id} />)}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({ grow: { flex: 1 }, half: { flexGrow: 1, flexBasis: 280 }, ok: { fontSize: 15, color: colors.success, fontWeight: '600' } });
