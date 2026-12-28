import { useState } from 'react';
import { Text, View } from 'react-native';
import { todayLocal } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { FormGrid, Tabs } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { procurementApi } from '../api/procurementApi';
import type { FollowUp, NewFollowUp, ReminderMode } from '../types';
import { errorText, styles } from '../ui';
import { DateBox, isDate } from './DateBox';

const METHODS = [{ value: 'call', label: 'Call' }, { value: 'email', label: 'E-mail' }, { value: 'whatsapp', label: 'WhatsApp' }, { value: 'visit', label: 'Visit' }, { value: 'other', label: 'Other' }];
const STATUSES = [{ value: 'open', label: 'Open' }, { value: 'promised', label: 'Date Promised' }, { value: 'escalated', label: 'Told A Senior' }, { value: 'closed', label: 'Finished' }];
const REMINDER_MODES = [{ value: 'none', label: 'None' }, { value: 'repeating', label: 'Repeat' }, { value: 'scheduled', label: 'Specific time' }];
const INTERVALS = [5, 10, 20, 30, 60].map((n) => ({ value: String(n), label: `${n} min` }));
const localParts = (iso?: string | null) => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? { date: d.toISOString().slice(0, 10), time: d.toTimeString().slice(0, 5) } : { date: '', time: '' }; };

export function FollowUpForm({ purchaseOrderId, existing, onSaved, onCancel }: { purchaseOrderId: string; existing?: FollowUp; onSaved: () => void; onCancel: () => void }) {
  const parts = localParts(existing?.scheduledAt);
  const [method, setMethod] = useState<NewFollowUp['method']>((existing?.method as NewFollowUp['method']) || 'call');
  const [status, setStatus] = useState(existing?.status || 'open');
  const [remarks, setRemarks] = useState(existing?.remarks || '');
  const [response, setResponse] = useState(existing?.supplierResponse || '');
  const [next, setNext] = useState(existing?.nextFollowUpDate?.slice(0, 10) || '');
  const [promised, setPromised] = useState(existing?.promisedDate?.slice(0, 10) || '');
  const [reminderMode, setReminderMode] = useState<ReminderMode>(existing?.reminderMode || 'none');
  const [interval, setInterval] = useState(String(existing?.repeatMinutes || 10));
  const [reminderDate, setReminderDate] = useState(parts.date);
  const [reminderTime, setReminderTime] = useState(parts.time || '19:00');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (remarks.trim().length < 3) return setProblem('Write what was discussed');
    setBusy(true); setProblem('');
    try {
      let scheduledAt: string | undefined;
      if (reminderMode === 'scheduled') {
        const d = new Date(`${reminderDate}T${reminderTime}:00`);
        if (!isDate(reminderDate) || !/^\d{2}:\d{2}$/.test(reminderTime) || Number.isNaN(d.getTime()) || d <= new Date()) { setBusy(false); return setProblem('Choose a future reminder date and time'); }
        scheduledAt = d.toISOString();
      }
      const body: NewFollowUp = { purchaseOrderId, method, status, remarks: remarks.trim(), supplierResponse: response.trim() || undefined, nextFollowUpDate: isDate(next) ? next : undefined, promisedDate: isDate(promised) ? promised : undefined, reminderMode, ...(reminderMode === 'repeating' ? { repeatMinutes: Number(interval) } : {}), ...(scheduledAt ? { scheduledAt } : {}), reminderTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
      if (existing) await procurementApi.updateFollowUp(existing.id, body); else await procurementApi.addFollowUp(body);
      onSaved();
    } catch (e) { setProblem(errorText(e)); setBusy(false); }
  };
  return (
    <View style={styles.list} testID="followup-form">
      {problem ? <ErrorBanner message={problem} /> : null}
      <Text style={styles.muted}>How did you talk?</Text>
      <Tabs label="How did you talk?" options={METHODS} value={method} onChange={(v) => setMethod(v as NewFollowUp['method'])} testID="fu-how" />
      <TextField label="What They Said" value={remarks} onChangeText={setRemarks} multiline testID="fu-remarks" />
      <TextField label="Answer Of The Supplier (Optional)" value={response} onChangeText={setResponse} />
      <FormGrid>
        <DateBox label="New Date" value={promised} onChange={setPromised} testID="fu-promised" />
        <DateBox label="Call Again On" value={next} onChange={setNext} testID="fu-next" />
        <SelectField label="Where It Stands" options={STATUSES} value={status} onChange={setStatus} testID="fu-status" />
      </FormGrid>
      <Text style={styles.muted}>Reminder</Text>
      <Tabs label="Reminder" options={REMINDER_MODES} value={reminderMode} onChange={(v) => setReminderMode(v as ReminderMode)} testID="fu-reminder" />
      {reminderMode === 'repeating' ? <Tabs label="Repeat every" options={INTERVALS} value={interval} onChange={setInterval} testID="fu-every" /> : null}
      {reminderMode === 'scheduled' ? (
        <>
          <View style={styles.row}><Button title="Today 7:00 PM" variant="outline" onPress={() => { setReminderDate(todayLocal()); setReminderTime('19:00'); }} testID="fu-reminder-today" /><Button title="Tomorrow" variant="outline" onPress={() => { const d = new Date(); d.setDate(d.getDate() + 1); setReminderDate(todayLocal(d)); }} testID="fu-reminder-tomorrow" /></View>
          <FormGrid><DateBox label="Reminder Date" value={reminderDate} onChange={setReminderDate} minDate={todayLocal()} testID="fu-reminder-date" /><TextField label="Time (24 Hours)" value={reminderTime} onChangeText={setReminderTime} placeholder="19:00" testID="fu-reminder-time" /></FormGrid>
        </>
      ) : null}
      <View style={styles.end}><Button title="Cancel" variant="outline" onPress={onCancel} /><Button title="Save Note" onPress={save} loading={busy} testID="fu-save" /></View>
    </View>
  );
}
