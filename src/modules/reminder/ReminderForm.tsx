import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChoiceBoxes } from '../../shared/ui/ChoiceBoxes';
import { Button } from '../../shared/ui/Button';
import { ErrorBanner } from '../../shared/ui/Banner';
import { TextField } from '../../shared/ui/TextField';
import { todayLocal } from '../../shared/format';
import { useWide } from '../../shared/ui/page';
import { colors, radius } from '../../shared/designSystem';
import { errText } from '../inventory/ui';
import { AboutFields, aboutTarget, type About } from './AboutFields';
import { DateTimeFields } from './DateTimeFields';
import { formatTime12, parseTimeInput } from './timeInput';
import { localParts, REPEATS, reminderApi, toInstant, type Reminder, type Repeat, type ReminderModule } from './reminderApi';

type Props = {
  module: ReminderModule;
  recordId?: string;
  recordLabel?: string;
  about?: string; // what the reminder is about, filled in to start with
  choose?: boolean; // let the person choose what it is about (starting from module and recordId)
  editing?: Reminder; // change this reminder instead of creating one
  onSaved: (r: Reminder) => void;
  onCancel: () => void;
  testID?: string;
};

// One form for every page: what to be reminded of, and the date and time (the person's own time zone).
export function ReminderForm({ module, recordId, recordLabel, about, choose, editing, onSaved, onCancel, testID = 'reminder-form' }: Props) {
  const phone = !useWide(600);
  const start = editing ? localParts(editing.dueAt) : { date: todayLocal(), time: '' };
  const [target, setTarget] = useState<About>({ kind: 'other', projectId: module === 'project' ? recordId ?? '' : '', recordId: '' });
  const [title, setTitle] = useState(editing?.title ?? about ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(formatTime12(start.time)); // shown as 04:30 PM; sent to the server as 16:30
  const [repeat, setRepeat] = useState<Repeat>(editing?.repeat ?? 'once');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async () => {
    const aim = choose ? aboutTarget(target) : { module, ...(recordId ? { recordId } : {}) };
    if (typeof aim === 'string') return setProblem(aim);
    const time24 = parseTimeInput(time);
    const dueAt = toInstant(date, time24 ?? '');
    if (title.trim().length < 2) return setProblem('Write what to remember.');
    if (time.trim() && !time24) return setProblem('That time is not valid. Write it like 04:30 PM, with AM or PM.');
    if (!dueAt) return setProblem('Choose the date and the time.');
    if (new Date(dueAt).getTime() <= Date.now()) return setProblem('Choose a date and time in the future.');
    setBusy(true);
    setProblem(null);
    try {
      const body = { title: title.trim(), note: note.trim(), dueAt, ...(repeat !== (editing?.repeat ?? 'once') ? { repeat } : {}) };
      onSaved(editing ? await reminderApi.update(editing.id, body) : await reminderApi.create({ ...body, ...aim }));
    } catch (e) {
      setProblem(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const inDialog = choose || Boolean(about);
  return (
    <View style={[styles.form, !inDialog && styles.box]} testID={testID}>
      {inDialog ? null : <Text style={styles.title}>{editing ? 'Change Reminder' : 'Remind Me'}{recordLabel ? `, ${recordLabel}` : ''}</Text>}
      {problem ? <ErrorBanner message={problem} testID={`${testID}-problem`} /> : null}
      {choose ? <AboutFields value={target} onChange={setTarget} fixedProject={module === 'project'} testID={testID} /> : null}
      <DateTimeFields date={date} time={time} onDate={setDate} onTime={setTime} testID={testID} />
      <ChoiceBoxes label="Repeat" options={REPEATS} value={[repeat]} onPick={setRepeat} testID={`${testID}-repeat`} />
      <TextField label="What To Remember" value={title} onChangeText={setTitle} maxLength={160} placeholder="Ask the supplier about lot 3" testID={`${testID}-title`} />
      <TextField label="Note" value={note} onChangeText={setNote} maxLength={1000} placeholder="Optional" testID={`${testID}-note`} />
      <View style={styles.buttons}>
        <Button title="Cancel" variant="outline" onPress={onCancel} style={phone ? styles.fill : undefined} testID={`${testID}-cancel`} />
        <Button title={editing || phone ? 'Save' : 'Save Reminder'} icon="bell" onPress={() => void save()} loading={busy} style={phone ? styles.fill : undefined} testID={`${testID}-save`} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  box: { padding: 16, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  title: { fontSize: 17, fontWeight: '600', color: colors.text },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  fill: { flex: 1 },
});
