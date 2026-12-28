import { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Dialog } from '../../../shared/ui/Dialog';
import { FormGrid } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { sameUnit, titleCase, type Unit } from '../../../shared/units';
import { errText, s } from '../../inventory/ui';
import { settingsApi } from '../settingsApi';

export const STANDARD = ['length', 'mass', 'volume', 'area', 'time', 'count'];
const CUSTOM = '__custom__';
const SELF = '__self__';
const num = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 8 });

interface Props { unit: Unit | null; units: Unit[]; onSaved: () => void; onClose: (message?: string) => void }

// The unit first; once it is saved, how much one of it is in the base unit of its kind.
export function UnitForm({ unit, units, onSaved, onClose }: Props) {
  const [saved, setSaved] = useState<Unit | null>(null);
  const [f, setF] = useState({ code: unit?.code ?? '', name: unit?.name ?? '', dimension: unit?.dimension ?? 'count', custom: '', description: unit?.description ?? '', baseUnit: unit && !sameUnit(unit.baseUnit, unit.code) ? unit.baseUnit : '', isActive: unit?.isActive ?? true });
  const [factor, setFactor] = useState(unit?.conversionFactor != null ? String(unit.conversionFactor) : '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof f>(k: K) => (v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const locked = Boolean(unit?.isSystem);
  const categories = useMemo(() => [...new Set([...STANDARD, ...units.map((u) => u.dimension)])], [units]);
  const dimension = f.dimension === CUSTOM ? f.custom.trim().toLowerCase() : f.dimension;
  // A base unit must be a unit of the same category whose own conversion is set.
  const bases = units.filter((u) => u.dimension === dimension && u.conversionConfigured && u.id !== unit?.id);
  const baseOptions = [...(bases.length ? [] : [{ value: SELF, label: 'Itself', hint: 'The first unit of its kind' }]), ...bases.map((u) => ({ value: u.code, label: u.code, hint: u.name }))];

  const saveUnit = async () => {
    const e: Record<string, string> = {};
    if (!f.code.trim()) e.code = 'Enter the unit';
    if (f.name.trim().length < 2) e.name = 'Enter the full name';
    if (dimension.length < 2) e.custom = 'Write what it measures';
    if (!locked && bases.length && !f.baseUnit) e.baseUnit = 'Choose the unit it is measured in';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true); setProblem('');
    try {
      const body = { name: f.name.trim(), description: f.description.trim(), isActive: f.isActive, ...(locked ? {} : { code: f.code.trim(), dimension, baseUnit: bases.length ? f.baseUnit : '' }) };
      const u = unit ? await settingsApi.updateUnit(unit.id, body) : await settingsApi.addUnit({ ...body, code: f.code.trim(), dimension });
      onSaved();
      if (locked) onClose(`${u.code} is saved.`); else setSaved(u);
    } catch (err) { setProblem(errText(err)); } finally { setBusy(false); }
  };
  const saveConversion = async () => {
    const n = parseNumber(factor);
    if (!saved) return;
    if (n == null || n <= 0) return setProblem('Enter a number more than 0');
    setBusy(true); setProblem('');
    try { await settingsApi.updateUnit(saved.id, { conversionFactor: n }); onSaved(); onClose(`${saved.code} is saved: 1 ${saved.code} = ${num(n)} ${saved.baseUnit}.`); } catch (err) { setProblem(errText(err)); } finally { setBusy(false); }
  };

  const message = problem ? <ErrorBanner message={problem} testID="unit-form-problem" /> : null;
  if (saved) {
    const own = sameUnit(saved.baseUnit, saved.code);
    const skip = () => onClose(saved.conversionConfigured ? `${saved.code} is saved.` : `${saved.code} is saved. It cannot be changed to another unit yet.`);
    return (
      <Dialog title={`How Much Is One ${saved.code}?`} help={`${saved.code} (${saved.name}) is saved.`} onClose={own ? () => onClose(`${saved.code} is saved.`) : skip} testID="unit-conversion-step"
        footer={own ? <Button title="Done" onPress={() => onClose(`${saved.code} is saved.`)} testID="unit-conversion-done" /> : (
          <>
            <Button title={saved.conversionConfigured ? 'Keep As It Is' : 'Skip Now'} variant="outline" onPress={skip} testID="unit-conversion-skip" />
            <Button title="Save" onPress={() => void saveConversion()} loading={busy} testID="unit-conversion-save" />
          </>
        )}>
        {message}
        {own ? <Text style={s.title} testID="unit-formula">Other {titleCase(saved.dimension).toLowerCase()} units are measured in {saved.code}.</Text> : (
          <>
            <TextField label={`One ${saved.code} In ${saved.baseUnit}`} value={factor} onChangeText={setFactor} inputMode="decimal" placeholder="0.092903" testID="unit-factor" />
            <Text style={s.title} testID="unit-formula">1 {saved.code} = {(parseNumber(factor) ?? 0) > 0 ? num(parseNumber(factor) ?? 0) : '?'} {saved.baseUnit}</Text>
          </>
        )}
      </Dialog>
    );
  }
  return (
    <Dialog title={unit ? `Edit ${unit.code}` : 'Add Unit'} help={locked ? 'This unit comes with the app. Its name, use and status can be changed.' : undefined} width={620} onClose={() => onClose()} testID="unit-form"
      footer={<><Button title="Cancel" variant="outline" onPress={() => onClose()} testID="unit-cancel" /><Button title="Save Unit" onPress={() => void saveUnit()} loading={busy} testID="unit-save" /></>}>
      {message}
      <FormGrid>
        <TextField label="Unit" value={f.code} onChangeText={set('code')} editable={!locked} maxLength={20} autoCapitalize="none" placeholder="Sqft" error={errors.code} testID="unit-code" />
        <TextField label="Full Name" value={f.name} onChangeText={set('name')} maxLength={60} placeholder="Square Feet" error={errors.name} testID="unit-name" />
        <TextField label="Used For" value={f.description} onChangeText={set('description')} maxLength={200} placeholder="Duct, insulation" testID="unit-description" />
        <SelectField label="Status" value={f.isActive ? 'on' : 'off'} onChange={(v) => set('isActive')(v === 'on')} options={[{ value: 'on', label: 'In Use' }, { value: 'off', label: 'Not In Use' }]} testID="unit-status" />
        {locked ? null : <SelectField label="What It Measures" value={f.dimension} onChange={(v) => setF((x) => ({ ...x, dimension: v, baseUnit: '' }))} options={[...categories.map((c) => ({ value: c, label: titleCase(c) })), { value: CUSTOM, label: 'Something Else' }]} testID="unit-category" />}
        {f.dimension === CUSTOM ? <TextField label="Name It" value={f.custom} onChangeText={set('custom')} maxLength={30} placeholder="Packing" error={errors.custom} testID="unit-category-new" /> : null}
        {locked ? null : <SelectField label="Measured In" options={baseOptions} value={bases.length ? f.baseUnit : SELF} onChange={(v) => set('baseUnit')(v === SELF ? '' : v)} placeholder="Choose" testID="unit-base" />}
      </FormGrid>
      {errors.baseUnit ? <Text style={s.danger}>{errors.baseUnit}</Text> : null}
    </Dialog>
  );
}
