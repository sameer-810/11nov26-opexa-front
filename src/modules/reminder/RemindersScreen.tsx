import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { routeForLink } from '../../navigation/routeForLink';
import { colors } from '../../shared/designSystem';
import { useSearchText } from '../../shared/hooks/useDebouncedValue';
import { useAuth } from '../../shared/store/useAuthStore';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { Dialog } from '../../shared/ui/Dialog';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { List, SearchBox, Tabs, useWide } from '../../shared/ui/page';
import { StatusChip } from '../../shared/ui/StatusChip';
import { Skeleton } from '../../shared/ui/Skeleton';
import { errText } from '../inventory/ui';
import { notificationApi, type AppNotification } from '../notification/api/notificationApi';
import { messageTitle } from '../notification/words';
import { useProjectNames } from '../project/useProjectName';
import { KINDS } from './AboutFields';
import { ReminderDetails } from './ReminderDetails';
import { ReminderForm } from './ReminderForm';
import { MODULE_LABEL, reminderApi, type Reminder } from './reminderApi';
import { dayText, isPastOrToday, timeText, whenText } from './when';

type Props = NativeStackScreenProps<RootStackParamList, 'Reminders'>;
const STATES = [{ value: 'open', label: 'To Do' }, { value: 'completed', label: 'Done' }];
const TABS = [{ value: 'all', label: 'All' }, ...KINDS];

