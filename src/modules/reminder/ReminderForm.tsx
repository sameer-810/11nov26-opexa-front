import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../shared/ui/Button';
import { ErrorBanner } from '../../shared/ui/Banner';
import { TextField } from '../../shared/ui/TextField';
import { todayLocal } from '../../shared/format';
import { errText, s } from '../inventory/ui';
import { localParts, reminderApi, toInstant, type Reminder, type ReminderModule } from './reminderApi';

type Props = {
  module: ReminderModule;
  recordId?: string;
  recordLabel?: string;
  editing?: Reminder; // change this reminder instead of creating one
  onSaved: (r: Reminder) => void;
  onCancel: () => void;
  testID?: string;
};

// One form for every page: what to be reminded of, and the date and time (the person's own time zone).
export function ReminderForm({ module, recordId, recordLabel, editing, onSaved, onCancel, testID = 'reminder-form' }: Props) {
  const start = editing ? localParts(editing.dueAt) : { date: todayLocal(), time: '' };
  const [title, setTitle] = useState(editing?.title ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async () => {
    const dueAt = toInstant(date, time);
    if (title.trim().length < 2) return setProblem('Write what to be reminded of.');
    if (!dueAt) return setProblem('Give the date as YYYY-MM-DD and the time as HH:MM (24 hours), e.g. 2026-12-31 and 16:30.');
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
    <View style={s.form} testID={testID}>
      <Text style={s.title}>{editing ? 'Change reminder' : 'Set reminder'}{recordLabel ? ` for ${recordLabel}` : ''}</Text>
      {problem ? <ErrorBanner message={problem} testID={`${testID}-problem`} /> : null}
      <TextField label="Remind about" value={title} onChangeText={setTitle} maxLength={160} testID={`${testID}-title`} />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={1000} multiline testID={`${testID}-note`} />
      <View style={s.row}>
        <View style={s.cell}><TextField label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} placeholder="2026-12-31" testID={`${testID}-date`} /></View>
        <View style={s.cell}><TextField label="Time (HH:MM, 24 hours)" value={time} onChangeText={setTime} placeholder="16:30" testID={`${testID}-time`} /></View>
      </View>
      <View style={s.row}>
        <Button title={editing ? 'Save changes' : 'Save reminder'} onPress={() => void save()} loading={busy} testID={`${testID}-save`} />
        <Button title="Cancel" variant="outline" onPress={onCancel} testID={`${testID}-cancel`} />
      </View>
    </View>
  );
}
