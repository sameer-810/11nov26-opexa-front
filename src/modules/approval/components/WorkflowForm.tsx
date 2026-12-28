import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid, Panel } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { colors } from '../../../shared/designSystem';
import { brandName, parseNumber } from '../../../shared/format';
import { DepartmentPicker } from '../../department/DepartmentPicker';
import { TRANSACTION_TYPES, type Person, type TransactionType, type Workflow, type WorkflowInput } from '../api/approvalApi';
import { typeName } from '../words';
import { roleName } from './ApprovalHistory';

// Roles that can be an approval level (anyone in the role can act, or their delegate).
export const APPROVER_ROLES = ['purchaser', 'project_manager', 'hod', 'director', 'accounts', 'admin', 'store_incharge', 'service_head', 'hr'] as const;

type LevelDraft = { by: 'role' | 'user'; value: string };
type Props = { workflow: Workflow | null; people: Person[]; projects: { id: string; code: string; name: string }[]; onSave: (input: WorkflowInput) => Promise<void>; onCancel: () => void };

const toDraft = (w: Workflow | null): LevelDraft[] => (w?.levels.length ? w.levels.map((l) => (l.approverUserId ? { by: 'user', value: l.approverUserId } : { by: 'role', value: l.approverRole ?? '' })) : [{ by: 'role', value: 'project_manager' }]);

// Make or change one approval rule: what it is for (type, project, department, amounts) and its levels in order.
export function WorkflowForm({ workflow, people, projects, onSave, onCancel }: Props) {
  const locked = Boolean(workflow?.isDefault);
  const [name, setName] = useState(workflow?.name ?? '');
  const [type, setType] = useState<TransactionType>(workflow?.transactionType ?? 'requisition');
  const [projectId, setProjectId] = useState(workflow?.projectId ?? 'any');
  const [departmentId, setDepartmentId] = useState<string | null>(workflow?.departmentId ?? null);
  const [min, setMin] = useState(workflow ? String(workflow.minAmount) : '0');
  const [max, setMax] = useState(workflow?.maxAmount != null ? String(workflow.maxAmount) : '');
  const [levels, setLevels] = useState<LevelDraft[]>(toDraft(workflow));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const setLevel = (i: number, l: LevelDraft) => setLevels((x) => x.map((y, n) => (n === i ? l : y)));
  const save = async () => {
    const minAmount = parseNumber(min);
    const maxAmount = max.trim() ? parseNumber(max) : null;
    if (name.trim().length < 3) return setError('Write a name (3 letters or more)');
    if (minAmount === null || minAmount < 0 || (max.trim() && (maxAmount === null || maxAmount < minAmount))) return setError('Check the amounts. Up To Amount must be empty or more than From Amount');
    if (levels.some((l) => !l.value)) return setError('Choose a role or a person for every level');
    setError(''); setBusy(true);
    try {
      await onSave({
        name: name.trim(), transactionType: type, projectId: projectId === 'any' ? null : projectId, departmentId, minAmount, maxAmount, isActive: workflow?.isActive ?? true,
        levels: levels.map((l, i) => (l.by === 'role' ? { sequence: i + 1, approverRole: l.value } : { sequence: i + 1, approverUserId: l.value })),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally { setBusy(false); }
  };

  return (
    <Panel title={workflow ? 'Change Rule' : 'New Rule'} testID="workflow-form">
      {locked ? <Text style={styles.muted}>This rule is used when no other rule fits. You can change its levels{workflow?.defaultKey === 'high' || workflow?.defaultKey === 'payment_high' ? ' and its amount' : ''}.</Text> : null}
      <FormGrid>
        <TextField label="Name" value={name} onChangeText={setName} maxLength={120} testID="wf-name" />
        {locked ? null : (
          <>
            <SelectField label="For" value={type} onChange={(v) => setType(v as TransactionType)} options={TRANSACTION_TYPES.map((t) => ({ value: t, label: typeName(t) }))} testID="wf-type" />
            <SelectField label="Project" value={projectId} onChange={setProjectId} options={[{ value: 'any', label: 'All Projects' }, ...projects.map((p) => ({ value: p.id, label: brandName(p.name) }))]} testID="wf-project" />
            <DepartmentPicker label="Department" value={departmentId} onChange={setDepartmentId} testID="wf-department" />
          </>
        )}
        {!workflow?.defaultKey || workflow.defaultKey === 'high' || workflow.defaultKey === 'payment_high' ? <TextField label="From Amount (₹)" value={min} onChangeText={setMin} keyboardType="decimal-pad" testID="wf-min" /> : null}
        {locked ? null : <TextField label="Up To Amount (₹)" value={max} onChangeText={setMax} keyboardType="decimal-pad" placeholder="Optional" testID="wf-max" />}
      </FormGrid>
      {levels.map((l, i) => (
        <View key={i} testID={`wf-level-${i + 1}`}>
          <FormGrid>
            <ChoiceChips label={`Level ${i + 1}`} value={l.by} onChange={(v) => setLevel(i, { by: v as LevelDraft['by'], value: '' })} options={[{ value: 'role', label: 'By Role' }, { value: 'user', label: 'One Person' }]} testID={`wf-level-${i + 1}-by`} />
            {l.by === 'role'
              ? <SelectField label="Role" value={l.value} onChange={(v) => setLevel(i, { by: 'role', value: v })} options={APPROVER_ROLES.map((r) => ({ value: r, label: roleName(r) }))} testID={`wf-level-${i + 1}-role`} />
              : <SelectField label="Person" value={l.value} onChange={(v) => setLevel(i, { by: 'user', value: v })} options={people.filter((p) => p.canApprove || p.role === 'purchaser').map((p) => ({ value: p.id, label: p.name, hint: roleName(p.role) }))} testID={`wf-level-${i + 1}-user`} />}
          </FormGrid>
        </View>
      ))}
      <View style={styles.row}>
        <Button title="Add Level" icon="plus" variant="outline" onPress={() => setLevels((x) => [...x, { by: 'role', value: '' }])} testID="wf-add-level" />
        {levels.length > 1 ? <Button title="Remove Last Level" variant="outline" onPress={() => setLevels((x) => x.slice(0, -1))} testID="wf-remove-level" /> : null}
      </View>
      {error ? <ErrorBanner message={error} testID="wf-error" /> : null}
      <View style={styles.row}>
        <Button title="Cancel" variant="outline" onPress={onCancel} />
        <Button title="Save Rule" onPress={save} loading={busy} testID="wf-save" />
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  muted: { fontSize: 15, color: colors.textMuted },
});
