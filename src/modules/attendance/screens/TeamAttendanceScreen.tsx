import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { env } from '../../../config/env';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { formatDate } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { attendanceApi } from '../api/attendanceApi';
import { currentPosition } from '../capture';
import { FLAG_LABEL, hm, type AttendanceRecord, type Office, type TeamDay, type TeamMonth } from '../types';

type Absent = TeamDay['absent'][number];
type MonthRow = TeamMonth['people'][number];
const flags = (r: AttendanceRecord) => `${r.flags.map((f) => FLAG_LABEL[f] ?? f).join(' · ')}${r.correctionReason ? ` - ${r.correctionReason}` : ''}`;
const DAY_COLS: Column<AttendanceRecord>[] = [
  { key: 'photo', label: 'Selfie', width: 70, noExport: true, render: (r) => (r.checkIn.photoUrl ? <Image source={{ uri: env.apiUrl + r.checkIn.photoUrl }} style={{ width: 40, height: 40, borderRadius: 20 }} accessibilityLabel={`Selfie of ${r.user.name}`} /> : '') },
  { key: 'name', label: 'Name', width: 170, render: (r) => r.user.name ?? '', sort: (r) => r.user.name },
  { key: 'in', label: 'In', width: 80, render: (r) => r.checkIn.time, sort: (r) => r.checkIn.time },
  { key: 'out', label: 'Out', width: 80, render: (r) => r.checkOut?.time ?? 'still in' },
  { key: 'worked', label: 'Worked', width: 90, align: 'right', render: (r) => hm(r.workedMinutes), csv: (r) => r.workedMinutes, sort: (r) => r.workedMinutes, total: (rs) => hm(rs.reduce((t, r) => t + r.workedMinutes, 0)) },
  { key: 'where', label: 'Project', width: 200, render: (r) => (r.project ? `${r.project.code} ${r.project.name}` : 'Office'), sort: (r) => r.project?.code ?? '' },
  { key: 'dist', label: 'From centre', width: 110, align: 'right', render: (r) => (r.checkIn.distanceM != null ? `${r.checkIn.distanceM} m` : '—'), csv: (r) => r.checkIn.distanceM, sort: (r) => r.checkIn.distanceM },
  { key: 'flags', label: 'Flags', width: 220, render: flags, textStyle: () => ({ color: '#B45309', fontWeight: '600' }) },
];
const MONTH_COLS: Column<MonthRow>[] = [
  { key: 'name', label: 'Name', width: 180, render: (p) => p.user.name, sort: (p) => p.user.name },
  { key: 'role', label: 'Role', width: 140, render: (p) => p.user.role, sort: (p) => p.user.role },
  { key: 'days', label: 'Days present', width: 120, align: 'right', render: (p) => p.daysPresent, sort: (p) => p.daysPresent, total: (rs) => rs.reduce((t, p) => t + p.daysPresent, 0) },
  { key: 'hours', label: 'Hours', width: 100, align: 'right', render: (p) => hm(p.totalMinutes), csv: (p) => p.totalMinutes, sort: (p) => p.totalMinutes, total: (rs) => hm(rs.reduce((t, p) => t + p.totalMinutes, 0)) },
  { key: 'flagged', label: 'To check', width: 100, align: 'right', render: (p) => p.flagged || '—', csv: (p) => p.flagged, sort: (p) => p.flagged },
];

type Props = NativeStackScreenProps<RootStackParamList, 'TeamAttendance'>;
const ist = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
const shift = (date: string, days: number) => ist(new Date(new Date(`${date}T12:00:00+05:30`).getTime() + days * 86400000));

type Edit = { kind: 'correct'; id: string } | { kind: 'manual'; userId: string; name: string } | null;

