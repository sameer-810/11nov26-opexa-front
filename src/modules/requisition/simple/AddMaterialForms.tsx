import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { parseNumber } from '../../../shared/format';
import { useSearchText } from '../../../shared/hooks/useDebouncedValue';
import { useUnits } from '../../../shared/units';
import { BigButton, ChoiceCard, Field, Notice, QtyStepper } from '../../../shared/ui/simple';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { Material } from '../../inventory/types';
import type { BalanceRow } from '../types';
import { isTaken, materialProduct, type Product } from '../components/mrLines';
import { keyOf, type SimpleLine } from './simpleLines';


// Searches the material list while the person types (2 letters or more). Active materials only.
export function useMaterialSearch(q: string) {
  const [found, setFound] = useState<Material[]>([]);
  const text = useSearchText(q);
  useEffect(() => {
    if (text.length < 2) return setFound([]);
    let live = true; // a late answer to an earlier search is dropped
    inventoryApi.materials({ q: text }).then((m) => { if (live) setFound(m.filter((x) => x.isActive && !x.mergedInto)); }).catch(() => { if (live) setFound([]); });
    return () => { live = false; };
  }, [text]);
  return found;
}

// "Add an extra material for this work": material a work-list item needs but the list does not show
// (e.g. clamps for duct work). Kept against that item; the BOQ quantity and rate do not change.
export function AddExtraMaterial({ rows, taken, onAdd, onCancel }: { rows: BalanceRow[]; taken: Product[]; onAdd: (l: SimpleLine) => void; onCancel: () => void }) {
  const [workQ, setWorkQ] = useState('');
  const [work, setWork] = useState<BalanceRow | null>(null);
  const [matQ, setMatQ] = useState('');
  const found = useMaterialSearch(matQ).filter((m) => !isTaken(taken, materialProduct(m)));
  const works = rows.filter((r) => !workQ.trim() || `${r.serialNo} ${r.description}`.toLowerCase().includes(workQ.trim().toLowerCase())).slice(0, 6);

  const pick = (m: Material) => {
    if (!work) return;
    const line: SimpleLine = { key: '', kind: 'extra', name: m.name, unit: m.unit, qty: '1', details: '', remark: '', workOrderItemId: work.workOrderItemId, materialId: m.id, forItem: work.description };
    onAdd({ ...line, key: keyOf(line) });
  };

  return (
    <View style={styles.panel} testID="simple-extra-panel">
      <Text style={styles.panelTitle}>Add an extra material for this work</Text>
      {!work ? (
        <>
          <Field label="1. Which work is it for?" hint="Type a few letters of the work, e.g. duct" value={workQ} onChangeText={setWorkQ} testID="simple-extra-work-search" />
          {works.map((r) => <ChoiceCard key={r.workOrderItemId} title={r.description} detail={`Unit: ${r.unit}`} onPress={() => setWork(r)} testID={`simple-extra-work-${r.serialNo}`} />)}
        </>
      ) : (
        <>
          <Notice tone="info">For: {work.description}</Notice>
          <Field label="2. Which material?" hint="Type the material name, e.g. clamp" value={matQ} onChangeText={setMatQ} testID="simple-extra-mat-search" />
          {found.slice(0, 8).map((m) => <ChoiceCard key={m.id} title={m.name} detail={`Unit: ${m.unit}`} onPress={() => pick(m)} testID={`simple-extra-mat-${m.code}`} />)}
          {matQ.trim().length > 1 && !found.length ? <Text style={styles.muted}>Not found. Close this and use “Add a new material”.</Text> : null}
          <BigButton title="Choose Another Work" variant="quiet" onPress={() => setWork(null)} />
        </>
      )}
      <BigButton title="Cancel" variant="quiet" onPress={onCancel} testID="simple-extra-cancel" />
    </View>
  );
}

// "Add a new material": not in the material list. The purchaser checks it before it can be bought.
export function AddNewMaterial({ initialName, onAdd, onCancel }: { initialName: string; onAdd: (l: SimpleLine) => void; onCancel: () => void }) {
  const [name, setName] = useState(initialName);
  const [unit, setUnit] = useState('');
  const units = useUnits(); // the company's unit catalogue, active units only
  const [qty, setQty] = useState('1');
  const [description, setDescription] = useState('');
  const [specification, setSpecification] = useState('');
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (name.trim().length < 2) return setProblem('Write the material name.');
    if (!unit.trim()) return setProblem('Choose or write the unit.');
    if (!((parseNumber(qty) ?? 0) > 0)) return setProblem('Enter how many you need.');
    setProblem('');
    setSaving(true);
    try {
      const m = await inventoryApi.createMaterial({ name: name.trim(), unit: unit.trim(), description: description.trim() || undefined, specifications: specification.trim() || undefined });
      // The server gives back the existing material when the same name and unit already exist.
      const line: SimpleLine = { key: '', kind: m.verification === 'pending' ? 'new' : 'catalog', name: m.name, unit: m.unit, qty, details: specification.trim(), remark: reason.trim(), materialId: m.id };
      onAdd({ ...line, key: keyOf(line) });
    } catch (e) {
      setProblem(e instanceof ApiError ? e.message : 'Could not add the material. Check your network and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.panel} testID="simple-new-panel">
      <Text style={styles.panelTitle}>Add a new material</Text>
      <Text style={styles.muted}>Use this only when you cannot find the material. The purchaser will check it before buying.</Text>
      <Field label="Material name" hint="Example: Copper pipe 5/8 inch" value={name} onChangeText={setName} maxLength={120} testID="simple-new-name" />
      <Text style={styles.label}>Unit</Text>
      <View style={styles.units}>
        {units.map(({ code: u }) => (
          <Pressable key={u} accessibilityRole="radio" accessibilityState={{ selected: unit === u }} onPress={() => setUnit(u)} style={[styles.unit, unit === u && styles.unitOn]} testID={`simple-new-unit-${u}`}>
            <Text style={[styles.unitText, unit === u && styles.unitTextOn]}>{u}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>Quantity</Text>
      <QtyStepper value={qty} onChange={setQty} unit={unit || 'units'} testID="simple-new-qty" />
      <Field label="Description (optional)" hint="What is it used for?" value={description} onChangeText={setDescription} maxLength={500} testID="simple-new-description" />
      <Field label="Size or specification (optional)" hint="Example: 0.81 mm wall, ISI marked" value={specification} onChangeText={setSpecification} maxLength={500} testID="simple-new-spec" />
      <Field label="Why do you need it? (optional)" value={reason} onChangeText={setReason} maxLength={300} testID="simple-new-reason" />
      {problem ? <Notice tone="problem" testID="simple-new-problem">{problem}</Notice> : null}
      <BigButton title="Add This Material" icon="check" onPress={save} loading={saving} testID="simple-new-save" />
      <BigButton title="Cancel" variant="quiet" onPress={onCancel} testID="simple-new-cancel" />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: '#8EB0E2', backgroundColor: '#F8FAFC' },
  panelTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  label: { fontSize: 17, fontWeight: '700', color: colors.text },
  muted: { fontSize: 16, color: colors.textMuted },
  units: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  unit: { minHeight: 48, minWidth: 64, paddingHorizontal: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  unitOn: { borderColor: colors.primary, backgroundColor: '#EDF4FE' },
  unitText: { fontSize: 17, color: colors.text, fontWeight: '600' },
  unitTextOn: { color: colors.primary },
});
