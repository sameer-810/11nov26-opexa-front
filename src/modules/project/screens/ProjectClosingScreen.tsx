import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError, cached } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { colors } from '../../../shared/designSystem';
import { brandName, formatNumber, formatShortMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, Panel, Split, Steps, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { progressApi, STEPS, type ProjectStep } from '../../dashboard/components/ProjectProgress';
import { dayText } from '../../reminder/when';
import { handoverApi, type Handover } from '../../service/api/handoverApi';
import { projectApi } from '../api/projectApi';
import { ClosureStockTable } from '../components/ClosureStockTable';
import { ClosureExceptionPanel } from '../components/ClosureExceptionPanel';
import type { ClosureCheck, ProjectWorkspace } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectClosing'>;
type Check = { key: string; label: string; now: string; done: boolean; button?: string; go?: () => void };

const count = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

// Everything to finish before a project closes. Material, tools and open movements stop the closing (or an approved
// request to close with them); the other checks are shown so that nothing is forgotten.
export function ProjectClosingScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const phone = !useWide(600);
  const [c, setC] = useState<ClosureCheck | null>(null);
  const [w, setW] = useState<ProjectWorkspace | null>(null);
  const [step, setStep] = useState<ProjectStep | null>(null);
  const [papers, setPapers] = useState<Handover | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [problem, setProblem] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try { setC(await projectApi.closureCheck(id)); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load'); }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));
  // Only what this person may see: a check whose figures the server does not send is left out.
  useEffect(() => {
    projectApi.workspace(id).then(setW).catch(() => undefined);
    handoverApi.get(id).then(setPapers).catch(() => undefined);
    cached(() => progressApi.list(), (r) => setStep((Array.isArray(r) ? r : []).find((x) => x.id === id) ?? null)).catch(() => undefined);
  }, [id]);
  const back = () => navigation.navigate('ProjectWorkspace', { id });
  if (error) return <AppScreen title="Close Project" onBack={back}><ErrorState message={error} onRetry={load} /></AppScreen>;
  if (!c) return <AppScreen title="Close Project" onBack={back}><ActivityIndicator /></AppScreen>;

  const recorder = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.RECEIVING_RECORD);
  const open = c.project.status !== 'closed';
  const name = brandName(c.project.name);
  const close = async () => {
    setBusy(true); setProblem('');
    try {
      await projectApi.update(id, { status: 'closed' });
      await load();
    } catch (e) {
      setProblem(e instanceof ApiError ? (e.details.length ? `${e.message}: ${e.details.map((d) => d.message).join('; ')}` : e.message) : 'Could not close the project');
    }
    setConfirming(false);
    setBusy(false);
  };
  const go = (key: string) => {
    const [kind, ref] = key.split(':');
    if (kind === 'return') navigation.navigate('ReturnDetail', { id: ref });
    else if (kind === 'lp') navigation.navigate('LocalPurchaseDetail', { id: ref });
    else if (kind === 'lot') navigation.navigate('LotDetail', { projectId: id, lotId: ref });
    else navigation.navigate('ProjectLots', { id });
  };
  const newReturn = (type: 'store' | 'transfer') => () => navigation.navigate('NewReturn', { id, type });

  const { counts } = c;
  const f = w?.finance;
  const tests = w?.testing;
  const toBill = f ? f.revisedContractValue - f.billed : 0;
  const papersReady = papers?.checklist.filter((x) => x.status !== 'pending').length ?? 0;
  const material = [counts.siteStock && `${count(counts.siteStock, 'item')} to return`, counts.custody && `${count(counts.custody, 'item')} with people`, counts.movements && `${count(counts.movements, 'movement')} open`].filter(Boolean).join(', ');
  const checks: Check[] = [
    ...(w ? [{ key: 'work', label: 'Work Fixed', now: `${w.execution.progressPct}% fixed`, done: w.execution.progressPct >= 100 }] : []),
    { key: 'material', label: 'Material Left At Site', now: material || 'Nothing left', done: !material, button: counts.siteStock && recorder && open ? 'Return' : undefined, go: newReturn('store') },
    { key: 'tools', label: 'Tools At Site', now: counts.tools ? (counts.tools === 1 ? c.tools[0]?.name ?? '1 tool' : count(counts.tools, 'tool')) : 'Nothing left', done: !counts.tools, button: 'Return', go: () => navigation.navigate('ProjectTools', { projectId: id }) },
    ...(tests ? [{ key: 'testing', label: 'Testing', now: tests.count ? (tests.passed === tests.count ? `All ${count(tests.count, 'test')} passed` : `${tests.passed} of ${tests.count} tests passed`) : 'No tests yet', done: tests.count > 0 && tests.passed === tests.count, button: 'Open', go: () => navigation.navigate('ProjectCommissioning', { id }) }] : []),
    ...(f ? [
      { key: 'bill', label: 'Final Bill', now: toBill > 1 ? `${formatShortMoney(toBill)} still to bill` : 'All billed', done: f.billed > 0 && toBill <= 1, button: 'Open', go: () => navigation.navigate('ProjectBilling', { id }) },
      { key: 'money', label: 'Money From Client', now: f.outstanding > 1 ? `${formatShortMoney(f.outstanding)} to come` : f.billed > 0 ? 'All received' : 'Nothing billed yet', done: f.billed > 0 && f.outstanding <= 1 },
    ] : []),
    ...(papers === undefined ? [] : [{ key: 'papers', label: 'Handover Papers', now: papers ? `${papersReady} of ${papers.checklist.length} ready` : 'Not started', done: papers?.status === 'accepted', button: 'Open', go: () => navigation.navigate('HandoverAmc', { id }) }]),
  ];
  const doneCount = checks.filter((x) => x.done).length;
  const allDone = doneCount === checks.length;
  const action = (x: Check) => (x.done ? <StatusChip label="Done" tone="success" />
    : x.button ? <Button title={x.button} variant="outline" onPress={() => x.go?.()} testID={`closing-go-${x.key}`} style={styles.button} />
      : <Text style={styles.notDone}>Not Done</Text>);
  const columns: Column<Check>[] = [
    { key: 'label', label: 'Check', width: 220, render: (x) => <Text style={styles.b}>{x.label}</Text> },
    { key: 'now', label: 'Now', width: 240, render: (x) => x.now },
    { key: 'do', label: '', width: 150, render: action },
  ];
  const at = STEPS.findIndex((x) => x.key === step?.step);
  const closeButton = open && c.mayClose ? <Button title="Close Project" variant={c.canClose && allDone ? 'primary' : 'outline'} disabled={!c.canClose} onPress={() => setConfirming(true)} style={phone ? styles.fill : undefined} testID="closing-close" /> : undefined;
  const summary = !open ? 'This project is closed.' : c.clean ? 'You can close the project when every check is done.'
    : c.exceptionCovers ? 'It is approved to close with the material that is left.' : 'Return or move the material and tools first. Then the project can be closed.';

  return (
    <AppScreen title={`Close ${name}`} onBack={back} right={phone ? undefined : closeButton} footer={phone ? closeButton : undefined} testID="project-closing-screen">
      {problem ? <ErrorBanner message={problem} testID="closing-problem" /> : null}
      <Split
        main={<DataTable columns={columns} rows={checks} keyOf={(x) => x.key} testID="closing-checks" compactBelow={600} phoneRow={(x) => ({ title: x.label, sub: x.now, right: action(x) })} />}
        side={(
          <Panel title={open ? `${doneCount} Of ${checks.length} Done` : 'Project Closed'} testID="closing-summary">
            {at >= 0 && open ? <Steps items={STEPS.map((x, i) => ({ label: x.label, state: i < at ? 'done' : i === at ? 'now' : 'later', right: x.key === 'site' && i <= at ? `${step?.fixedPct}%` : i < at ? 'Done' : i === at ? 'Now' : undefined }))} /> : null}
            <Text style={styles.text}>{summary}</Text>
          </Panel>
        )}
      />
      {c.sites.length ? (
        <Panel title="Material Left At Site" flush>
          <ClosureStockTable rows={c.sites} canAct={open && recorder} onReturn={newReturn('store')} onTransfer={newReturn('transfer')} />
        </Panel>
      ) : null}
      {c.custody.length ? (
        <Panel title="Material With People" testID="closing-custody" right={<Button title="Open Store" variant="outline" onPress={() => navigation.navigate('ProjectStore', { projectId: id })} testID="closing-custody-open" />}>
          <Lines items={c.custody.map((x) => ({ label: x.name, sub: `${x.number}, with ${x.holder}`, value: `${formatNumber(x.qty)} ${x.unit}` }))} />
        </Panel>
      ) : null}
      {c.tools.length ? (
        <Panel title="Tools At Site" testID="closing-tools" right={<Button title="Open Tools" variant="outline" onPress={() => navigation.navigate('ProjectTools', { projectId: id })} testID="closing-tools-open" />}>
          <Lines items={c.tools.map((t) => ({ label: t.name, sub: [t.code, t.since && `since ${dayText(t.since)}`, t.home && `goes back to ${t.home}`].filter(Boolean).join(', '), value: t.holder }))} />
        </Panel>
      ) : null}
      {c.movements.length ? (
        <Panel title="Movements To Finish" testID="closing-movements">
          <Lines items={c.movements.map((m) => ({ label: m.text, value: <Button title="Open" variant="outline" onPress={() => go(m.key)} testID={`closing-open-${m.number}`} /> }))} />
        </Panel>
      ) : null}
      {open && (!c.clean || c.exception) ? <ClosureExceptionPanel check={c} onDone={() => void load()} /> : null}
      {confirming ? (
        <Dialog title={`Close ${name}?`} onClose={() => setConfirming(false)} testID="closing-confirm"
          help={`${allDone ? '' : `${count(checks.length - doneCount, 'check')} not done yet. `}After closing, no material can be received, used or moved on this project.`}
          footer={<><Button title="Cancel" variant="outline" onPress={() => setConfirming(false)} /><Button title="Yes, Close Project" onPress={() => void close()} loading={busy} testID="closing-confirm-yes" /></>}
        >{null}</Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  button: { minWidth: 110 },
  text: { fontSize: 15, lineHeight: 22, color: colors.text, marginTop: 14 },
  b: { fontSize: 15, fontWeight: '600', color: colors.text },
  notDone: { fontSize: 15, fontWeight: '600', color: colors.danger },
});
