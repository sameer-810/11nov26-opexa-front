import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../shared/ui/Button';
import { ErrorBanner } from '../../shared/ui/Banner';
import { TextField } from '../../shared/ui/TextField';
import { todayLocal } from '../../shared/format';
import { errText, s } from '../inventory/ui';
import { DateTimeFields } from './DateTimeFields';
import { formatTime12, parseTimeInput } from './timeInput';
import { localParts, reminderApi, toInstant, type Reminder, type ReminderModule } from './reminderApi';

type Props = {
  module: ReminderModule;
  recordId?: string;
  recordLabel?: string;
  about?: string; // what the reminder is about, filled in to start with
  editing?: Reminder; // change this reminder instead of creating one
  onSaved: (r: Reminder) => void;
  onCancel: () => void;
  testID?: string;
};

// One form for every page: what to be reminded of, and the date and time (the person's own time zone).
export function ReminderForm({ module, recordId, recordLabel, about, editing, onSaved, onCancel, testID = 'reminder-form' }: Props) {
  const start = editing ? localParts(editing.dueAt) : { date: todayLocal(), time: '' };
  const [title, setTitle] = useState(editing?.title ?? about ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(formatTime12(start.time)); // shown as 04:30 PM; sent to the server as 16:30
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async () => {
    const time24 = parseTimeInput(time);
    const dueAt = toInstant(date, time24 ?? '');
    if (title.trim().length < 2) return setProblem('Write what to be reminded of.');
    if (time.trim() && !time24) return setProblem('That time is not valid. Use hours 1 to 12, minutes 00 to 59 and AM or PM, e.g. 04:30 PM.');
    if (!dueAt) return setProblem('Give the date as YYYY-MM-DD and the time like 04:30 PM, e.g. 2026-12-31 and 04:30 PM.');
    if (new Date(dueAt).getTime() <= Date.now()) return setProblem('Choose a date and time in the future.');
    setBusy(true);
    setProblem(null);
    try {
      const body = { title: title.trim(), note: note.trim(), dueAt };
      onSaved(editing ? await reminderApi.update(editing.id, body) : await reminderApi.create({ ...body, module, ...(recordId ? { recordId } : {}) }));
    } catch (e) {
      setProblem(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={about ? s.list : s.form} testID={testID}>
      {about ? null : <Text style={s.title}>{editing ? 'Change reminder' : 'Set reminder'}{recordLabel ? ` for ${recordLabel}` : ''}</Text>}
      {problem ? <ErrorBanner message={problem} testID={`${testID}-problem`} /> : null}
      <TextField label="Remind about" value={title} onChangeText={setTitle} maxLength={160} testID={`${testID}-title`} />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={1000} multiline testID={`${testID}-note`} />
      <DateTimeFields date={date} time={time} onDate={setDate} onTime={setTime} testID={testID} />
      <View style={s.row}>
        <Button title={editing ? 'Save changes' : 'Save reminder'} onPress={() => void save()} loading={busy} testID={`${testID}-save`} />
        <Button title="Cancel" variant="outline" onPress={onCancel} testID={`${testID}-cancel`} />
      </View>
    </View>
  );
}
