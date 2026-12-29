import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { formatDate, todayLocal } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Panel, Split, Steps, useWide, type Step } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { ActionPage, b, DateBox, SideForm } from '../inventory/blocks';
import { PhotoBox } from '../documents/PhotoBox';
import { useAction, useData } from '../inventory/ui';
import { commissioningApi, TEST_LABEL, TEST_TYPES, type CommissioningTest, type TestInput, type TestList, type TestResult } from './commissioningApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectCommissioning'>;
const RESULT: Record<TestResult, { label: string; tone: 'info' | 'success' | 'danger' }> = { pending: { label: 'Not Started', tone: 'info' }, passed: { label: 'Passed', tone: 'success' }, failed: { label: 'Test Again', tone: 'danger' } };
const same = (a: CommissioningTest, x: CommissioningTest) => a.testType === x.testType && a.system.trim().toLowerCase() === x.system.trim().toLowerCase();
type Editing = { test?: CommissioningTest; again?: boolean };

// Every test of this system, oldest first, then the client's signature.
function stepsOf(t: CommissioningTest, tests: CommissioningTest[]): Step[] {
  const all = tests.filter((x) => same(t, x)).sort((a, x) => a.testDate.localeCompare(x.testDate) || a.updatedAt.localeCompare(x.updatedAt));
  const last = all[all.length - 1];
  const steps: Step[] = all.map((x, n) => ({ state: x.result === 'pending' ? 'now' : 'done', label: n ? 'Test Again' : 'First Test', sub: [formatDate(x.testDate), x.readings].filter(Boolean).join(', '), right: x.result === 'pending' ? 'Now' : x.result === 'passed' ? 'Passed' : 'Failed' }));
  if (last.result === 'failed') steps.push({ state: 'now', label: 'Test Again', sub: 'After the repair', right: 'Now' });
  return [...steps, { state: last.result !== 'passed' ? 'later' : last.witnessedBy ? 'done' : 'now', label: 'Client Signs', sub: last.witnessedBy || undefined }];
}

export function CommissioningScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const wide = useWide(1000);
  const { data, error, reload } = useData(useCallback(() => commissioningApi.list(id), [id]));
  const [list, setList] = useState<TestList | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  useEffect(() => { if (data) setList(data); }, [data]);

  const back = () => navigation.navigate('ProjectWorkspace', { id });
  if (!list) return <AppScreen title="Testing" onBack={back}>{error ? <ErrorState message={error} onRetry={reload} /> : <ActivityIndicator />}</AppScreen>;

  const { tests, canEdit } = list;
  // On a computer one test is always open: the one to repeat first.
  const open: Editing | null = editing ?? (wide && tests.length ? { test: tests.find((t) => t.result === 'failed') ?? tests[0] } : null);
  const t = open?.test;
  const saved = (next: TestList) => { setList(next); setEditing(null); };
  const close = () => setEditing(null);
  const steps = t ? <Steps items={stepsOf(t, tests)} testID="tc-steps" /> : null;
  const side = !open ? null : canEdit
    ? <TestForm key={`${t?.id ?? 'new'}${open.again ? 'again' : ''}`} page={!wide} projectId={id} editing={open} steps={steps} onSaved={saved} onAgain={() => setEditing({ test: t, again: true })} onClose={close} canCancel={Boolean(editing)} />
    : <Panel title={t?.system} testID="tc-side">{steps}{t?.remarks ? <Text style={b.text}>{t.remarks}</Text> : null}</Panel>;
  if (side && canEdit && !wide) return side;
  const sideOnly = !wide && Boolean(side);
  const columns: Column<CommissioningTest>[] = [
    { key: 'system', label: 'System', width: 230, render: (x) => x.system, sort: (x) => x.system },
    { key: 'test', label: 'Test', width: 160, render: (x) => TEST_LABEL[x.testType], sort: (x) => TEST_LABEL[x.testType] },
    { key: 'reading', label: 'Reading', width: 190, render: (x) => x.readings || 'Not yet' },
    { key: 'result', label: 'Result', width: 120, render: (x) => <StatusChip {...RESULT[x.result]} />, sort: (x) => x.result, csv: (x) => RESULT[x.result].label },
  ];
  return (
    <ActionPage title="Testing" onBack={sideOnly ? close : back} testID="commissioning-screen" actions={canEdit && !sideOnly ? [{ title: 'Add Test', icon: 'plus', primary: !wide, onPress: () => setEditing({}), testID: 'tc-add' }] : []}>
      {sideOnly ? side : (
        <Split side={side} main={(
          <DataTable testID="tc-table" columns={columns} rows={tests} keyOf={(x) => x.id} rowTestID={(x) => `tc-row-${x.id}`} onRowPress={(x) => setEditing({ test: x })} rowStyle={(x) => (wide && x.id === t?.id ? b.on : undefined)} empty={canEdit ? 'No test is written yet. Use Add Test to write the first one.' : 'No test is written yet.'}
            phoneRow={(x) => ({ title: x.system, sub: `${TEST_LABEL[x.testType]}, ${x.readings || formatDate(x.testDate)}`, right: <StatusChip {...RESULT[x.result]} /> })} />
        )} />
      )}
    </ActionPage>
  );
}

