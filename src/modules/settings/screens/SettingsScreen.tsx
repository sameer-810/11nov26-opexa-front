import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { parseNumber } from '../../../shared/format';
import { colors } from '../../../shared/designSystem';
import { s, useAction, useData } from '../../inventory/ui';
import { DAYS, settingsApi, type CompanySettings, type Holiday } from '../settingsApi';
import { PayrollPolicy } from './PayrollPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

// Company settings (settings.manage): optional modules, working day and attendance defaults, payroll policy.
// Each section saves on its own; the server records every change in the activity log.
export function SettingsScreen({ navigation }: Props) {
  const fetcher = useCallback(() => settingsApi.get(), []);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  if (error) return <AppScreen title="Settings" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  return (
    <AppScreen title="Settings" subtitle="Company-wide defaults; projects and people can still have their own" onBack={() => navigation.navigate('Dashboard')} testID="settings-screen">
      {problem ? <ErrorBanner message={problem} testID="settings-problem" /> : null}
      {!data ? <ActivityIndicator /> : (
        <View style={s.list}>
          <View style={s.card} testID="settings-modules">
            <Text style={s.title}>Modules</Text>
            <View style={s.row}>
              <Text style={s.muted}>Payroll and HR</Text>
              <StatusChip label={data.features.payroll ? 'On' : 'Off'} tone={data.features.payroll ? 'success' : 'neutral'} />
              <Button title={data.features.payroll ? 'Switch off' : 'Switch on'} variant="outline" loading={busy === 'payroll'} testID="toggle-payroll" onPress={() => void run('payroll', () => settingsApi.update({ features: { payroll: !data.features.payroll } }))} />
            </View>
            <Text style={s.muted}>Off hides payroll and payslips for everyone and the server refuses payroll requests. Attendance stays on.</Text>
          </View>
          <AttendanceSection data={data} busy={busy} run={run} setProblem={setProblem} />
          <PayrollPolicy data={data} busy={busy} run={run} setProblem={setProblem} />
          <View style={s.row}>
            <Button title="Unit conversion" variant="ghost" onPress={() => navigation.navigate('Units')} />
            <Button title="Expense categories" variant="ghost" onPress={() => navigation.navigate('ExpenseCategories')} />
            <Button title="Approval settings" variant="ghost" onPress={() => navigation.navigate('ApprovalSettings')} />
          </View>
        </View>
      )}
    </AppScreen>
  );
}

type SectionProps = { data: CompanySettings; busy: string; run: (key: string, fn: () => Promise<unknown>) => Promise<boolean>; setProblem: (m: string) => void };

function AttendanceSection({ data, busy, run, setProblem }: SectionProps) {
  const [shift, setShift] = useState(String(data.shiftHours));
  const [radius, setRadius] = useState(String(data.attendance.defaultRadiusM));
  const [breakMin, setBreakMin] = useState(String(data.attendance.breakMinutes));
  const [offs, setOffs] = useState<number[]>(data.attendance.weeklyOffs);
  const [holidays, setHolidays] = useState<Holiday[]>(data.attendance.holidays);
  const [hDate, setHDate] = useState('');
  const [hName, setHName] = useState('');
  useEffect(() => { setShift(String(data.shiftHours)); setRadius(String(data.attendance.defaultRadiusM)); setBreakMin(String(data.attendance.breakMinutes)); setOffs(data.attendance.weeklyOffs); setHolidays(data.attendance.holidays); }, [data]);

  const save = () => {
    const shiftHours = parseNumber(shift); const defaultRadiusM = parseNumber(radius); const breakMinutes = parseNumber(breakMin);
    if (shiftHours == null || shiftHours < 1 || shiftHours > 16) return setProblem('Working day: 1 to 16 hours');
    if (defaultRadiusM == null || defaultRadiusM < 50 || defaultRadiusM > 2000) return setProblem('Check-in radius: 50 to 2000 metres');
    if (breakMinutes == null || breakMinutes < 0 || breakMinutes > 240) return setProblem('Break: 0 to 240 minutes');
    return void run('attendance', () => settingsApi.update({ shiftHours, attendance: { defaultRadiusM, breakMinutes, weeklyOffs: offs, holidays } }));
  };
  const addHoliday = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hDate)) return setProblem('Holiday date as YYYY-MM-DD');
    if (hName.trim().length < 1) return setProblem('Give the holiday a name');
    setHolidays((h) => [...h.filter((x) => x.date !== hDate), { date: hDate, name: hName.trim() }].sort((a, b) => a.date.localeCompare(b.date)));
    setHDate(''); setHName('');
    return undefined;
  };
  return (
    <View style={s.card} testID="settings-attendance">
      <Text style={s.title}>Working day and attendance</Text>
      <View style={s.row}>
        <View style={s.cell}><TextField label="Working day (hours)" value={shift} onChangeText={setShift} keyboardType="decimal-pad" testID="set-shift" /></View>
        <View style={s.cell}><TextField label="Break not counted (minutes)" value={breakMin} onChangeText={setBreakMin} keyboardType="number-pad" testID="set-break" /></View>
        <View style={s.cell}><TextField label="Check-in radius (metres)" value={radius} onChangeText={setRadius} keyboardType="number-pad" testID="set-radius" /></View>
      </View>
      <Text style={s.muted}>Weekly off</Text>
      <View style={s.row} accessibilityRole="radiogroup">
        {DAYS.map((d, i) => {
          const on = offs.includes(i);
          return (
            <Pressable key={d} onPress={() => setOffs((o) => (on ? o.filter((x) => x !== i) : [...o, i].sort()))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} testID={`off-${d}`}
              style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? '#E6F4F8' : '#fff' }}>
              <Text style={{ color: on ? colors.primary : colors.text, fontWeight: '600' }}>{d}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.muted}>Holidays</Text>
      {holidays.map((h) => (
        <View key={h.date} style={s.row} testID={`holiday-${h.date}`}>
          <Text style={s.title}>{h.date}</Text><Text style={s.muted}>{h.name}</Text>
          <Button title="Remove" variant="ghost" onPress={() => setHolidays((x) => x.filter((y) => y.date !== h.date))} />
        </View>
      ))}
      <View style={s.row}>
        <View style={s.cell}><TextField label="Date (YYYY-MM-DD)" value={hDate} onChangeText={setHDate} testID="holiday-date" /></View>
        <View style={s.cell}><TextField label="Name" value={hName} onChangeText={setHName} maxLength={80} testID="holiday-name" /></View>
        <Button title="Add holiday" variant="outline" onPress={addHoliday} testID="holiday-add" />
      </View>
      <Button title="Save attendance settings" onPress={save} loading={busy === 'attendance'} testID="save-attendance" style={s.self} />
    </View>
  );
}
