import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { ApiError } from '../../shared/api/apiClient';
import { spacing } from '../../shared/designSystem';
import { formatDate } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { s, useData } from '../inventory/ui';
import { commissioningApi, TEST_LABEL, TEST_TYPES, type CommissioningTest, type TestInput, type TestList, type TestResult, type TestType } from './commissioningApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectCommissioning'>;
const TONE: Record<TestResult, 'neutral' | 'success' | 'danger'> = { pending: 'neutral', passed: 'success', failed: 'danger' };
const RESULT_LABEL: Record<TestResult, string> = { pending: 'Pending', passed: 'Passed', failed: 'Failed' };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

function TestForm({ initial, onSave, onRemove, onCancel }: { initial?: CommissioningTest; onSave: (input: TestInput) => Promise<void>; onRemove?: () => Promise<void>; onCancel: () => void }) {
  const [f, setF] = useState<TestInput>({
    system: initial?.system ?? '', testType: initial?.testType ?? 'pressure', testDate: initial?.testDate ?? today(), result: initial?.result ?? 'pending',
    readings: initial?.readings ?? '', witnessedBy: initial?.witnessedBy ?? '', remarks: initial?.remarks ?? '',
  });
  const [errors, setErrors] = useState<{ system?: string; testDate?: string }>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');
  const set = <K extends keyof TestInput>(k: K) => (v: string) => setF((x) => ({ ...x, [k]: v as TestInput[K] }));
  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setProblem('');
    try { await fn(); } catch (e) { setProblem(e instanceof ApiError ? e.message : 'Something went wrong'); setBusy(''); }
  };
  const save = () => {
    const found = { ...(f.system.trim().length < 2 ? { system: 'Enter the system or equipment' } : {}), ...(DAY.test(f.testDate.trim()) ? {} : { testDate: 'Use YYYY-MM-DD' }) };
    setErrors(found);
    if (Object.keys(found).length) return;
    void run('save', () => onSave({ ...f, system: f.system.trim(), testDate: f.testDate.trim(), readings: f.readings.trim(), witnessedBy: f.witnessedBy.trim(), remarks: f.remarks.trim() }));
  };
  return (
    <View style={s.form} testID="tc-form">
      {problem ? <ErrorBanner message={problem} testID="tc-problem" /> : null}
      <View style={styles.row}>
        <View style={styles.cell}><TextField label="System or equipment" value={f.system} onChangeText={set('system')} error={errors.system} placeholder="e.g. AHU-1 first floor" testID="tc-system" /></View>
        <View style={styles.cell}><TextField label="Test date (YYYY-MM-DD)" value={f.testDate} onChangeText={set('testDate')} error={errors.testDate} testID="tc-date" /></View>
      </View>
      <ChoiceChips label="Test" value={f.testType} onChange={set('testType')} options={TEST_TYPES.map((t: TestType) => ({ value: t, label: TEST_LABEL[t] }))} testID="tc-type" />
      <ChoiceChips label="Result" value={f.result} onChange={set('result')} options={(['pending', 'passed', 'failed'] as const).map((r) => ({ value: r, label: RESULT_LABEL[r] }))} testID="tc-result" />
      <TextField label="Readings" value={f.readings} onChangeText={set('readings')} multiline placeholder="Pressure held, airflow measured, amps…" testID="tc-readings" />
      <TextField label="Witnessed by (client / consultant)" value={f.witnessedBy} onChangeText={set('witnessedBy')} testID="tc-witness" />
      <TextField label="Remarks" value={f.remarks} onChangeText={set('remarks')} multiline testID="tc-remarks" />
      <View style={styles.row}>
        <Button title="Save" onPress={save} loading={busy === 'save'} testID="tc-save" />
        <Button title="Cancel" variant="ghost" onPress={onCancel} testID="tc-cancel" />
        {onRemove ? <Button title="Remove" variant="outline" onPress={() => void run('remove', onRemove)} loading={busy === 'remove'} testID="tc-remove" /> : null}
      </View>
    </View>
  );
}

// Testing and commissioning of one project: each test of each system, its result and who witnessed it.
export function CommissioningScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { data, error, reload } = useData(useCallback(() => commissioningApi.list(id), [id]));
  const [list, setList] = useState<TestList | null>(null);
  const [editing, setEditing] = useState<CommissioningTest | 'new' | null>(null);
  useEffect(() => { if (data) setList(data); }, [data]);

  const back = () => navigation.navigate('ProjectWorkspace', { id });
  if (error) return <AppScreen title="Testing and commissioning" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!list) return <AppScreen title="Testing and commissioning" onBack={back}><ActivityIndicator /></AppScreen>;
  const saved = (next: TestList) => { setList(next); setEditing(null); };
  const { summary } = list;

  return (
    <AppScreen title="Testing and commissioning" onBack={back} testID="commissioning-screen"
      right={list.canEdit && !editing ? <Button title="Add test" onPress={() => setEditing('new')} testID="tc-add" /> : null}>
      <Text style={s.title} testID="tc-summary">{summary.count} tests · {summary.passed} passed · {summary.failed} failed · {summary.pending} pending</Text>
      {editing ? (
        <TestForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? undefined : editing} onCancel={() => setEditing(null)}
          onSave={async (input) => saved(editing === 'new' ? await commissioningApi.add(id, input) : await commissioningApi.update(id, editing.id, input))}
          onRemove={editing === 'new' ? undefined : async () => saved(await commissioningApi.remove(id, editing.id))} />
      ) : null}
      {list.tests.length === 0 ? (
        <EmptyState title="No tests recorded yet" body={list.canEdit ? 'Add each pressure, leak, airflow and performance test as it is done on site.' : 'The site team has not recorded any test yet.'} />
      ) : (
        <View style={s.list}>
          {list.tests.map((t) => (
            <Pressable key={t.id} disabled={!list.canEdit} onPress={() => setEditing(t)} style={s.card} testID={`tc-row-${t.id}`} accessibilityRole={list.canEdit ? 'button' : undefined}>
              <View style={s.row}>
                <Text style={s.title}>{t.system}</Text>
                <StatusChip label={RESULT_LABEL[t.result]} tone={TONE[t.result]} />
              </View>
              <Text style={s.muted}>{TEST_LABEL[t.testType]} · {formatDate(t.testDate)}{t.testedBy ? ` · ${t.testedBy.name}` : ''}{t.witnessedBy ? ` · witnessed by ${t.witnessedBy}` : ''}</Text>
              {t.readings ? <Text style={s.muted}>{t.readings}</Text> : null}
              {t.remarks ? <Text style={s.muted}>{t.remarks}</Text> : null}
            </Pressable>
          ))}
        </View>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'flex-start' },
  cell: { flexGrow: 1, flexBasis: 200 },
});
