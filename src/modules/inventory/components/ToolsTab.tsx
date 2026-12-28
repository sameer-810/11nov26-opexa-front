import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { formatDate } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { SearchBox, Tabs, Two } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { projectApi } from '../../project/api/projectApi';
import { inventoryApi } from '../api/inventoryApi';
import { ActionPage, b } from '../blocks';
import type { Tool } from '../types';
import { useAction, useData } from '../ui';
import { ToolActionForm, type ToolMode } from './ToolActionForm';
import { ToolHistoryPanel } from './ToolHistoryPanel';

const VIEWS = [{ value: '', label: 'All Tools' }, { value: 'service', label: 'Service Due' }];
type Action = { mode: ToolMode; title: string };
// What can be done with a tool in each state; the first one is the button in the list.
const ACTIONS: Record<Tool['status'], Action[]> = {
  available: [{ mode: 'issue', title: 'Give Out' }, { mode: 'repair', title: 'Send For Repair' }, { mode: 'service', title: 'Service Done' }, { mode: 'damaged', title: 'Broken' }, { mode: 'missing', title: 'Lost' }],
  issued: [{ mode: 'return', title: 'Got Back' }, { mode: 'missing', title: 'Lost' }],
  in_repair: [{ mode: 'repaired', title: 'Got Back' }],
  missing: [],
  scrapped: [],
};
const actionsOf = (t: Tool) => ACTIONS[t.status]
  .filter((a) => !(a.mode === 'issue' && t.condition === 'damaged')) // a broken tool is repaired before it is given again
  .map((a) => (a.mode === 'return' && t.holder?.returningAt ? { ...a, title: 'Count It' } : a));
const CONDITION: Record<string, string> = { fair: 'Fair', needs_repair: 'Needs repair', damaged: 'Broken' };
const STATE = {
  available: ['Free', 'success'], issued: ['At Site', 'info'], in_repair: ['In Repair', 'warning'], missing: ['Lost', 'danger'], scrapped: ['Scrapped', 'danger'],
} as const;

const Status = ({ t }: { t: Tool }) => {
  const [label, tone] = t.holder?.returningAt ? (['Returning', 'warning'] as const) : STATE[t.status];
  return <StatusChip label={label} tone={tone} testID={`tool-status-${t.code}`} />;
};

