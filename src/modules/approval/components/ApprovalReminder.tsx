import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { todayLocal } from '../../../shared/format';
import { playSound, stopSound } from '../../../shared/sound/alertSounds';
import { useAuth } from '../../../shared/store/useAuthStore';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceBoxes } from '../../../shared/ui/ChoiceBoxes';
import { Dialog } from '../../../shared/ui/Dialog';
import { List } from '../../../shared/ui/page';
import { errText } from '../../inventory/ui';
import { DateTimeFields } from '../../reminder/DateTimeFields';
import { DAYS, reminderApi, repeatText, toInstant, type Reminder } from '../../reminder/reminderApi';
import { formatTime12, parseTimeInput } from '../../reminder/timeInput';
import { timeText, whenText } from '../../reminder/when';

type Often = 'daily' | 'once';
const OFTEN: { value: Often; label: string }[] = [{ value: 'daily', label: 'Daily Reminder' }, { value: 'once', label: 'One Time Alarm' }];
const WEEK = DAYS.map((label, i) => ({ value: String(i), label }));
const ALL = WEEK.map((d) => d.value);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// The next time the clock shows hh:mm: later today, else tomorrow. The server moves it to the first chosen weekday.
export function nextAt(time24: string, now = new Date()): string {
  const [h, m] = time24.split(':').map(Number);
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at.toISOString();
}

// Set Reminder on the Approvals page (everything that waits for the person) and on one open request. Only the person who
// sets it gets it. The server stops it when the request is decided, so nobody has to turn it off.
export function ApprovalReminder({ item }: { item?: { id: string; transactionNumber: string } }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState<Reminder[]>([]);
  const [often, setOften] = useState<Often>('daily');
  const [days, setDays] = useState(ALL);
  const [date, setDate] = useState(todayLocal());
  const [time, setTime] = useState(formatTime12('10:00'));
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const id = item?.id;

  const load = useCallback(async () => {
    const all = (await reminderApi.list({ module: 'approval', recordId: id })).items;
    setMine(all.filter((r) => r.status === 'pending'));
  }, [id]);
  useEffect(() => { load().catch(() => undefined); }, [load]); // the page works without it

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setProblem('');
    try { await fn(); await load(); return true; } catch (e) { setProblem(errText(e)); return false; } finally { setBusy(''); }
  };
  const save = async () => {
    const time24 = parseTimeInput(time);
    if (!time24) return setProblem('Write the time like 10:00 AM.');
    if (often === 'daily' && !days.length) return setProblem('Choose at least one day.');
    const dueAt = often === 'daily' ? nextAt(time24) : toInstant(date, time24);
    if (!dueAt) return setProblem('Choose the date.');
    if (new Date(dueAt).getTime() <= Date.now()) return setProblem('This time has passed. Choose a later one.');
    const title = item ? `Approve ${item.transactionNumber}` : 'Check your approvals';
    const saved = await run('save', () => reminderApi.create({ title, module: 'approval', ...(id ? { recordId: id } : {}), dueAt, repeat: often, ...(often === 'daily' && days.length < 7 ? { days: days.map(Number) } : {}) }));
    if (saved) close();
  };
  const close = () => { stopSound(); setOpen(false); };
  const hear = async () => { if ((await playSound('reminder-alert')) !== 'played') setProblem('The sound could not play on this device. You still get the message.'); };
  const when = (r: Reminder) => (r.repeat === 'daily' ? `${cap(repeatText(r))}, ${timeText(r.dueAt)}` : whenText(r.dueAt));

  return (
    <>
      <Button title={mine.length ? 'Reminder On' : 'Set Reminder'} icon="bell" variant="outline" onPress={() => { setProblem(''); setOpen(true); }} testID="approval-reminder" />
      {open ? (
        <Dialog title={item ? `Reminder For ${item.transactionNumber}` : 'Approval Reminder'} onClose={close} testID="approval-reminder-window"
          help={item ? 'Only you get it. It stops by itself when this request is approved or rejected.' : 'Only you get it, and only when something waits for your approval.'}
          footer={<><Button title="Cancel" variant="outline" onPress={close} testID="approval-reminder-cancel" /><Button title={often === 'daily' ? 'Set Reminder' : 'Set Alarm'} icon="bell" onPress={() => void save()} loading={busy === 'save'} testID="approval-reminder-save" /></>}>
          {problem ? <ErrorBanner message={problem} testID="approval-reminder-problem" /> : null}
          {mine.length ? (
            <List title="Already Set" items={mine.map((r) => ({
              key: r.id, title: when(r), sub: item ? undefined : r.recordLabel, testID: `approval-reminder-${r.id}`,
              right: <Button title="Turn Off" variant="outline" onPress={() => void run(r.id, () => reminderApi.remove(r.id))} loading={busy === r.id} testID={`approval-reminder-off-${r.id}`} />,
            }))} />
          ) : null}
          <ChoiceBoxes label="How Often" options={OFTEN} value={[often]} onPick={setOften} testID="approval-reminder-often" />
          {often === 'daily' ? <ChoiceBoxes label="On These Days" many options={WEEK} value={days} onPick={(d) => setDays((v) => ALL.filter((x) => (x === d ? !v.includes(x) : v.includes(x))))} testID="approval-reminder-day" /> : null}
          <DateTimeFields date={date} time={time} onDate={often === 'once' ? setDate : undefined} onTime={setTime} testID="approval-reminder" />
          <View style={styles.row}>
            <Text style={styles.text}>{user?.notificationSound === false ? 'Your alert sound is off. Turn it on in Settings to hear the alarm.' : `It rings for ${user?.reminderRingSeconds === 60 ? '1 minute' : '30 seconds'}, or until you close the message. You can change this on the Reminders page. Keep the app open to hear it.`}</Text>
            <Button title="Hear The Sound" variant="ghost" onPress={() => void hear()} testID="approval-reminder-hear" />
          </View>
        </Dialog>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  text: { flexGrow: 1, flexBasis: 220, fontSize: 14, lineHeight: 20, color: colors.textMuted },
});
