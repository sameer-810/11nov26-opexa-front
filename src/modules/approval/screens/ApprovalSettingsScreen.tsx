import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Two, useWide } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { brandName } from '../../../shared/format';
import { projectApi } from '../../project/api/projectApi';
import { approvalApi, TRANSACTION_TYPES, type Person, type Workflow, type WorkflowInput } from '../api/approvalApi';
import { WorkflowForm } from '../components/WorkflowForm';
import { rupees, typeName } from '../words';
import { roleName } from '../components/ApprovalHistory';

type Props = NativeStackScreenProps<RootStackParamList, 'ApprovalSettings'>;
type Data = { workflows: Workflow[]; people: Person[]; projects: { id: string; code: string; name: string }[] };

// The low default row covers everything below the high row's threshold.
const band = (w: Workflow, all: Workflow[]) => {
  const high = w.defaultKey === 'low' ? all.find((x) => x.defaultKey === 'high' && x.transactionType === w.transactionType) : undefined;
  return high ? `Below ${rupees(high.minAmount)}` : plainBand(w);
};
const plainBand = (w: Workflow) => (w.maxAmount != null ? `${rupees(w.minAmount)} to ${rupees(w.maxAmount)}` : w.minAmount > 0 ? `${rupees(w.minAmount)} or more` : 'Any amount');
// The names of the first settings only repeat their amount or type ("Default chain: below ₹1,00,000").
const nameOf = (w: Workflow) => (w.isDefault ? w.name.replace(/^Default chain:? ?/, '').replace(/.*₹.*/, '').replace(/^./, (c) => c.toUpperCase()) : w.name);
const asInput = (w: Workflow, isActive: boolean): WorkflowInput => ({
  name: w.name, transactionType: w.transactionType, projectId: w.projectId, departmentId: w.departmentId, minAmount: w.minAmount, maxAmount: w.maxAmount, isActive,
  levels: w.levels.map((l) => (l.approverUserId ? { sequence: l.sequence, approverUserId: l.approverUserId } : { sequence: l.sequence, approverRole: l.approverRole ?? '' })),
});

// What needs approval, from which amount and by which levels: add, change, switch off, or go back to the first settings.
export function ApprovalSettingsScreen({ navigation }: Props) {
  const phone = !useWide(600);
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Workflow | 'new' | null>(null);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [workflows, people, projects] = await Promise.all([approvalApi.workflows(), approvalApi.people(), projectApi.list()]);
      setData({ workflows, people, projects });
    } catch (e) { setLoadError(e instanceof ApiError ? e.message : 'Could not load approval settings'); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setError(''); setBusy(key);
    try { await fn(); await load(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Try again'); } finally { setBusy(''); }
  };
  const save = async (input: WorkflowInput) => {
    await approvalApi.saveWorkflow(input, editing && editing !== 'new' ? editing.id : undefined);
    setEditing(null);
    await load();
  };
  const who = (w: Workflow) => w.levels.map((l) => (l.approverUserId ? data?.people.find((p) => p.id === l.approverUserId)?.name ?? 'Person' : roleName(l.approverRole))).join(' → ');

  const back = () => navigation.navigate('Approvals');
  if (loadError) return <AppScreen title="Approval Settings" onBack={back}><ErrorState message={loadError} onRetry={load} /></AppScreen>;
  if (!data) return <AppScreen title="Approval Settings" onBack={back}><ActivityIndicator /></AppScreen>;

  const where = (w: Workflow) => [w.projectId ? brandName(data.projects.find((p) => p.id === w.projectId)?.name ?? '') : 'All projects', w.department].filter(Boolean).join(', ');
  const onOff = (w: Workflow) => <StatusChip label={w.isActive ? 'On' : 'Off'} tone={w.isActive ? 'success' : 'neutral'} />;
  const actions = (w: Workflow) => (
    <View style={styles.row}>
      <Button title="Edit" variant="outline" onPress={() => setEditing(w)} testID={`edit-workflow-${w.id}`} />
      {w.isDefault ? null : <Button title={w.isActive ? 'Switch Off' : 'Switch On'} variant="outline" onPress={() => run(w.id, () => approvalApi.saveWorkflow(asInput(w, !w.isActive), w.id))} loading={busy === w.id} testID={`toggle-workflow-${w.id}`} />}
    </View>
  );
  const levels = (w: Workflow) => <Text style={styles.text} testID={`workflow-levels-${w.id}`}>{who(w)}</Text>;
  const columns: Column<Workflow>[] = [
    { key: 'type', label: 'For', width: 190, render: (w) => <Two title={typeName(w.transactionType)} sub={nameOf(w)} /> },
    { key: 'amount', label: 'Amount', width: 170, render: (w) => band(w, data.workflows) },
    { key: 'where', label: 'Project', width: 140, render: where },
    { key: 'levels', label: 'Levels', width: 280, render: levels },
    { key: 'on', label: '', width: 60, render: onOff },
    { key: 'do', label: '', width: 200, render: actions },
  ];
  const rows = TRANSACTION_TYPES.flatMap((t) => data.workflows.filter((w) => w.transactionType === t));
  const buttons = (
    <>
      <Button title="Use First Settings" variant="outline" onPress={() => run('restore', approvalApi.restoreDefault)} loading={busy === 'restore'} style={phone ? styles.fill : undefined} testID="restore-default" />
      <Button title="New Rule" icon="plus" onPress={() => setEditing('new')} style={phone ? styles.fill : undefined} testID="new-workflow" />
    </>
  );

  return (
    <AppScreen title="Approval Settings" onBack={back} right={phone || editing ? undefined : buttons} footer={phone && !editing ? buttons : undefined} testID="approval-settings-screen">
      {error ? <ErrorBanner message={error} testID="settings-error" /> : null}
      {editing ? (
        <WorkflowForm key={editing === 'new' ? 'new' : editing.id} workflow={editing === 'new' ? null : editing} people={data.people} projects={data.projects} onSave={save} onCancel={() => setEditing(null)} />
      ) : null}
      {rows.length ? (
        <DataTable columns={columns} rows={rows} keyOf={(w) => w.id} testID="workflows" rowTestID={(w) => `workflow-${w.id}`} compactBelow={600}
          phoneRow={(w) => ({ title: typeName(w.transactionType), sub: [nameOf(w), band(w, data.workflows), where(w)].filter(Boolean).join(', '), right: onOff(w), extra: <>{levels(w)}{actions(w)}</> })} />
      ) : <EmptyState title="No Rules Yet" body="Material requests use the first settings until you make a rule." testID="no-workflows" />}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
});
