import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { routeForLink } from '../../navigation/routeForLink';
import { useAuth } from '../../shared/store/useAuthStore';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { EmptyState } from '../../shared/ui/EmptyState';
import { SelectField } from '../../shared/ui/SelectField';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { formatDateTime } from '../../shared/format';
import { errText, s } from '../inventory/ui';
import { ReminderForm } from './ReminderForm';
import { stateTone } from './SetReminder';
import { MODULE_LABEL, reminderApi, STATE_LABEL, type Reminder, type ReminderModule } from './reminderApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Reminders'>;
const STATES = [{ value: 'all', label: 'All' }, { value: 'due', label: 'Due' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'completed', label: 'Completed' }];
const MODULES = [{ value: 'all', label: 'All modules' }, ...(Object.keys(MODULE_LABEL) as ReminderModule[]).map((m) => ({ value: m, label: MODULE_LABEL[m] }))];

// Every reminder of the company, for everyone: search, filter, open the record, tick off, change, delete.
export function RemindersScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId; // inside a project: only that project's reminders
  const { user } = useAuth();
  const [state, setState] = useState('all');
  const [module, setModule] = useState('all');
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ items: Reminder[]; due: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [history, setHistory] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await reminderApi.list({ state: state === 'all' ? undefined : state, module: module === 'all' ? undefined : module, projectId, q: q.trim() || undefined }));
      setError(null);
    } catch (e) { setError(errText(e)); }
  }, [state, module, projectId, q]);
  useEffect(() => { const t = setTimeout(() => void load(), 250); return () => clearTimeout(t); }, [load]);

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setProblem(null);
    try { await fn(); await load(); } catch (e) { setProblem(errText(e)); } finally { setBusy(null); }
  };
  const open = (r: Reminder) => {
    const target = routeForLink(r.link, user);
    if (target) (navigation.navigate as (name: string, params?: object) => void)(target.name, target.params);
    else setProblem('You do not have access to that record.');
  };

  if (error && !data) return <AppScreen title="Reminders" onBack={projectId ? () => navigation.navigate('ProjectWorkspace', { id: projectId }) : () => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={() => void load()} /></AppScreen>;
  return (
    <AppScreen title="Reminders" onBack={projectId ? () => navigation.navigate('ProjectWorkspace', { id: projectId }) : () => navigation.navigate('Dashboard')} testID="reminders-screen">
      {problem ? <ErrorBanner message={problem} testID="rem-problem" /> : null}
      {data?.due && !projectId ? <Text style={s.danger} testID="rem-due-count">{data.due} reminder{data.due === 1 ? ' is' : 's are'} due now</Text> : null}
      <ChoiceChips label="Show" options={STATES} value={state} onChange={setState} testID="rem-state" />
      <View style={s.row}>
        <View style={s.cell}><SelectField label="Module" options={MODULES} value={module} onChange={setModule} testID="rem-module" /></View>
        <View style={s.cell}><TextField label="Search" value={q} onChangeText={setQ} placeholder="Title, note or record" testID="rem-search" /></View>
      </View>
      {adding
        ? <ReminderForm module={projectId ? 'project' : 'general'} recordId={projectId} onSaved={() => { setAdding(false); void load(); }} onCancel={() => setAdding(false)} testID="rem-new-form" />
        : <Button title={projectId ? '+ New Reminder' : '+ New general reminder'} variant="outline" onPress={() => setAdding(true)} style={s.self} testID="rem-new" />}
      {!data ? <ActivityIndicator /> : null}
      {data && !data.items.length ? <EmptyState title="No reminders here" body="Nothing matches this filter." /> : null}
      <View style={s.list}>
        {data?.items.map((r) => (
          <View key={r.id} style={s.card} testID={`rem-${r.id}`}>
            <View style={s.row}>
              <Text style={s.title}>{r.title}</Text>
              <StatusChip label={r.overdue ? 'Overdue' : STATE_LABEL[r.state]} tone={stateTone(r)} testID={`rem-status-${r.id}`} />
            </View>
            <Text style={r.overdue ? s.danger : s.muted}>{formatDateTime(r.dueAt)}</Text>
            <Text style={s.muted}>{MODULE_LABEL[r.module]}{r.recordLabel ? ` · ${r.recordLabel}` : ''} · set by {r.createdByName} on {formatDateTime(r.createdAt)}</Text>
            {r.note ? <Text style={s.muted}>{r.note}</Text> : null}
            {editing === r.id ? (
              <ReminderForm module={r.module} editing={r} recordLabel={r.recordLabel} onSaved={() => { setEditing(null); void load(); }} onCancel={() => setEditing(null)} testID={`rem-edit-form-${r.id}`} />
            ) : (
              <View style={s.row}>
                {r.link ? <Button title="Open record" variant="outline" onPress={() => open(r)} testID={`rem-open-${r.id}`} /> : null}
                <Button title={r.status === 'completed' ? 'Reopen' : 'Mark completed'} variant="outline" onPress={() => void act(`d-${r.id}`, () => (r.status === 'completed' ? reminderApi.reopen(r.id) : reminderApi.complete(r.id)))} loading={busy === `d-${r.id}`} testID={`rem-done-${r.id}`} />
                {r.canManage ? <Button title="Change" variant="outline" onPress={() => setEditing(r.id)} testID={`rem-edit-${r.id}`} /> : null}
                {r.canManage && confirming !== r.id ? <Button title="Delete" variant="outline" onPress={() => setConfirming(r.id)} testID={`rem-delete-${r.id}`} /> : null}
                <Button title={history === r.id ? 'Hide history' : 'History'} variant="outline" onPress={() => setHistory(history === r.id ? null : r.id)} testID={`rem-history-${r.id}`} />
              </View>
            )}
            {confirming === r.id ? (
              <View style={s.row} testID={`rem-confirm-${r.id}`}>
                <Text style={s.warn}>Delete this reminder for everyone?</Text>
                <Button title="Yes, delete" onPress={() => void act(`x-${r.id}`, async () => { await reminderApi.remove(r.id); setConfirming(null); })} loading={busy === `x-${r.id}`} testID={`rem-delete-yes-${r.id}`} />
                <Button title="Keep" variant="outline" onPress={() => setConfirming(null)} />
              </View>
            ) : null}
            {history === r.id ? r.history.map((h, i) => (
              <Text key={i} style={s.muted}>{formatDateTime(h.at)} · {h.action}{h.byName ? ` by ${h.byName}` : ''}{h.detail && h.action !== 'created' && h.action !== 'edited' ? ` · ${h.detail}` : ''}</Text>
            )) : null}
          </View>
        ))}
      </View>
    </AppScreen>
  );
}
