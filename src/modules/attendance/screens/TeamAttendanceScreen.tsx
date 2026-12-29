import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { DataTable } from '../../../shared/ui/DataTable';
import { Bar, Panel, SearchBox, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { colors } from '../../../shared/designSystem';
import { DateBox } from '../../team/components/DateBox';
import { attendanceApi } from '../api/attendanceApi';
import { currentPosition } from '../capture';
import { DayDialog } from '../components/DayDialog';
import { clock, dayName, LEAVE_LABEL, placeName, type AttendanceRecord, type Leave, type Office, type TeamDay } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'TeamAttendance'>;
type Chip = { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' };
type DayRow = { key: string; person: { id: string; name: string }; place: string; record?: AttendanceRecord; hours: number; check: Chip };
const ist = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
const hour = (t?: string) => (t ?? '').replace(/^0/, '');
const shift = (date: string, days: number) => ist(new Date(new Date(`${date}T12:00:00+05:30`).getTime() + days * 86400000));

// What to look at in one line: away from the site, no check-out, less than a full day, else where they are.
function checkOf(r: AttendanceRecord, dayMinutes: number, fullDay?: number): Chip {
  if (r.flags.includes('checkout-outside')) return { label: r.checkOut?.distanceM != null ? `${r.checkOut.distanceM} m From Site` : 'Away From Site', tone: 'danger' };
  if (r.flags.includes('no-checkout')) return { label: 'No Check Out', tone: 'warning' };
  if (r.checkOut && fullDay && dayMinutes < fullDay) return { label: 'Left Early', tone: 'warning' };
  return { label: r.place === 'office' ? 'In Office' : 'At Site', tone: 'success' };
}

function rowsOf(day: TeamDay, leave: Leave[], fullDay?: number): DayRow[] {
  const minutes = new Map<string, number>();
  day.records.forEach((r) => minutes.set(r.user.id, (minutes.get(r.user.id) ?? 0) + r.workedMinutes));
  const away = new Map(leave.filter((l) => !l.cancelled && l.from <= day.date && l.to >= day.date).map((l) => [l.user.id, l]));
  return [
    ...day.records.map((r): DayRow => ({ key: r.id, person: { id: r.user.id, name: r.user.name ?? '' }, place: r.project ? placeName(r.project.name) : 'Office', record: r, hours: r.workedMinutes, check: checkOf(r, minutes.get(r.user.id) ?? 0, fullDay) })),
    ...day.absent.map((u): DayRow => { const l = away.get(u.id); return { key: u.id, person: u, place: l ? `${LEAVE_LABEL[l.type]} Leave` : '', hours: 0, check: { label: l ? 'Approved Leave' : 'Not In', tone: 'neutral' } }; }),
  ];
}

export function TeamAttendanceScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const phone = !useWide(700);
  const projectId = route.params?.projectId;
  const today = ist(new Date());
  const [date, setDate] = useState(route.params?.date ?? today);
  const [day, setDay] = useState<TeamDay | null>(null);
  const [leave, setLeave] = useState<Leave[]>([]);
  const [fullDay, setFullDay] = useState<number>();
  const [office, setOffice] = useState<Office | null>(null);
  const [open, setOpen] = useState<DayRow | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const canSettings = user?.permissions?.includes('settings.manage') || user?.role === 'owner';

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setDay(await attendanceApi.teamDay(date, projectId));
      attendanceApi.leave({ month: date.slice(0, 7) }).then(setLeave).catch(() => undefined);
      attendanceApi.today().then((t) => setFullDay(t.shiftHours * 60)).catch(() => undefined);
      if (canSettings) setOffice(await attendanceApi.office());
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [date, canSettings, projectId]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const setOfficeHere = async () => {
    setError('');
    try {
      const pos = await currentPosition();
      setOffice(await attendanceApi.setOffice({ name: office?.office?.name ?? 'Office', lat: pos.lat, lng: pos.lng, radiusM: office?.office?.radiusM ?? 150 }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not set the office location');
    }
  };

  const rows = day ? rowsOf(day, leave, fullDay) : [];
  const action = (r: DayRow) => {
    const id = r.record ? `att-correct-${r.person.name}` : `att-add-${r.person.name}`;
    const label = !r.record ? 'Add' : r.check.tone === 'danger' ? 'Check' : r.record.checkIn.photoUrl ? 'Photo' : 'Open';
    return <Button title={label} variant={label === 'Check' ? 'primary' : 'outline'} onPress={() => setOpen(r)} testID={id} />;
  };
  return (
    <AppScreen title={date === today ? 'Attendance Today' : `Attendance, ${dayName(date)}`} onBack={() => navigation.navigate('Dashboard')} testID="team-attendance-screen"
      right={(
        <>
          <Button title={dayName(date)} icon="calendar" variant="outline" onPress={() => setChoosing(true)} testID="att-date" />
          <Button title="Month Report" variant="outline" onPress={() => navigation.navigate('AttendanceReport')} testID="open-attendance-report" />
        </>
      )}>
      {projectId ? null : <HubTabs hub="hr" />}
      {loadError ? <ErrorState message={loadError} onRetry={load} /> : null}
      {!day && !loadError ? <ActivityIndicator /> : null}
      {rows.length > 8 ? <Bar><SearchBox label="Search A Name Or Place" value={q} onChange={setQ} testID="att-search" /></Bar> : null}
      {day ? (
        <DataTable<DayRow>
          columns={[
            { key: 'name', label: 'Name', width: 200, render: (r) => <Two title={r.person.name} />, csv: (r) => r.person.name, sort: (r) => r.person.name, search: (r) => `${r.person.name} ${r.place}` },
            { key: 'place', label: 'Place', width: 210, render: (r) => r.place, sort: (r) => r.place },
            { key: 'in', label: 'In', width: 80, align: 'right', render: (r) => hour(r.record?.checkIn.time), sort: (r) => r.record?.checkIn.time ?? '99' },
            { key: 'out', label: 'Out', width: 90, align: 'right', render: (r) => (r.record?.checkOut ? hour(r.record.checkOut.time) : r.record ? 'Working' : '') },
            { key: 'hours', label: 'Hours', width: 80, align: 'right', render: (r) => (r.record?.checkOut ? clock(r.hours) : ''), sort: (r) => r.hours },
            { key: 'check', label: 'Check', width: 170, render: (r) => <StatusChip {...r.check} />, csv: (r) => r.check.label, sort: (r) => r.check.label },
            { key: 'act', label: '', width: 110, align: 'right', noExport: true, render: action },
          ]}
          phoneRow={(r) => ({ title: r.person.name, sub: [r.place, r.record ? `${hour(r.record.checkIn.time)} to ${hour(r.record.checkOut?.time) || 'now'}` : ''].filter(Boolean).join(', '), right: <StatusChip {...r.check} /> })}
          rows={rows} keyOf={(r) => r.key} search={q} onRowPress={setOpen} testID="att-team-table" rowTestID={(r) => `att-${r.record ? 'team' : 'absent'}-${r.person.name}`} empty="People and their attendance will show here." exportName={`Attendance ${date}`}
        />
      ) : null}
      {canSettings && office && !projectId ? (
        <Panel title="Office Location" testID="att-office" note={office.office ? `${office.office.name}. People can check in within ${office.office.radiusM} metres of it.` : 'Not set. Office and store people cannot check in until it is set.'}
          right={phone ? undefined : <Button title="Set To Where I Am Now" icon="pin" variant="outline" onPress={() => void setOfficeHere()} testID="att-set-office" />}>
          {phone ? <Button title="Set To Where I Am Now" icon="pin" variant="outline" onPress={() => void setOfficeHere()} testID="att-set-office" /> : null}
          {error ? <ErrorBanner message={error} /> : null}
        </Panel>
      ) : null}
      {open && day ? (
        <DayDialog date={date} person={open.person} record={open.record} projects={day.projects} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void load(); }}
          onMonth={() => { setOpen(null); navigation.navigate('AttendanceCalendar', { userId: open.person.id, month: date.slice(0, 7) }); }} />
      ) : null}
      {choosing ? (
        <Dialog title="Choose A Day" width={420} onClose={() => setChoosing(false)} testID="att-choose-day" footer={<Button title="Done" onPress={() => setChoosing(false)} testID="att-day-done" />}>
          <DateBox label="Day" value={date} max={today} onChange={(d) => { if (d) setDate(d); }} testID="att-day-input" />
          <Bar style={styles.days}>
            <Button title="Day Before" variant="outline" onPress={() => setDate(shift(date, -1))} testID="att-prev" />
            <Button title="Today" variant="outline" onPress={() => setDate(today)} />
            <Button title="Day After" variant="outline" disabled={date >= today} onPress={() => setDate(shift(date, 1))} testID="att-next" />
          </Bar>
          <Text style={styles.muted}>Showing {dayName(date)}</Text>
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({ days: { justifyContent: 'flex-start' }, muted: { fontSize: 14, color: colors.textMuted } });
