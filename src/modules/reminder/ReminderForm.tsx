import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../shared/ui/Button';
import { ErrorBanner } from '../../shared/ui/Banner';
import { TextField } from '../../shared/ui/TextField';
import { todayLocal } from '../../shared/format';
import { errText, s } from '../inventory/ui';
import { DatePopup } from './DatePopup';
import { PickerField } from './PickerField';
import { TimePopup } from './TimePopup';
import { formatTime12, parseTimeInput } from './timeInput';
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
  const [time, setTime] = useState(formatTime12(start.time)); // shown as 04:30 PM; sent to the server as 16:30
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const timeBeforePicker = useRef('');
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
    <View style={s.form} testID={testID}>
      <Text style={s.title}>{editing ? 'Change reminder' : 'Set reminder'}{recordLabel ? ` for ${recordLabel}` : ''}</Text>
      {problem ? <ErrorBanner message={problem} testID={`${testID}-problem`} /> : null}
      <TextField label="Remind about" value={title} onChangeText={setTitle} maxLength={160} testID={`${testID}-title`} />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={1000} multiline testID={`${testID}-note`} />
      <View style={s.row}>
        <View style={s.cell}><PickerField label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} placeholder="2026-12-31" icon={'\u{1F4C5}'} iconLabel="Open calendar" expanded={picker === 'date'} onIconPress={() => setPicker(picker === 'date' ? null : 'date')} testID={`${testID}-date`} /></View>
        <View style={s.cell}><PickerField label="Time (hh:mm AM/PM)" value={time} onChangeText={setTime} onBlur={() => { const t = parseTimeInput(time); if (t) setTime(formatTime12(t)); }} placeholder="04:30 PM" autoCapitalize="characters" icon={'\u{1F552}'} iconLabel="Open time picker" expanded={picker === 'time'} onIconPress={() => { timeBeforePicker.current = time; setPicker(picker === 'time' ? null : 'time'); }} testID={`${testID}-time`} /></View>
      </View>
      {picker === 'date' ? <DatePopup value={date} minDate={todayLocal()} onPick={(d) => { setDate(d); setPicker(null); }} onClose={() => setPicker(null)} testID={`${testID}-calendar`} /> : null}
      {picker === 'time' ? <TimePopup value={time} onChange={setTime} onDone={() => setPicker(null)} onCancel={() => { setTime(timeBeforePicker.current); setPicker(null); }} testID={`${testID}-clock`} /> : null}
      <View style={s.row}>
        <Button title={editing ? 'Save changes' : 'Save reminder'} onPress={() => void save()} loading={busy} testID={`${testID}-save`} />
        <Button title="Cancel" variant="outline" onPress={onCancel} testID={`${testID}-cancel`} />
      </View>
    </View>
  );
}
