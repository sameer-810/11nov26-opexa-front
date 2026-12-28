import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../shared/ui/Button';
import { StatusChip } from '../../shared/ui/StatusChip';
import { formatDateTime } from '../../shared/format';
import { s } from '../inventory/ui';
import { ReminderForm } from './ReminderForm';
import { reminderApi, STATE_LABEL, type Reminder, type ReminderModule } from './reminderApi';

type Props = { module: Exclude<ReminderModule, 'general'>; recordId: string; recordLabel: string; onOpenAll?: () => void; testID?: string };

export const stateTone = (r: Reminder) => (r.state === 'completed' ? 'success' : r.overdue ? 'danger' : 'info');

// The same "Remind Me" action on every record page, with the reminders already set on that record under it.
export function SetReminder({ module, recordId, recordLabel, onOpenAll, testID = 'set-reminder' }: Props) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Reminder[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setItems((await reminderApi.list({ module, recordId })).items); } catch { /* the page works without the list */ }
  }, [module, recordId]);
  useEffect(() => { void load(); }, [load]);

  const toggle = async (r: Reminder) => {
    setBusy(r.id);
    try { await (r.status === 'completed' ? reminderApi.reopen(r.id) : reminderApi.complete(r.id)); await load(); } finally { setBusy(null); }
  };

  return (
    <View style={s.list} testID={testID}>
      <View style={s.row}>
        {!open ? <Button title="Remind Me" icon="bell" variant="outline" onPress={() => setOpen(true)} testID={`${testID}-open`} /> : null}
        {items.length && onOpenAll ? <Button title="All reminders" variant="outline" onPress={onOpenAll} testID={`${testID}-all`} /> : null}
      </View>
      {open ? <ReminderForm module={module} recordId={recordId} recordLabel={recordLabel} onSaved={() => { setOpen(false); void load(); }} onCancel={() => setOpen(false)} testID={`${testID}-form`} /> : null}
      {items.map((r) => (
        <View key={r.id} style={s.card} testID={`${testID}-item-${r.id}`}>
          <View style={s.row}>
            <Text style={s.title}>{r.title}</Text>
            <StatusChip label={r.overdue ? 'Overdue' : STATE_LABEL[r.state]} tone={stateTone(r)} />
          </View>
          <Text style={s.muted}>{formatDateTime(r.dueAt)} · set by {r.createdByName}{r.note ? ` · ${r.note}` : ''}</Text>
          <Button title={r.status === 'completed' ? 'Reopen' : 'Mark completed'} variant="outline" onPress={() => void toggle(r)} loading={busy === r.id} style={s.self} testID={`${testID}-done-${r.id}`} />
        </View>
      ))}
    </View>
  );
}
