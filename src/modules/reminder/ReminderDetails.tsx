import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../shared/designSystem';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Lines, Panel, useWide } from '../../shared/ui/page';
import { Skeleton } from '../../shared/ui/Skeleton';
import { errText } from '../inventory/ui';
import { ReminderForm } from './ReminderForm';
import { MODULE_LABEL, reminderApi, repeatText, type Reminder } from './reminderApi';
import { whenText } from './when';

const DID: Record<string, string> = { created: 'Made', edited: 'Changed', completed: 'Done', reopened: 'Opened again', notified: 'Message sent' };

// One reminder on its own page: its note, the page it is about, and changing, deleting or ticking it off.
export function ReminderDetails({ id, onOpenLink, onBack }: { id: string; onOpenLink: (link: string) => void; onBack: () => void }) {
  const phone = !useWide(600);
  const [r, setR] = useState<Reminder | null>(null);
  const [error, setError] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);
  const [asking, setAsking] = useState(false);
  const load = useCallback(async () => { try { setR(await reminderApi.get(id)); setError(''); } catch (e) { setError(errText(e)); } }, [id]);
  useEffect(() => { void load(); }, [load]);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true); setProblem('');
    try { await fn(); onBack(); } catch (e) { setProblem(errText(e)); } finally { setBusy(false); }
  };

  if (!r) return <AppScreen title="Reminder" onBack={onBack}>{error ? <ErrorState message={error} onRetry={() => void load()} /> : <Skeleton />}</AppScreen>;
  if (changing) {
    return (
      <AppScreen title="Change Reminder" onBack={() => setChanging(false)}>
        <Panel><ReminderForm module={r.module} editing={r} about={r.title} onSaved={(saved) => { setR(saved); setChanging(false); }} onCancel={() => setChanging(false)} testID={`rem-edit-form-${r.id}`} /></Panel>
      </AppScreen>
    );
  }
  const repeat = repeatText(r);
  const link = r.link;
  const finish = <Button title={r.status === 'completed' ? 'Not Done' : 'Done'} icon="check" onPress={() => void act(() => (r.status === 'completed' ? reminderApi.reopen(r.id) : reminderApi.complete(r.id)))} loading={busy} style={phone ? styles.fill : undefined} testID={`rem-tick-${r.id}`} />;
  return (
    <AppScreen title={r.title} help="When you are reminded, and what it is about." onBack={onBack} right={phone ? undefined : finish} footer={phone ? finish : undefined}>
      {problem ? <ErrorBanner message={problem} testID="rem-problem" /> : null}
      <Panel testID="rem-window">
        <Lines items={[
          { label: 'About', value: [MODULE_LABEL[r.module], r.recordLabel].filter(Boolean).join(', ') },
          { label: 'When', value: whenText(r.dueAt) + (r.overdue ? ', Late' : '') },
          ...(repeat ? [{ label: 'Repeat', value: repeat.charAt(0).toUpperCase() + repeat.slice(1) }] : []),
          { label: 'Made By', value: r.createdByName },
          ...(r.note ? [{ label: 'Note', value: r.note }] : []),
        ]} />
        {asking ? (
          <View style={styles.row}>
            <Text style={styles.text}>{r.module === 'approval' ? 'Delete this reminder?' : 'Delete this reminder for everyone?'}</Text>
            <Button title="Keep" variant="outline" onPress={() => setAsking(false)} />
            <Button title="Yes, Delete" onPress={() => void act(() => reminderApi.remove(r.id))} loading={busy} testID={`rem-delete-yes-${r.id}`} />
          </View>
        ) : (
          <View style={styles.row}>
            {link ? <Button title={`Open ${r.module === 'project' ? 'Project' : MODULE_LABEL[r.module]}`} variant="outline" onPress={() => onOpenLink(link)} testID={`rem-open-${r.id}`} /> : null}
            {r.canManage ? <Button title="Change" icon="edit" variant="outline" onPress={() => setChanging(true)} testID={`rem-edit-${r.id}`} /> : null}
            {r.canManage ? <Button title="Delete" icon="trash" variant="outline" onPress={() => setAsking(true)} testID={`rem-delete-${r.id}`} /> : null}
          </View>
        )}
      </Panel>
      <Panel title="What Happened" testID={`rem-history-${r.id}`}>
        {r.history.map((h, i) => (
          <Text key={i} style={styles.muted}>{DID[h.action] ?? h.action}{h.byName ? ` by ${h.byName}` : ''}, {whenText(h.at)}{h.detail && !['created', 'edited'].includes(h.action) ? `, ${h.detail}` : ''}</Text>
        ))}
      </Panel>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  fill: { flex: 1 },
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  muted: { fontSize: 14, lineHeight: 21, color: colors.textMuted },
});