function TestForm({ page, projectId, editing: { test, again }, steps, onSaved, onAgain, onClose, canCancel }: { page: boolean; projectId: string; editing: Editing; steps: ReactNode; onSaved: (l: TestList) => void; onAgain: () => void; onClose: () => void; canCancel: boolean }) {
  const was = again ? undefined : test;
  const [f, setF] = useState<TestInput>({ system: test?.system ?? '', testType: test?.testType ?? 'pressure', testDate: was?.testDate ?? todayLocal(), result: was?.result ?? (again ? 'passed' : 'pending'), readings: was?.readings ?? '', witnessedBy: was?.witnessedBy ?? '', remarks: was?.remarks ?? '' });
  const { busy, problem, run, setProblem } = useAction(() => undefined);
  const set = <K extends keyof TestInput>(k: K) => (v: string) => setF((x) => ({ ...x, [k]: v as TestInput[K] }));
  const save = () => {
    const body = { ...f, system: f.system.trim(), readings: f.readings.trim(), witnessedBy: f.witnessedBy.trim(), remarks: f.remarks.trim() };
    if (body.system.length < 2) return setProblem('Write the pipe or machine that is tested');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.testDate)) return setProblem('Choose the date');
    return run('save', async () => onSaved(was ? await commissioningApi.update(projectId, was.id, body) : await commissioningApi.add(projectId, body)));
  };
  return (
    <SideForm page={page} title={page ? 'Testing' : 'Add Test'} panelTitle={test?.system ?? 'Add Test'} onBack={onClose} testID="commissioning-screen" formID="tc-side" actions={[
      ...(canCancel ? [{ title: 'Cancel', onPress: onClose, testID: 'tc-cancel' }] : []), { title: 'Save Result', primary: true, onPress: () => void save(), loading: busy === 'save', testID: 'tc-save' },
    ]}>
      {steps}
      {test ? null : <TextField label="Pipe Or Machine" value={f.system} onChangeText={set('system')} placeholder="Example: Copper Line, First Floor" testID="tc-system" />}
      {test ? null : <SelectField label="Test" value={f.testType} onChange={set('testType')} options={TEST_TYPES.map((x) => ({ value: x, label: TEST_LABEL[x] }))} testID="tc-type" />}
      <TextField label="Reading" value={f.readings} onChangeText={set('readings')} multiline placeholder="Example: 550 psi, same after 24 hours" testID="tc-readings" />
      <ChoiceChips label="Result" value={f.result} onChange={set('result')} options={[{ value: 'passed', label: 'Passed' }, { value: 'failed', label: 'Failed' }, { value: 'pending', label: 'Not Started' }]} testID="tc-result" />
      <DateBox label="Date" value={f.testDate} onChange={set('testDate')} testID="tc-date" />
      <TextField label="Client’s Person Who Saw It" value={f.witnessedBy} onChangeText={set('witnessedBy')} placeholder="Optional" testID="tc-witness" />
      <TextField label="Note" value={f.remarks} onChangeText={set('remarks')} placeholder="Optional" testID="tc-remarks" />
      {was ? <PhotoBox of={{ projectId, type: 'test', id: was.id, label: `Test of ${was.system}` }} testID="tc-photos" /> : null}
      {problem ? <ErrorBanner message={problem} testID="tc-problem" /> : null}
      {was?.result === 'failed' ? <Button title="Test Again" variant="outline" onPress={onAgain} testID="tc-again" /> : null}
      {was ? <Button title="Remove Test" variant="ghost" onPress={() => void run('remove', async () => onSaved(await commissioningApi.remove(projectId, was.id)))} loading={busy === 'remove'} testID="tc-remove" /> : null}
    </SideForm>
  );
}
