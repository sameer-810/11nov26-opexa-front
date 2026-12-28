import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../shared/designSystem';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { ReminderForm } from './ReminderForm';
import { MODULE_LABEL, REPEATS, type Reminder } from './reminderApi';
import { whenText } from './when';

type Props = { r: Reminder; busy: boolean; problem: string | null; onOpen?: () => void; onDone: () => void; onDelete: () => void; onChanged: () => void; onClose: () => void };
const DID: Record<string, string> = { created: 'Made', edited: 'Changed', completed: 'Done', reopened: 'Opened again', notified: 'Message sent' };

// One reminder: its note, the page it is about, and changing, deleting or ticking it off.
export function ReminderDetails({ r, busy, problem, onOpen, onDone, onDelete, onChanged, onClose }: Props) {
  const [changing, setChanging] = useState(false);
  const [asking, setAsking] = useState(false);
  if (changing) {
    return (
      <Dialog title="Change Reminder" onClose={() => setChanging(false)} testID="rem-window">
        <ReminderForm module={r.module} editing={r} about={r.title} onSaved={() => { setChanging(false); onChanged(); }} onCancel={() => setChanging(false)} testID={`rem-edit-form-${r.id}`} />
      </Dialog>
    );
  }
  return (
    <Dialog title={r.title} help={[MODULE_LABEL[r.module], r.recordLabel, whenText(r.dueAt), r.repeat && r.repeat !== 'once' ? REPEATS.find((x) => x.value === r.repeat)?.label.toLowerCase() : '', `made by ${r.createdByName}`].filter(Boolean).join(', ')} onClose={onClose} testID="rem-window"
      footer={asking ? (
        <>
          <Button title="Keep" variant="outline" onPress={() => setAsking(false)} />
          <Button title="Yes, Delete" onPress={onDelete} loading={busy} testID={`rem-delete-yes-${r.id}`} />
        </>
      ) : (
        <>
          <Button title="Close" variant="outline" onPress={onClose} />
          <Button title={r.status === 'completed' ? 'Not Done' : 'Done'} icon="check" onPress={onDone} loading={busy} testID={`rem-tick-${r.id}`} />
        </>
      )}>
      {problem ? <ErrorBanner message={problem} testID="rem-problem" /> : null}
      {r.note ? <Text style={styles.text}>{r.note}</Text> : null}
      {asking ? <Text style={styles.text}>Delete this reminder for everyone?</Text> : (
        <View style={styles.row}>
          {onOpen ? <Button title={`Open ${r.module === 'project' ? 'Project' : MODULE_LABEL[r.module]}`} variant="outline" onPress={onOpen} testID={`rem-open-${r.id}`} /> : null}
          {r.canManage ? <Button title="Change" icon="edit" variant="outline" onPress={() => setChanging(true)} testID={`rem-edit-${r.id}`} /> : null}
          {r.canManage ? <Button title="Delete" icon="trash" variant="outline" onPress={() => setAsking(true)} testID={`rem-delete-${r.id}`} /> : null}
        </View>
      )}
      <View testID={`rem-history-${r.id}`}>
        {r.history.map((h, i) => (
          <Text key={i} style={styles.muted}>{DID[h.action] ?? h.action}{h.byName ? ` by ${h.byName}` : ''}, {whenText(h.at)}{h.detail && !['created', 'edited'].includes(h.action) ? `, ${h.detail}` : ''}</Text>
        ))}
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  muted: { fontSize: 14, lineHeight: 21, color: colors.textMuted },
});
