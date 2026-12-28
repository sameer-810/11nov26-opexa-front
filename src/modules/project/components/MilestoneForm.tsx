import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { TextField } from '../../../shared/ui/TextField';
import { SelectField } from '../../../shared/ui/SelectField';
import { FormGrid, Panel } from '../../../shared/ui/page';
import { DateBox } from '../../procurement/components/DateBox';
import type { AssignableUser, Milestone, MilestoneInput } from '../types';

type Props = {
  initial?: Milestone;
  people: AssignableUser[];
  onSave: (input: MilestoneInput) => Promise<void>;
  onRemove?: () => Promise<void>;
  onCancel: () => void;
};
type Errors = Partial<Record<'name' | 'plannedDate' | 'actualDate', string>>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NOBODY = '';

export function validateMilestone(f: { name: string; plannedDate: string; actualDate: string }): Errors {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = 'Enter a name';
  if (!DAY.test(f.plannedDate.trim())) e.plannedDate = 'Choose the date';
  if (f.actualDate.trim() && !DAY.test(f.actualDate.trim())) e.actualDate = 'Choose the date, or leave empty';
  return e;
}

// Add or change one step of the plan. "Done On" marks it done.
export function MilestoneForm({ initial, people, onSave, onRemove, onCancel }: Props) {
  const [f, setF] = useState({
    name: initial?.name ?? '',
    plannedDate: initial?.plannedDate ?? '',
    actualDate: initial?.actualDate ?? '',
    ownerId: initial?.ownerId ?? NOBODY,
    started: initial?.startedAt ? 'yes' : 'no',
    remarks: initial?.remarks ?? '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');
  const set = (k: keyof typeof f) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setProblem('');
    try {
      await fn();
    } catch (e) {
      setProblem(e instanceof ApiError ? e.message : 'Something went wrong');
      setBusy('');
    }
  };
  const save = () => {
    const found = validateMilestone(f);
    setErrors(found);
    if (Object.keys(found).length) return;
    void run('save', () => onSave({
      name: f.name.trim(), plannedDate: f.plannedDate.trim(), actualDate: f.actualDate.trim() || null,
      ownerId: f.ownerId || null, started: f.started === 'yes', remarks: f.remarks.trim(),
    }));
  };

  return (
    <Panel title={initial ? 'Change Step' : 'New Step'} testID="ms-form" footer={(
      <View style={styles.row}>
        <Button title="Save Step" onPress={save} loading={busy === 'save'} testID="ms-save" />
        <Button title="Cancel" variant="outline" onPress={onCancel} testID="ms-cancel" />
        {onRemove ? <Button title="Remove" variant="ghost" onPress={() => void run('remove', onRemove)} loading={busy === 'remove'} testID="ms-remove" /> : null}
      </View>
    )}>
      {problem ? <ErrorBanner message={problem} testID="ms-problem" /> : null}
      <FormGrid columns={3}>
        <TextField label="Step" value={f.name} onChangeText={set('name')} error={errors.name} placeholder="Duct fixing" testID="ms-name" />
        <DateBox label="Plan Date" value={f.plannedDate} onChange={set('plannedDate')} error={errors.plannedDate} testID="ms-planned" />
        <DateBox label="Done On" value={f.actualDate} onChange={set('actualDate')} error={errors.actualDate} placeholder="Not yet" testID="ms-actual" />
        <SelectField label="Who Looks After It" value={f.ownerId} onChange={set('ownerId')} options={[{ value: NOBODY, label: 'Nobody' }, ...people.map((p) => ({ value: p.id, label: p.name }))]} testID="ms-owner" />
        <ChoiceChips label="Work Started" value={f.started} onChange={set('started')} options={[{ value: 'no', label: 'Not Yet' }, { value: 'yes', label: 'Started' }]} testID="ms-started" />
        <TextField label="Note" value={f.remarks} onChangeText={set('remarks')} placeholder="Optional" testID="ms-remarks" />
      </FormGrid>
    </Panel>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 } });
