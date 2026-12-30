import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { formatDate } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, Panel, Two } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../api/inventoryApi';
import { ActionPage, b, FigureStrip, TickRow } from '../blocks';
import type { Tool } from '../types';
import { useAction, useData } from '../ui';
import { ToolHistoryPanel } from '../components/ToolHistoryPanel';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectTools'>;
type Row = { id: string; code: string; name: string; person: string; date: string; state: 'here' | 'coming' | 'returned'; tool?: Tool };

const one = (yes: boolean) => (yes ? '1 Nos' : '-');

// The company's tools given to one project. "Return" tells the main store the tool is coming; the store counts it in.
export function ProjectToolsScreen({ navigation, route }: Props) {
  const { projectId } = route.params;
  const fetcher = useCallback(() => inventoryApi.projectTools(projectId), [projectId]);
  const { data, error, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  const row = useRowPage(navigation, route);
  const { user } = useAuth();
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [open, setOpen] = useState<'ask' | 'return' | null>(null);
  const [marked, setMarked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [done, setDone] = useState('');

  const rows: Row[] = [
    ...(data?.tools ?? []).map((t): Row => ({ id: t.id, code: t.code, name: t.name, person: t.holder?.name ?? '', date: t.holder?.issuedAt ?? '', state: t.holder?.returningAt ? 'coming' : 'here', tool: t })),
    ...(data?.returned ?? []).map((r): Row => ({ ...r, state: 'returned' })),
  ];
  const here = rows.filter((r) => r.state === 'here');
  const count = (s: Row['state']) => String(rows.filter((r) => r.state === s).length);
  const show = (what: 'ask' | 'return') => { setProblem(''); setMarked(here.map((r) => r.id)); setOpen(what); };
  const ask = async () => {
    if (note.trim().length < 3) return setProblem('Write which tool you need.');
    if (await run('ask', () => inventoryApi.askForTool(projectId, note.trim()))) { setOpen(null); setNote(''); setDone('The main store got your message.'); }
    return undefined;
  };
  const sendBack = async (tools: Row[]) => {
    const ok = await run(tools.length === 1 ? tools[0].id : 'return', async () => { for (const t of tools) await inventoryApi.sendToolBack(projectId, t.id); });
    if (ok) { setOpen(null); setDone(`The main store knows that ${tools.map((t) => t.name).join(', ')} is coming. It will count the tool when it reaches.`); }
  };
  const action = (r: Row) => (r.state === 'here' ? <Button title="Return" variant="outline" loading={busy === r.id} onPress={() => void sendBack([r])} testID={`tool-back-${r.code}`} />
    : r.state === 'coming' ? <StatusChip label="Returning" tone="warning" testID={`tool-coming-${r.code}`} /> : <StatusChip label="Returned" tone="success" />);
  const columns: Column<Row>[] = [
    { key: 'tool', label: 'Tool', width: 200, render: (r) => <Two title={r.name} sub={[r.code, r.tool?.serviceDue && 'service due'].filter(Boolean).join(', ')} />, csv: (r) => `${r.name}, ${r.code}` },
    { key: 'with', label: 'With', width: 140, render: (r) => r.person || '-' },
    { key: 'since', label: 'Date', width: 110, render: (r) => formatDate(r.date) },
    { key: 'given', label: 'Given', width: 70, align: 'right', render: () => one(true) },
    { key: 'returned', label: 'Returned', width: 80, align: 'right', render: (r) => one(r.state === 'returned') },
    { key: 'coming', label: 'On The Way', width: 90, align: 'right', render: (r) => one(r.state === 'coming') },
    { key: 'here', label: 'At Site', width: 70, align: 'right', render: (r) => one(r.state === 'here'), textStyle: () => ({ fontWeight: '600' }) },
    { key: 'act', label: '', width: 110, align: 'right', noExport: true, render: action },
  ];

  const chosen = rows.find((r) => r.id === row.open);
  if (row.open && chosen) {
    return (
      <ActionPage title={chosen.name} help={chosen.code} onBack={row.hide} testID="project-tools-screen" actions={[]}>
        {problem ? <ErrorBanner message={problem} testID="tools-problem" /> : null}
        {done ? <Text style={b.good} accessibilityLiveRegion="polite" testID="tools-done">{done}</Text> : null}
        <Panel testID="tool-page">
          <Lines items={[
            { label: 'With', value: chosen.person || '-' },
            { label: 'Date', value: formatDate(chosen.date) },
            ...(chosen.tool?.serialNo ? [{ label: 'Serial Number', value: chosen.tool.serialNo }] : []),
          ]} />
          <View style={b.wrap}>{action(chosen)}</View>
        </Panel>
        {/* The history is for the people who may open the store. */}
        {[PERMS.STORE_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE].some((p) => can(user, p)) ? <ToolHistoryPanel id={chosen.id} /> : null}
      </ActionPage>
    );
  }

  return (
    <ActionPage title="Tools In This Project" onBack={() => navigation.navigate('ProjectWorkspace', { id: projectId })} testID="project-tools-screen" actions={[
      { title: 'Ask For A Tool', onPress: () => show('ask'), testID: 'tools-ask' },
      { title: 'Return Tools To Main Store', short: 'Return Tools', icon: 'undo', primary: true, onPress: () => show('return'), disabled: !here.length, testID: 'tools-return' },
    ]}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {problem && !open ? <ErrorBanner message={problem} testID="tools-problem" /> : null}
      {done ? <Text style={b.good} accessibilityLiveRegion="polite" testID="tools-done">{done}</Text> : null}
      {data ? (
        <>
          <FigureStrip testID="tools-counts" items={[
            { label: 'Given To This Project', value: `${rows.length} Nos` }, { label: 'Already Returned', value: `${count('returned')} Nos` },
            { label: 'On The Way Back', value: `${count('coming')} Nos` }, { label: 'Still At Site', value: `${count('here')} Nos`, main: true },
          ]} />
          <DataTable testID="project-tools" columns={columns} rows={rows} keyOf={(r) => `${r.state}-${r.id}`} rowTestID={(r) => `project-tool-${r.code}`} onRowPress={(r) => row.show(r.id)} empty="No tools at this project. Press Ask For A Tool to tell the main store what you need."
            phoneRow={(r) => ({ title: `${r.name}, ${r.code}`, sub: `${r.person ? `With ${r.person}, ` : ''}${formatDate(r.date)}`, right: action(r) })} />
          <Panel title="How Tools Go Back"><Text style={b.text}>Collect the tools at site and press Return. The main store gets a message, counts them when they reach, and only then they leave this list.</Text></Panel>
        </>
      ) : null}
      {open === 'ask' ? (
        <Dialog title="Ask For A Tool" help="Everyone who looks after the main store gets this message." onClose={() => setOpen(null)} testID="tools-ask-dialog" footer={<><Button title="Cancel" variant="outline" onPress={() => setOpen(null)} /><Button title="Send" loading={busy === 'ask'} onPress={() => void ask()} testID="tools-ask-send" /></>}>
          <TextField label="Which Tool Do You Need" value={note} onChangeText={setNote} placeholder="Example: aluminium ladder, 8 ft, for 3 days" maxLength={300} testID="tools-ask-note" />
          {problem ? <ErrorBanner message={problem} testID="tools-ask-problem" /> : null}
        </Dialog>
      ) : null}
      {open === 'return' ? (
        <Dialog title="Return Tools To Main Store" help="Mark the tools that are going back now." onClose={() => setOpen(null)} testID="tools-return-dialog"
          footer={<><Button title="Cancel" variant="outline" onPress={() => setOpen(null)} /><Button title={`Return ${marked.length} Nos`} disabled={!marked.length} loading={busy === 'return'} onPress={() => void sendBack(here.filter((r) => marked.includes(r.id)))} testID="tools-return-save" /></>}>
          {here.map((r) => <TickRow key={r.id} label={`${r.name}, ${r.code}`} on={marked.includes(r.id)} onPress={() => setMarked((m) => (m.includes(r.id) ? m.filter((x) => x !== r.id) : [...m, r.id]))} testID={`tools-mark-${r.code}`} />)}
          {problem ? <ErrorBanner message={problem} /> : null}
        </Dialog>
      ) : null}
    </ActionPage>
  );
}
