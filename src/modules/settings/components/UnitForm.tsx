import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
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

// Step 1: the unit with all its details. Step 2, only once it is saved: its conversion to the base unit.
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
  const baseOptions = [...(bases.length ? [] : [{ value: SELF, label: 'This unit is the base', hint: 'First unit of the category: factor 1' }]), ...bases.map((u) => ({ value: u.code, label: u.code, hint: u.name }))];

  const saveUnit = async () => {
    const e: Record<string, string> = {};
    if (!f.code.trim()) e.code = 'Enter the unit code';
    if (f.name.trim().length < 2) e.name = 'Enter the unit name';
    if (dimension.length < 2) e.custom = 'Name the category';
    if (!locked && bases.length && !f.baseUnit) e.baseUnit = 'Choose the base unit';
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
    if (n == null || n <= 0) return setProblem('The conversion factor must be more than 0');
    setBusy(true); setProblem('');
    try { await settingsApi.updateUnit(saved.id, { conversionFactor: n }); onSaved(); onClose(`${saved.code} and its conversion are saved: 1 ${saved.code} = ${num(n)} ${saved.baseUnit}.`); } catch (err) { setProblem(errText(err)); } finally { setBusy(false); }
  };

  if (saved) {
    const own = sameUnit(saved.baseUnit, saved.code);
    return (
      <View style={s.form} testID="unit-conversion-step">
        <Text style={s.title}>Step 2 of 2 · Conversion of {saved.code}</Text>
        <Text style={s.muted} testID="unit-saved-note">{saved.code} ({saved.name}) is saved in {titleCase(saved.dimension)}.</Text>
        {problem ? <ErrorBanner message={problem} testID="unit-form-problem" /> : null}
        {own ? <Text style={s.number} testID="unit-formula">1 {saved.code} = 1 {saved.code} (base unit of {titleCase(saved.dimension)})</Text> : (
          <>
            <View style={s.row}>
              <View style={s.cell}><TextField label="From unit" value={saved.code} editable={false} /></View>
              <View style={s.cell}><TextField label="To / base unit" value={saved.baseUnit} editable={false} /></View>
              <View style={s.cell}><TextField label="Conversion factor" value={factor} onChangeText={setFactor} keyboardType="decimal-pad" placeholder="e.g. 0.092903" testID="unit-factor" /></View>
            </View>
            <Text style={s.number} testID="unit-formula">1 {saved.code} = {(parseNumber(factor) ?? 0) > 0 ? num(parseNumber(factor) ?? 0) : '?'} {saved.baseUnit}</Text>
          </>
        )}
        <View style={s.row}>
          {own ? <Button title="Done" onPress={() => onClose(`${saved.code} is saved as the base unit of ${titleCase(saved.dimension)}.`)} testID="unit-conversion-done" /> : (
            <>
              <Button title="Save conversion" onPress={() => void saveConversion()} loading={busy} testID="unit-conversion-save" />
              <Button title={saved.conversionConfigured ? 'Keep as it is' : 'Skip for now'} variant="ghost" onPress={() => onClose(saved.conversionConfigured ? `${saved.code} is saved.` : `${saved.code} is saved. Its conversion is not configured yet.`)} testID="unit-conversion-skip" />
            </>
          )}
        </View>
      </View>
    );
  }
  return (
    <View style={s.form} testID="unit-form">
      <Text style={s.title}>{unit ? `Edit ${unit.code}` : 'Add unit'} · Step 1 of 2 · Unit details</Text>
      {locked ? <Text style={s.muted}>A standard unit keeps its code, category and factor. Name, description and status can change.</Text> : null}
      {problem ? <ErrorBanner message={problem} testID="unit-form-problem" /> : null}
      <View style={s.row}>
        <View style={s.cell}><TextField label="Unit code" value={f.code} onChangeText={set('code')} editable={!locked} maxLength={20} autoCapitalize="none" placeholder="SQFT" error={errors.code} testID="unit-code" /></View>
        <View style={s.cell}><TextField label="Unit name" value={f.name} onChangeText={set('name')} maxLength={60} placeholder="Square Feet" error={errors.name} testID="unit-name" /></View>
      </View>
      {locked ? null : <ChoiceChips label="Unit category" value={f.dimension} onChange={(v) => setF((x) => ({ ...x, dimension: v, baseUnit: '' }))} options={[...categories.map((c) => ({ value: c, label: titleCase(c) })), { value: CUSTOM, label: 'Custom / Other' }]} testID="unit-category" />}
      {f.dimension === CUSTOM ? <TextField label="New category name" value={f.custom} onChangeText={set('custom')} maxLength={30} placeholder="e.g. Packing" error={errors.custom} testID="unit-category-new" /> : null}
      <TextField label="Description" value={f.description} onChangeText={set('description')} maxLength={200} testID="unit-description" />
      {locked ? null : <SelectField label="Base unit" options={baseOptions} value={bases.length ? f.baseUnit : SELF} onChange={(v) => set('baseUnit')(v === SELF ? '' : v)} placeholder="Choose the base unit" testID="unit-base" />}
      {errors.baseUnit ? <Text style={s.danger}>{errors.baseUnit}</Text> : null}
      <ChoiceChips label="Status" value={f.isActive ? 'on' : 'off'} onChange={(v) => set('isActive')(v === 'on')} options={[{ value: 'on', label: 'Active' }, { value: 'off', label: 'Inactive' }]} testID="unit-status" />
      <View style={s.row}>
        <Button title="Save unit" onPress={() => void saveUnit()} loading={busy} testID="unit-save" />
        <Button title="Cancel" variant="ghost" onPress={() => onClose()} testID="unit-cancel" />
      </View>
    </View>
  );
}