// Every reminder of the company, or of the open project: see it, tick it off, open what it is about.
export function RemindersScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId; // inside a project: only that project's reminders
  const { user } = useAuth();
  const phone = !useWide(600);
  const names = useProjectNames(!projectId);
  const [state, setState] = useState('open');
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ items: Reminder[]; due: number } | null>(null);
  const [messages, setMessages] = useState<AppNotification[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [ticked, setTicked] = useState<Record<string, Reminder['status']>>({}); // shown at once, while the server is told

  const search = useSearchText(q);
  const newest = useRef(0); // a late answer to an earlier search or tab is dropped
  const load = useCallback(async () => {
    const mine = ++newest.current;
    try {
      const d = await reminderApi.list({ state: state === 'open' ? undefined : state, module: kind === 'all' || kind === 'other' ? undefined : kind, projectId, q: search || undefined });
      if (mine !== newest.current) return;
      setData(d);
      setError(null);
    } catch (e) { if (mine === newest.current) setError(errText(e)); }
  }, [state, kind, projectId, search]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (phone) notificationApi.list(projectId).then((d) => setMessages(d.items.slice(0, 4))).catch(() => undefined); }, [phone, projectId]);

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setProblem(null);
    try { await fn(); setOpenId(null); await load(); } catch (e) { setProblem(errText(e)); } finally { setBusy(null); }
  };
  const go = (link: string | null) => {
    const target = routeForLink(link, user);
    if (!target) return setProblem('You cannot open this page. Ask the owner for permission.');
    setOpenId(null);
    (navigation.navigate as (name: string, params?: object) => void)(target.name, target.params);
  };
  // Ticked off (or opened again) at once; put back, with a message, if the server did not take it.
  const tick = async (r: Reminder) => {
    if (ticked[r.id]) return;
    const done = r.status !== 'completed';
    setTicked((all) => ({ ...all, [r.id]: done ? 'completed' : 'pending' }));
    setProblem(null);
    setOpenId(null);
    try { await (done ? reminderApi.complete(r.id) : reminderApi.reopen(r.id)); await load(); } catch (e) {
      setProblem(`${r.title} is still ${done ? 'to do' : 'done'}. ${errText(e)}`);
    } finally { setTicked(({ [r.id]: _, ...rest }) => rest); }
  };

  const back = () => (projectId ? navigation.navigate('ProjectWorkspace', { id: projectId }) : navigation.navigate('Dashboard'));
  if (error && !data) return <AppScreen title="Reminders" onBack={back}><ErrorState message={error} onRetry={() => void load()} /></AppScreen>;

  const items = (data?.items ?? []).filter((r) => !ticked[r.id] && (state !== 'open' || r.status === 'pending') && (kind !== 'other' || r.module === 'project' || r.module === 'general'));
  const open = data?.items.find((r) => r.id === openId);
  const project = (r: Reminder) => (r.projectId ? names[r.projectId] ?? '' : '');
  const near = (r: Reminder) => r.status === 'pending' && isPastOrToday(r.dueAt);
  const done = (r: Reminder) => <Button title={r.status === 'completed' ? 'Not Done' : 'Done'} variant="outline" onPress={() => void tick(r)} testID={`rem-done-${r.id}`} />;
  const late = (r: Reminder) => (r.overdue ? ', Late' : '');
  const columns: Column<Reminder>[] = [
    { key: 'title', label: 'Reminder', width: 270, render: (r) => <Text style={styles.b}>{r.title}</Text>, sort: (r) => r.title },
    { key: 'about', label: 'About', width: 100, render: (r) => <StatusChip label={MODULE_LABEL[r.module]} /> },
    ...(projectId ? [] : [{ key: 'project', label: 'Project', width: 180, render: project, sort: project } as Column<Reminder>]),
    { key: 'when', label: 'When', width: 190, render: (r) => <Text style={[styles.text, near(r) && styles.red]} testID={`rem-status-${r.id}`}>{whenText(r.dueAt)}{late(r)}</Text>, sort: (r) => r.dueAt },
    { key: 'by', label: 'Made By', width: 140, render: (r) => r.createdByName },
    { key: 'done', label: '', width: 110, align: 'right', render: done },
  ];
  const filtered = state !== 'open' || Boolean(q);
  const searching = items.length > 8 || filtered;
  const row = (r: Reminder, day: boolean) => ({
    key: r.id, testID: `rem-${r.id}`, title: r.title, right: done(r), onPress: () => setOpenId(r.id),
    sub: [MODULE_LABEL[r.module], r.module === 'project' ? '' : r.recordLabel, project(r), (day ? dayText(r.dueAt) + ' ' : '') + timeText(r.dueAt)].filter(Boolean).join(', ') + late(r),
  });
  const today = items.filter(near);
  const later = items.filter((r) => !near(r));
  const add = <Button title="New Reminder" icon="plus" onPress={() => setAdding(true)} style={phone ? styles.fill : undefined} testID="rem-new" />;

  return (
    <AppScreen title="Reminders" help={phone ? (projectId ? 'Reminders of this project' : 'Reminders of all your projects') : undefined} onBack={back} testID="reminders-screen" footer={phone ? add : undefined}
      right={phone ? undefined : <>{projectId ? null : <Button title="Messages" variant="outline" onPress={() => navigation.navigate('Notifications')} testID="rem-messages" />}{add}</>}>
      {problem && !open ? <ErrorBanner message={problem} testID="rem-problem" /> : null}
      {phone && !searching ? null : <View style={styles.bar}>
        {phone ? null : <View style={styles.grow}><Tabs label="About" options={TABS} value={kind} onChange={setKind} testID="rem-module" /></View>}
        {searching ? <View style={styles.search}><SearchBox label="Search" value={q} onChange={setQ} placeholder="Reminder or number" testID="rem-search" /></View> : null}
        {phone ? null : <Tabs label="Show" value={state} onChange={setState} options={STATES} testID="rem-state" />}
      </View>}
      {!data ? <Skeleton /> : null}
      {data && !items.length ? <EmptyState title="No Reminders Here" body={filtered || kind !== 'all' ? 'Nothing matches this filter.' : 'Make one here, or press Remind Me on any page.'} /> : null}
      {!data ? null : phone ? (
        <>
          {today.length ? <List title={today.some((r) => dayText(r.dueAt) !== 'Today') ? 'Today And Late' : 'Today'} items={today.map((r) => row(r, dayText(r.dueAt) !== 'Today'))} /> : null}
          {later.length ? <List title={state === 'completed' ? 'Done' : 'Coming Up'} items={later.map((r) => row(r, true))} /> : null}
          {messages.length ? <List title="Messages" items={messages.map((m) => ({ key: m.id, title: messageTitle(m), right: dayText(m.createdAt) === 'Today' ? timeText(m.createdAt) : dayText(m.createdAt), onPress: () => go(m.link) }))} /> : null}
          <View style={styles.bar}>
            {projectId ? null : <Button title="All Messages" variant="outline" onPress={() => navigation.navigate('Notifications')} style={styles.fill} testID="rem-messages" />}
            <Button title={state === 'completed' ? 'See To Do' : 'See Done Ones'} variant="outline" onPress={() => setState(state === 'completed' ? 'open' : 'completed')} style={styles.fill} testID={state === 'completed' ? 'rem-state-open' : 'rem-state-completed'} />
          </View>
        </>
      ) : items.length ? <DataTable columns={columns} rows={items} keyOf={(r) => r.id} testID="reminders" rowTestID={(r) => `rem-${r.id}`} onRowPress={(r) => setOpenId(r.id)} compactBelow={0} /> : null}
      {open ? (
        <ReminderDetails r={open} busy={busy !== null} problem={problem} onOpen={open.link ? () => go(open.link) : undefined} onDone={() => void tick(open)} onChanged={() => void load()} onClose={() => { setOpenId(null); setProblem(null); }}
          onDelete={() => void act(`x-${open.id}`, () => reminderApi.remove(open.id))} />
      ) : null}
      {adding ? (
        <Dialog title="Remind Me" help={projectId ? 'This reminder is also shown on the All Projects reminder page.' : 'Choose what to remember and when.'} onClose={() => setAdding(false)} testID="rem-new-window">
          <ReminderForm module={projectId ? 'project' : 'general'} recordId={projectId} choose onSaved={() => { setAdding(false); void load(); }} onCancel={() => setAdding(false)} testID="rem-new-form" />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  grow: { flexGrow: 1 },
  fill: { flex: 1 },
  search: { flexGrow: 1, maxWidth: 260 },
  text: { fontSize: 15, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  red: { color: colors.danger, fontWeight: '600' },
});