export function TeamAttendanceScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const [mode, setMode] = useState('day');
  const [date, setDate] = useState(route.params?.date ?? ist(new Date()));
  const [day, setDay] = useState<TeamDay | null>(null);
  const [month, setMonth] = useState<TeamMonth | null>(null);
  const [office, setOffice] = useState<Office | null>(null);
  const [edit, setEdit] = useState<Edit>(null);
  const [form, setForm] = useState({ in: '09:00', out: '18:00', reason: '', place: 'office' });
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const canSettings = user?.permissions?.includes('settings.manage') || user?.role === 'owner';

  const load = useCallback(async () => {
    setLoadError('');
    try {
      if (mode === 'day') setDay(await attendanceApi.teamDay(date, route.params?.projectId));
      else setMonth(await attendanceApi.teamMonth(date.slice(0, 7)));
      if (canSettings) setOffice(await attendanceApi.office());
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [mode, date, canSettings]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const save = async () => {
    if (!edit) return;
    setError('');
    if (form.reason.trim().length < 3) return setError('Give a reason');
    setBusy(true);
    try {
      if (edit.kind === 'correct') await attendanceApi.correct(edit.id, { checkIn: form.in, checkOut: form.out, reason: form.reason.trim() });
      else await attendanceApi.manual({ userId: edit.userId, place: form.place === 'office' ? 'office' : 'project', projectId: form.place === 'office' ? undefined : form.place, date, checkIn: form.in, checkOut: form.out, reason: form.reason.trim() });
      setEdit(null);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? [e.message, ...e.details.map((d) => d.message)].join(' - ') : 'Something went wrong');
    }
    setBusy(false);
  };

  const setOfficeHere = async () => {
    setError('');
    try {
      const pos = await currentPosition();
      setOffice(await attendanceApi.setOffice({ name: office?.office?.name ?? 'Office', lat: pos.lat, lng: pos.lng, radiusM: office?.office?.radiusM ?? 150 }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not set the office location');
    }
  };

  const editor = (
    <View style={styles.box} testID="att-edit">
      <Text style={styles.title}>{edit?.kind === 'manual' ? `Add ${edit.name} for ${formatDate(date)}` : 'Correct times'}</Text>
      {edit?.kind === 'manual' && day ? (
        <ChoiceChips label="Where" value={form.place} onChange={(v) => setForm((f) => ({ ...f, place: v }))} testID="att-edit-place"
          options={[{ value: 'office', label: 'Office' }, ...day.projects.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }))]} />
      ) : null}
      <View style={styles.two}>
        <View style={styles.half}><TextField label="In (HH:MM)" value={form.in} onChangeText={(v) => setForm((f) => ({ ...f, in: v }))} testID="att-edit-in" /></View>
        <View style={styles.half}><TextField label="Out (HH:MM)" value={form.out} onChangeText={(v) => setForm((f) => ({ ...f, out: v }))} testID="att-edit-out" /></View>
      </View>
      <TextField label="Reason" value={form.reason} onChangeText={(v) => setForm((f) => ({ ...f, reason: v }))} placeholder="e.g. phone battery died" testID="att-edit-reason" />
      {error ? <ErrorBanner message={error} testID="att-edit-error" /> : null}
      <View style={styles.two}>
        <Button title="Save" onPress={save} loading={busy} testID="att-edit-save" />
        <Button title="Cancel" variant="ghost" onPress={() => setEdit(null)} />
      </View>
    </View>
  );

  return (
    <AppScreen title="Team attendance" subtitle="Who checked in where, with GPS and selfie" onBack={() => navigation.navigate('Dashboard')} right={<View style={styles.two}><Button title="Calendar" variant="outline" onPress={() => navigation.navigate('AttendanceCalendar')} testID="open-attendance-calendar" /><Button title="Report" variant="outline" onPress={() => navigation.navigate('AttendanceReport')} testID="open-attendance-report" /></View>} testID="team-attendance-screen">
      {route.params?.projectId ? null : <HubTabs hub="hr" />}
      <ChoiceChips label="View" value={mode} onChange={setMode} testID="att-mode" options={[{ value: 'day', label: 'Day' }, { value: 'month', label: 'Month total' }]} />
      <View style={styles.nav}>
        <Button title="‹" variant="outline" onPress={() => setDate(mode === 'day' ? shift(date, -1) : `${shift(`${date.slice(0, 7)}-01`, -1).slice(0, 7)}-01`)} testID="att-prev" />
        <Text style={styles.title} testID="att-date">{mode === 'day' ? formatDate(date) : date.slice(0, 7)}</Text>
        <Button title="›" variant="outline" onPress={() => setDate(mode === 'day' ? shift(date, 1) : `${shift(`${date.slice(0, 7)}-28`, 5).slice(0, 7)}-01`)} testID="att-next" />
      </View>
      {loadError ? <ErrorState message={loadError} onRetry={load} /> : null}

      {mode === 'day' && !day && !loadError ? <ActivityIndicator /> : null}
      {mode === 'day' && day ? (
        <>
          <Text style={styles.muted}>{day.records.length} present · {day.absent.length} not checked in</Text>
          {edit ? editor : null}
          <DataTable
            columns={[...DAY_COLS, { key: 'act', label: '', width: 140, noExport: true, render: (r) => <Button title="Correct times" variant="ghost" onPress={() => { setEdit({ kind: 'correct', id: r.id }); setForm({ in: r.checkIn.time, out: r.checkOut?.time ?? '18:00', reason: '', place: 'office' }); setError(''); }} testID={`att-correct-${r.user.name}`} /> }]}
            rows={day.records} keyOf={(r) => r.id} serial testID="att-team-table" rowTestID={(r) => `att-team-${r.user.name}`} empty="Nobody checked in." exportName={`Team attendance ${date}`} footLabel="Total"
          />
          {day.absent.length ? <Text style={styles.h2}>Not checked in</Text> : null}
          {day.absent.length ? (
            <DataTable<Absent>
              columns={[
                { key: 'name', label: 'Name', width: 200, render: (u) => u.name, sort: (u) => u.name },
                { key: 'role', label: 'Role', width: 160, render: (u) => u.role, sort: (u) => u.role },
                { key: 'act', label: '', width: 160, noExport: true, render: (u) => <Button title="Add missed day" variant="ghost" onPress={() => { setEdit({ kind: 'manual', userId: u.id, name: u.name }); setForm({ in: '09:00', out: '18:00', reason: '', place: 'office' }); setError(''); }} testID={`att-add-${u.name}`} /> },
              ]}
              rows={day.absent} keyOf={(u) => u.id} serial testID="att-absent-table" rowTestID={(u) => `att-absent-${u.name}`} exportName={`Not checked in ${date}`}
            />
          ) : null}
        </>
      ) : null}

      {mode === 'month' && month ? <DataTable columns={MONTH_COLS} rows={month.people} keyOf={(p) => p.user.id} serial testID="att-month-table" rowTestID={(p) => `att-month-${p.user.name}`} empty="No attendance this month." exportName={`Attendance ${month.month}`} footLabel="Total" /> : null}

      {canSettings && office ? (
        <View style={styles.box} testID="att-office">
          <Text style={styles.title}>Office location</Text>
          <Text style={styles.muted}>{office.office ? `${office.office.name}: ${office.office.lat.toFixed(5)}, ${office.office.lng.toFixed(5)} (within ${office.office.radiusM} m)` : 'Not set. Office and store staff cannot check in until it is set.'}</Text>
          <Button title="Use my current location as the office" variant="outline" onPress={setOfficeHere} testID="att-set-office" style={styles.self} />
          {error && !edit ? <ErrorBanner message={error} /> : null}
        </View>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surfaceAlt },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  h2: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: spacing.md },
  two: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  half: { flex: 1, minWidth: 120 },
  self: { alignSelf: 'flex-start' },
});
