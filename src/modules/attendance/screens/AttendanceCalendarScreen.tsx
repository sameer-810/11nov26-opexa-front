import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, todayLocal } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { errText, s } from '../../inventory/ui';
import { approvalApi } from '../../approval/api/approvalApi';
import { attendanceApi } from '../api/attendanceApi';
import { CODE_LABEL, hm, LEAVE_LABEL, type Calendar, type Correction, type Leave, type LeaveType, type MusterCode } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AttendanceCalendar'>;
const CODE_COLOR: Record<MusterCode, string> = { P: '#166534', L: '#B45309', A: colors.danger, W: colors.textMuted, H: colors.primary, LV: '#007FA3', '': colors.textMuted };
const shiftMonth = (month: string, by: number) => { const d = new Date(`${month}-15T12:00:00`); d.setMonth(d.getMonth() + by); return d.toISOString().slice(0, 7); };

// P6: one person's month as a grid (P/L/A/W/H/LV), with leave entry and the correction requests of that month.
export function AttendanceCalendarScreen({ navigation, route }: Props) {
  const { user: me } = useAuth();
  const manager = can(me, PERMS.ATTENDANCE_VIEW);
  const [month, setMonth] = useState(route.params?.month ?? todayLocal().slice(0, 7));
  const [userId, setUserId] = useState(route.params?.userId ?? me?.id ?? '');
  const [people, setPeople] = useState<{ value: string; label: string }[]>([]);
  const [cal, setCal] = useState<Calendar | null>(null);
  const [leave, setLeave] = useState<Leave[]>([]);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [form, setForm] = useState({ from: '', to: '', type: 'casual' as LeaveType, reason: '' });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (manager) approvalApi.people().then((u) => setPeople(u.map((x) => ({ value: x.id, label: x.name })))).catch(() => undefined);
  }, [manager]);
  const load = useCallback(async () => {
    setProblem('');
    try {
      const q = { month, userId: manager ? userId : undefined };
      const [c, l, r] = await Promise.all([attendanceApi.calendar(month, q.userId), attendanceApi.leave(q), attendanceApi.corrections(q)]);
      setCal(c); setLeave(l); setCorrections(r);
    } catch (e) { setProblem(errText(e)); }
  }, [month, userId, manager]);
  useEffect(() => { void load(); }, [load]);

  const addLeave = async () => {
    setProblem(''); setBusy('leave');
    try {
      await attendanceApi.addLeave({ userId, from: form.from.trim(), to: (form.to || form.from).trim(), type: form.type, reason: form.reason.trim() || undefined });
      setForm({ from: '', to: '', type: 'casual', reason: '' });
      await load();
    } catch (e) { setProblem(errText(e)); } finally { setBusy(''); }
  };
  const cancel = async (id: string) => {
    setBusy(id);
    try { await attendanceApi.cancelLeave(id); await load(); } catch (e) { setProblem(errText(e)); } finally { setBusy(''); }
  };

  const first = new Date(`${month}-01T12:00:00`).getDay();
  const cells = cal ? [...Array<null>(first).fill(null), ...cal.cells] : [];
  return (
    <AppScreen title="Attendance calendar" subtitle={cal?.user.name} onBack={() => navigation.navigate(manager ? 'TeamAttendance' : 'Attendance')} testID="attendance-calendar-screen">
      <View style={s.row}>
        <Button title="‹" variant="outline" onPress={() => setMonth(shiftMonth(month, -1))} testID="cal-prev" />
        <Text style={s.title} testID="cal-month">{month}</Text>
        <Button title="›" variant="outline" onPress={() => setMonth(shiftMonth(month, 1))} testID="cal-next" />
      </View>
      {manager && people.length ? <ChoiceChips label="Employee" value={userId} onChange={setUserId} options={people} testID="cal-person" /> : null}
      {problem ? <ErrorBanner message={problem} testID="cal-problem" /> : null}
      {!cal && !problem ? <ActivityIndicator /> : null}
      {cal ? (
        <>
          <Text style={s.muted} testID="cal-summary">Present {cal.summary.present} · Late {cal.summary.late} · Absent {cal.summary.absent} · Leave {cal.summary.leave} · Holidays {cal.summary.holidays} · Weekly off {cal.summary.weeklyOffs} · {hm(cal.summary.minutes)}</Text>
          <View style={styles.grid} testID="cal-grid">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} style={[styles.cell, styles.head]}>{d}</Text>)}
            {cells.map((c, i) => c ? (
              <View key={c.date} style={[styles.cell, styles.day]} testID={`cal-${c.date}`}>
                <Text style={styles.num}>{Number(c.date.slice(8))}</Text>
                <Text style={[styles.code, { color: CODE_COLOR[c.code] }]}>{c.code}</Text>
              </View>
            ) : <View key={`pad-${i}`} style={styles.cell} />)}
          </View>
          <Text style={s.muted}>{(['P', 'L', 'A', 'W', 'H', 'LV'] as MusterCode[]).map((c) => `${c} ${CODE_LABEL[c]}`).join(' · ')}</Text>
          {cal.cells.filter((c) => c.holiday).map((c) => <Text key={c.date} style={s.muted}>{formatDate(c.date)}: {c.holiday}</Text>)}
        </>
      ) : null}

      <Text style={s.title}>Leave</Text>
      {leave.filter((l) => !l.cancelled).length === 0 ? <Text style={s.muted}>No leave this month.</Text> : null}
      {leave.filter((l) => !l.cancelled).map((l) => (
        <View key={l.id} style={s.row} testID={`cal-leave-${l.id}`}>
          <Text style={s.muted}>{LEAVE_LABEL[l.type]} · {formatDate(l.from)}{l.to !== l.from ? ` – ${formatDate(l.to)}` : ''}{l.reason ? ` · ${l.reason}` : ''}</Text>
          {manager ? <Button title="Cancel" variant="ghost" onPress={() => void cancel(l.id)} loading={busy === l.id} testID={`cal-leave-cancel-${l.id}`} /> : null}
        </View>
      ))}
      {manager ? (
        <View style={styles.box} testID="cal-leave-form">
          <ChoiceChips label="Type" value={form.type} onChange={(v) => setForm({ ...form, type: v as LeaveType })} options={(Object.keys(LEAVE_LABEL) as LeaveType[]).map((t) => ({ value: t, label: LEAVE_LABEL[t] }))} testID="cal-leave-type" />
          <View style={s.row}>
            <View style={s.cell}><TextField label="From (YYYY-MM-DD)" value={form.from} onChangeText={(v) => setForm({ ...form, from: v })} testID="cal-leave-from" /></View>
            <View style={s.cell}><TextField label="To (blank = one day)" value={form.to} onChangeText={(v) => setForm({ ...form, to: v })} testID="cal-leave-to" /></View>
            <View style={s.cell}><TextField label="Reason" value={form.reason} onChangeText={(v) => setForm({ ...form, reason: v })} testID="cal-leave-reason" /></View>
          </View>
          <Button title="Add leave" onPress={() => void addLeave()} loading={busy === 'leave'} disabled={!userId || !form.from} testID="cal-leave-add" />
        </View>
      ) : null}

      <Text style={s.title}>Correction requests</Text>
      {corrections.length === 0 ? <Text style={s.muted}>None this month.</Text> : null}
      {corrections.map((c) => (
        <Text key={c.id} style={s.muted} testID={`cal-corr-${c.number}`}>
          {c.number} · {formatDate(c.date)} · {c.original ? `${c.original.checkIn} – ${c.original.checkOut ?? '—'} → ` : ''}{c.proposed.checkIn} – {c.proposed.checkOut} · {c.status} · {c.reason}{c.requestedBy.name ? ` · by ${c.requestedBy.name}` : ''}
        </Text>
      ))}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: 2 },
  head: { fontSize: 12, fontWeight: '700', color: colors.textMuted, minHeight: 20 },
  day: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm },
  num: { fontSize: 12, color: colors.text },
  code: { fontSize: 13, fontWeight: '800' },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surfaceAlt },
});
