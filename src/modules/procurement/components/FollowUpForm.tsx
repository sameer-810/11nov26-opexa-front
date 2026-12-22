import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { procurementApi } from '../api/procurementApi';
import type { FollowUp, NewFollowUp, ReminderMode } from '../types';
import { errorText, styles } from '../ui';

const METHODS = [{ value: 'call', label: 'Call' }, { value: 'email', label: 'E-mail' }, { value: 'whatsapp', label: 'WhatsApp' }, { value: 'visit', label: 'Visit' }, { value: 'other', label: 'Other' }];
const STATUSES = [{ value: 'open', label: 'Open' }, { value: 'promised', label: 'Promised' }, { value: 'escalated', label: 'Escalated' }, { value: 'closed', label: 'Closed' }];
const REMINDER_MODES = [{ value: 'none', label: 'No reminder' }, { value: 'repeating', label: 'Repeat' }, { value: 'scheduled', label: 'Specific time' }];
const INTERVALS = [5, 10, 20, 30, 60].map((n) => ({ value: String(n), label: `${n} min` }));
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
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
        if (!isDate(reminderDate) || !/^\d{2}:\d{2}$/.test(reminderTime) || Number.isNaN(d.getTime()) || d <= new Date()) return setProblem('Choose a future reminder date and time');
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
      <ChoiceChips label="How" options={METHODS} value={method} onChange={(v) => setMethod(v as NewFollowUp['method'])} />
      <ChoiceChips label="Status" options={STATUSES} value={status} onChange={setStatus} />
      <TextField label="What was discussed" value={remarks} onChangeText={setRemarks} multiline testID="fu-remarks" />
      <TextField label="Supplier response" value={response} onChangeText={setResponse} />
      <View style={styles.row}>
        <View style={styles.cell}><TextField label="Promised delivery (YYYY-MM-DD)" value={promised} onChangeText={setPromised} /></View>
        <View style={styles.cell}><TextField label="Next follow-up (YYYY-MM-DD)" value={next} onChangeText={setNext} /></View>
      </View>
      <ChoiceChips label="Reminder" options={REMINDER_MODES} value={reminderMode} onChange={(v) => setReminderMode(v as ReminderMode)} />
      {reminderMode === 'repeating' ? <ChoiceChips label="Repeat every" options={INTERVALS} value={interval} onChange={setInterval} /> : null}
      {reminderMode === 'scheduled' ? <View style={styles.list}>
        <View style={styles.row}><Button title="Today 7:00 PM" variant="ghost" onPress={() => { setReminderDate(new Date().toISOString().slice(0, 10)); setReminderTime('19:00'); }} testID="fu-reminder-today" /><Button title="Tomorrow" variant="ghost" onPress={() => { const d = new Date(); d.setDate(d.getDate() + 1); setReminderDate(d.toISOString().slice(0, 10)); }} testID="fu-reminder-tomorrow" /></View>
        <View style={styles.row}><View style={styles.cell}><TextField label="Reminder date (YYYY-MM-DD)" value={reminderDate} onChangeText={setReminderDate} testID="fu-reminder-date" /></View><View style={styles.cell}><TextField label="Time (HH:MM)" value={reminderTime} onChangeText={setReminderTime} testID="fu-reminder-time" /></View></View>
      </View> : null}
      <View style={styles.row}><Button title="Save follow-up" onPress={save} loading={busy} testID="fu-save" /><Button title="Cancel" variant="ghost" onPress={onCancel} /></View>
    </View>
  );
}
