import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, todayLocal } from '../../../shared/format';
import { saveBlob } from '../../../shared/download';
import { BRAND } from '../../../shared/brand';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid, Lines, Panel, Split, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { colors } from '../../../shared/designSystem';
import { errText } from '../../inventory/ui';
import { approvalApi } from '../../approval/api/approvalApi';
import { DateBox } from '../../team/components/DateBox';
import { attendanceApi } from '../api/attendanceApi';
import { CorrectionDialog } from '../components/CorrectionDialog';
import { MonthGrid } from '../components/MonthGrid';
import { askedByPerson, clock, dayName, LEAVE_LABEL, monthName, time12, type AttendanceRecord, type Calendar, type Correction, type Leave, type LeaveType, type Place } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'AttendanceCalendar'>;
const shiftMonth = (month: string, by: number) => { const d = new Date(`${month}-15T12:00:00`); d.setMonth(d.getMonth() + by); return d.toISOString().slice(0, 7); };
const lastDay = (month: string) => `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()).padStart(2, '0')}`;

// One person's month: the calendar, the days so far, leave, and the corrections asked. A manager can open anyone's.
export function AttendanceCalendarScreen({ navigation, route }: Props) {
  const { user: me } = useAuth();
  const phone = !useWide(700);
  const manager = can(me, PERMS.ATTENDANCE_VIEW);
  const today = todayLocal();
  const [month, setMonth] = useState(route.params?.month ?? today.slice(0, 7));
  const [userId, setUserId] = useState(route.params?.userId ?? me?.id ?? '');
  const own = !manager || userId === me?.id;
  const [people, setPeople] = useState<{ value: string; label: string }[]>([]);
  const [cal, setCal] = useState<Calendar | null>(null);
  const [leave, setLeave] = useState<Leave[]>([]);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [toDecide, setToDecide] = useState<string[]>([]); // approvals waiting for me
  const [mine, setMine] = useState<{ records: AttendanceRecord[]; places: Place[] }>({ records: [], places: [] });
  const [form, setForm] = useState({ from: '', to: '', type: 'casual' as LeaveType, reason: '' });
  const [asking, setAsking] = useState<{ date?: string } | null>(null);
  const [refusing, setRefusing] = useState<{ id: string; reason: string } | null>(null);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!manager) return;
    approvalApi.people().then((u) => setPeople(u.map((x) => ({ value: x.id, label: x.name })))).catch(() => undefined);
    approvalApi.pending().then((p) => setToDecide(p.map((x) => x.id))).catch(() => undefined);
  }, [manager]);
  const load = useCallback(async () => {
    setProblem('');
    try {
      const q = { month, userId: manager ? userId : undefined };
      const [c, l, r] = await Promise.all([attendanceApi.calendar(month, q.userId), attendanceApi.leave(q), attendanceApi.corrections(q)]);
      setCal(c); setCorrections(r.filter(askedByPerson));
      setLeave(l.filter((x) => !x.cancelled && x.from <= lastDay(month) && x.to >= `${month}-01`));
      if (own) Promise.all([attendanceApi.mine(month), attendanceApi.today()]).then(([m, t]) => setMine({ records: m.records, places: t.places })).catch(() => undefined);
    } catch (e) { setProblem(errText(e)); }
  }, [month, userId, manager, own]);
  useEffect(() => { void load(); }, [load]);

  const act = async (key: string, work: () => Promise<unknown>, done = '') => {
    setProblem(''); setMessage(''); setBusy(key);
    try { await work(); setMessage(done); await load(); return true; } catch (e) { setProblem(errText(e)); return false; } finally { setBusy(''); }
  };
  const addLeave = async () => {
    if (await act('leave', () => attendanceApi.addLeave({ userId, from: form.from, to: form.to || form.from, type: form.type, reason: form.reason.trim() || undefined }), 'Leave added')) setForm({ from: '', to: '', type: 'casual', reason: '' });
  };
  const decide = async (id: string, action: 'approve' | 'reject', reason?: string) => {
    if (await act(id + action, () => approvalApi.act(id, action, reason), action === 'approve' ? 'The day is corrected' : 'The person gets the message with your reason')) { setToDecide((x) => x.filter((y) => y !== id)); setRefusing(null); }
  };
  const excel = () => act('excel', async () => { if (!saveBlob(await attendanceApi.reportExcel({ from: `${month}-01`, to: lastDay(month), userId }), `${BRAND.filePrefix}-attendance-${month}.xlsx`)) throw new Error('web only'); });

  const s = cal?.summary;
  const now = cal?.cells.find((c) => c.date === today);
  const name = cal?.user.name ?? '';
  const ask = own ? <Button title="Ask For A Correction" variant="outline" onPress={() => { setMessage(''); setAsking({}); }} style={phone ? styles.grow : undefined} testID="cal-ask" /> : null;
  const step = (by: number, icon: 'chevronLeft' | 'chevronRight', id: string) => <Button title={monthName(shiftMonth(month, by))} icon={icon} variant="outline" onPress={() => setMonth(shiftMonth(month, by))} testID={id} />;
  const asked = corrections.map((c) => {
    const mineToDecide = c.status === 'pending' && c.approvalRequestId && toDecide.includes(c.approvalRequestId) ? c.approvalRequestId : '';
    return (
      <Panel key={c.id} title={phone ? dayName(c.date) : 'Asked To Correct'} testID={`cal-corr-${c.number}`}>
        <Text style={styles.text}>{phone ? '' : `${dayName(c.date)}. `}{c.reason}{/[.!?]$/.test(c.reason) ? '' : '.'} {c.original ? `${time12(c.original.checkIn)} to ${c.original.checkOut ? time12(c.original.checkOut) : 'not checked out'} becomes ` : ''}{time12(c.proposed.checkIn)} to {time12(c.proposed.checkOut)}.</Text>
        <Text style={styles.muted}>{{ pending: own ? 'Your correction is waiting for approval.' : 'Waiting for approval.', approved: 'Corrected.', rejected: `Not accepted. ${c.reviewComment}` }[c.status]}</Text>
        {mineToDecide ? (
          <>
            <Button title="No" variant="outline" onPress={() => setRefusing({ id: mineToDecide, reason: '' })} testID="cal-corr-no" />
            <Button title="Yes, Correct It" onPress={() => void decide(mineToDecide, 'approve')} loading={busy === `${mineToDecide}approve`} testID="cal-corr-yes" />
          </>
        ) : null}
      </Panel>
    );
  });

  return (
    <AppScreen title={phone && own ? monthName(month) : [name, monthName(month)].filter(Boolean).join(', ')} help={phone && own ? 'Your attendance for this month' : undefined} onBack={() => navigation.navigate(manager ? 'TeamAttendance' : 'Attendance')}
      right={<>{step(-1, 'chevronLeft', 'cal-prev')}{month < today.slice(0, 7) ? step(1, 'chevronRight', 'cal-next') : null}{phone ? null : ask}{manager && !phone ? <Button title="Download Excel" icon="download" variant="outline" onPress={() => void excel()} loading={busy === 'excel'} testID="cal-excel" /> : null}</>}
      footer={phone ? ask ?? undefined : undefined} testID="attendance-calendar-screen">
      {message ? <Text style={styles.ok} testID="cal-message">{message}</Text> : null}
      {problem ? <ErrorBanner message={problem} testID="cal-problem" /> : null}
      {!cal && !problem ? <ActivityIndicator /> : null}
      {cal && s ? (
        <Split width={300}
          main={<MonthGrid cells={cal.cells} today={today} onDay={own ? (date) => setAsking({ date }) : manager ? (date) => navigation.navigate('TeamAttendance', { date }) : undefined} />}
          side={(
            <>
              <Panel title={phone ? undefined : `${monthName(month)}${month === today.slice(0, 7) ? ' So Far' : ''}`} testID="cal-summary">
                <Lines items={[
                  { label: 'Days worked', value: String(s.present) },
                  ...(s.late ? [{ label: 'Came late', value: String(s.late) }] : []),
                  ...(s.absent ? [{ label: 'Absent', value: String(s.absent), bad: true }] : []),
                  { label: 'Leave', value: String(s.leave) },
                  ...(s.holidays ? [{ label: 'Holidays', value: String(s.holidays), sub: cal.cells.filter((c) => c.holiday).map((c) => `${dayName(c.date)}, ${c.holiday}`).join('. ') }] : []),
                  { label: 'Weekly off', value: String(s.weeklyOffs) },
                  { label: 'Hours', value: clock(s.minutes) },
                  ...(now ? [{ label: 'Today', value: now.minutes ? clock(now.minutes) : { LV: 'Leave', W: 'Off', H: 'Holiday', A: 'Not Finished', P: '', L: '', '': '' }[now.code] }] : []),
                ]} />
              </Panel>
              {asked}
            </>
          )}
        />
      ) : null}
      {leave.length || manager ? (
        <Panel title="Leave">
          {leave.length ? <Lines items={leave.map((l) => ({
            label: `${formatDate(l.from)}${l.to !== l.from ? ` to ${formatDate(l.to)}` : ''}`, sub: [LEAVE_LABEL[l.type], l.reason].filter(Boolean).join('. '), testID: `cal-leave-${l.id}`,
            value: manager ? <Button title="Remove" variant="outline" onPress={() => void act(l.id, () => attendanceApi.cancelLeave(l.id), 'Leave removed')} loading={busy === l.id} testID={`cal-leave-cancel-${l.id}`} /> : '',
          }))} /> : <Text style={styles.muted}>No leave this month.</Text>}
          {manager ? (
            <FormGrid columns={3}>
              <SelectField label="Person" value={userId} onChange={setUserId} options={people.length ? people : [{ value: userId, label: name }]} testID="cal-person" />
              <DateBox label="From" value={form.from} onChange={(v) => setForm({ ...form, from: v })} testID="cal-leave-from" />
              <DateBox label="To (Empty Is One Day)" value={form.to} min={form.from} onChange={(v) => setForm({ ...form, to: v })} testID="cal-leave-to" />
              <SelectField label="Kind Of Leave" value={form.type} onChange={(v) => setForm({ ...form, type: v as LeaveType })} options={(Object.keys(LEAVE_LABEL) as LeaveType[]).map((t) => ({ value: t, label: LEAVE_LABEL[t] }))} testID="cal-leave-type" />
              <TextField label="Reason" value={form.reason} onChangeText={(v) => setForm({ ...form, reason: v })} testID="cal-leave-reason" />
              <Button title="Add Leave" variant="outline" onPress={() => void addLeave()} loading={busy === 'leave'} disabled={!userId || !form.from} style={styles.end} testID="cal-leave-add" />
            </FormGrid>
          ) : null}
        </Panel>
      ) : null}
      {asking ? <CorrectionDialog date={asking.date} record={mine.records.find((r) => r.date === asking.date && r.status !== 'open')} records={mine.records} places={mine.places} onClose={() => setAsking(null)} onSent={() => { setAsking(null); setMessage(manager ? 'The day is corrected' : 'Your correction is sent. All levels above get the message, one of them approves.'); void load(); }} /> : null}
      {refusing ? (
        <Dialog title="Do Not Correct" help="The person gets the message with your reason." onClose={() => setRefusing(null)} testID="cal-refuse"
          footer={<><Button title="Cancel" variant="outline" onPress={() => setRefusing(null)} /><Button title="Send" onPress={() => void decide(refusing.id, 'reject', refusing.reason.trim())} disabled={!refusing.reason.trim()} loading={busy === `${refusing.id}reject`} testID="cal-refuse-send" /></>}>
          <TextField label="Reason" value={refusing.reason} onChangeText={(v) => setRefusing({ ...refusing, reason: v })} testID="cal-refuse-reason" />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  end: { alignSelf: 'flex-end', minHeight: 44 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  ok: { fontSize: 15, color: colors.success, fontWeight: '600' },
});
