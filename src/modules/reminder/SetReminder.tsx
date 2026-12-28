import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../shared/ui/Button';
import { List } from '../../shared/ui/page';
import { s } from '../inventory/ui';
import { ReminderForm } from './ReminderForm';
import { reminderApi, type Reminder, type ReminderModule } from './reminderApi';
import { whenText } from './when';

type Props = { module: Exclude<ReminderModule, 'general'>; recordId: string; recordLabel: string; onOpenAll?: () => void; testID?: string };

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
        {items.length && onOpenAll ? <Button title="All Reminders" variant="outline" onPress={onOpenAll} testID={`${testID}-all`} /> : null}
      </View>
      {open ? <ReminderForm module={module} recordId={recordId} recordLabel={recordLabel} onSaved={() => { setOpen(false); void load(); }} onCancel={() => setOpen(false)} testID={`${testID}-form`} /> : null}
      {items.length ? (
        <List items={items.map((r) => ({
          key: r.id, testID: `${testID}-item-${r.id}`, title: r.title, sub: [whenText(r.dueAt), r.overdue ? 'late' : '', `by ${r.createdByName}`, r.note].filter(Boolean).join(', '),
          right: <Button title={r.status === 'completed' ? 'Not Done' : 'Done'} variant="outline" onPress={() => void toggle(r)} loading={busy === r.id} testID={`${testID}-done-${r.id}`} />,
        }))} />
      ) : null}
    </View>
  );
}