// Every company tool: where it is, who has it, and when it needs service.
export function ToolsTab({ onBack }: { onBack: () => void }) {
  const [view, setView] = useState('');
  const [q, setQ] = useState('');
  const fetcher = useCallback(async () => {
    const [tools, projects] = await Promise.all([inventoryApi.tools(view === 'service' ? { due: 'service' } : {}), projectApi.list().catch(() => [])]);
    return { tools, projects };
  }, [view]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [serial, setSerial] = useState('');
  const [open, setOpen] = useState<{ id: string; mode?: ToolMode } | null>(null);
  const tool = data?.tools.find((t) => t.id === open?.id);

  const show = (next: typeof open) => { setProblem(''); setOpen(next); };
  const project = (t: Tool) => data?.projects.find((p) => p.id === t.holder?.projectId)?.name;
  const where = (t: Tool) => project(t) ?? { available: 'Main Store', issued: 'Outside', in_repair: 'Repair shop', missing: 'Not known', scrapped: '-' }[t.status];
  const service = (t: Tool) => (t.nextServiceDue ? <Text style={t.serviceDue ? b.bad : b.text} testID={t.serviceDue ? `tool-due-${t.code}` : undefined}>{t.serviceDue ? 'Due ' : ''}{formatDate(t.nextServiceDue)}</Text> : 'None');
  const add = async () => { if (await run('add', () => inventoryApi.createTool({ name, serialNo: serial || undefined }))) { setAdding(false); setName(''); setSerial(''); } };
  const found = (t: Tool) => <Button title="Found" variant="outline" onPress={() => void run(`f-${t.id}`, () => inventoryApi.toolStatus(t.id, 'found', 'Found'))} testID={`tool-found-${t.code}`} />;
  const main = (t: Tool) => {
    if (t.status === 'missing') return found(t);
    const a = actionsOf(t)[0];
    return a ? <Button title={a.title} variant="outline" onPress={() => show({ id: t.id, mode: a.mode })} testID={`tool-${a.mode}-${t.code}`} /> : null;
  };
  const code = (t: Tool) => [t.code, t.serialNo, CONDITION[t.condition]].filter(Boolean).join(', ');
  const columns: Column<Tool>[] = [
    { key: 'tool', label: 'Tool', width: 220, render: (t) => <Two title={t.name} sub={code(t)} />, search: (t) => `${t.name} ${t.code} ${t.serialNo}`, csv: (t) => `${t.name}, ${code(t)}`, sort: (t) => t.name },
    { key: 'where', label: 'Where', width: 180, render: where, search: where, sort: where },
    { key: 'with', label: 'With', width: 150, render: (t) => (t.holder ? <Two title={t.holder.name} sub={t.holder.expectedReturn ? `${t.holder.overdue ? 'Late, was due' : 'Back by'} ${formatDate(t.holder.expectedReturn)}` : `Since ${formatDate(t.holder.issuedAt)}`} /> : '-'), search: (t) => t.holder?.name, csv: (t) => t.holder?.name },
    { key: 'service', label: 'Next Service', width: 130, render: service, sort: (t) => t.nextServiceDue, csv: (t) => (t.nextServiceDue ? formatDate(t.nextServiceDue) : '') },
    { key: 'status', label: 'Status', width: 110, render: (t) => <Status t={t} />, csv: (t) => STATE[t.status][0] },
    { key: 'act', label: '', width: 150, align: 'right', noExport: true, render: main },
  ];

  return (
    <ActionPage title="Tools" help="Every company tool: which project has it, who has it, and when it needs service." onBack={onBack} testID="store-screen"
      links={<Tabs label="Which tools" options={VIEWS} value={view} onChange={setView} testID="tools-view" />}
      actions={[{ title: 'Add Tool', icon: 'plus', primary: true, onPress: () => { setProblem(''); setAdding(true); }, testID: 'tools-new' }]}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {problem && !adding && !open ? <ErrorBanner message={problem} testID="tools-problem" /> : null}
      {(data?.tools.length ?? 0) > 8 ? <SearchBox label="Search a tool" value={q} onChange={setQ} testID="tools-search" /> : null}
      {data ? (
        <DataTable testID="tools-tab" columns={columns} rows={data.tools} keyOf={(t) => t.id} search={q} onRowPress={(t) => show({ id: t.id })} rowTestID={(t) => `tool-${t.code}`} exportName="Tools"
          empty={view ? 'No tool needs service now.' : 'No tools yet. Press Add Tool.'}
          phoneRow={(t) => ({ title: t.name, sub: [where(t), t.holder?.name, t.serviceDue ? 'service due' : ''].filter(Boolean).join(', '), right: <Status t={t} />, extra: main(t) })} />
      ) : null}
      {adding ? (
        <Dialog title="Add Tool" onClose={() => setAdding(false)} testID="tools-add-dialog" footer={<><Button title="Cancel" variant="outline" onPress={() => setAdding(false)} /><Button title="Add Tool" onPress={() => void add()} loading={busy === 'add'} testID="tool-add" /></>}>
          <TextField label="Tool Name" value={name} onChangeText={setName} placeholder="Example: Hilti drill" testID="tool-name" />
          <TextField label="Serial Number" value={serial} onChangeText={setSerial} placeholder="Written on the tool" testID="tool-serial" />
          {problem ? <ErrorBanner message={problem} testID="tools-problem" /> : null}
        </Dialog>
      ) : null}
      {tool && open?.mode ? <ToolActionForm tool={tool} mode={open.mode} projects={(data?.projects ?? []).filter((p) => p.status !== 'closed').map((p) => ({ value: p.id, label: p.name }))} busy={busy} problem={problem} run={run} setProblem={setProblem} onClose={() => show(null)} /> : null}
      {tool && open && !open.mode ? (
        <Dialog title={tool.name} help={code(tool)} width={640} onClose={() => show(null)} testID="tool-dialog" footer={<Button title="Close" variant="outline" onPress={() => show(null)} testID="tool-close" />}>
          {tool.holder ? <Text style={b.text}>With {tool.holder.name}, {where(tool)}, since {formatDate(tool.holder.issuedAt)}{tool.holder.conditionAtIssue ? `, given ${(CONDITION[tool.holder.conditionAtIssue] ?? 'Good').toLowerCase()}` : ''}</Text> : null}
          <View style={b.wrap}>{actionsOf(tool).map((a) => <Button key={a.mode} title={a.title} variant="outline" onPress={() => show({ id: tool.id, mode: a.mode })} testID={`tool-do-${a.mode}`} />)}</View>
          <ToolHistoryPanel id={tool.id} />
        </Dialog>
      ) : null}
    </ActionPage>
  );
}
