import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { BigButton, Field, Notice, QtyStepper, StepHeader } from '../../../shared/ui/simple';
import type { Material } from '../../inventory/types';
import type { BalanceRow } from '../types';
import { AddExtraMaterial, AddNewMaterial, useMaterialSearch } from './AddMaterialForms';
import { keyOf, overBalance, type SimpleLine } from './simpleLines';

type Props = {
  rows: BalanceRow[];
  recent: SimpleLine[];
  lines: SimpleLine[];
  onChange: (lines: SimpleLine[]) => void;
};

type Option = { line: SimpleLine; detail: string };
const boqLine = (r: BalanceRow): SimpleLine => ({ key: keyOf({ kind: 'boq', workOrderItemId: r.workOrderItemId }), kind: 'boq', name: r.description, unit: r.unit, qty: '1', details: '', remark: '', workOrderItemId: r.workOrderItemId });
const materialLine = (m: Material): SimpleLine => {
  const kind = m.verification === 'pending' ? 'new' : 'catalog';
  return { key: keyOf({ kind, materialId: m.id }), kind, name: m.name, unit: m.unit, qty: '1', details: m.specifications ?? '', remark: '', materialId: m.id };
};

// Step 2: what materials, and how many. Search covers the project's work list and the material list;
// the technical figures (BOQ, requested before, ordered, delivered...) stay in Advanced Mode.
export function StepMaterials({ rows, recent, lines, onChange }: Props) {
  const [q, setQ] = useState('');
  const [panel, setPanel] = useState<'' | 'extra' | 'new'>('');
  const [open, setOpen] = useState<string | null>(null); // the line showing its optional notes
  const found = useMaterialSearch(q);
  const text = q.trim().toLowerCase();
  const over = new Set(overBalance(lines, rows).map((l) => l.key));
  const has = (key: string) => lines.some((l) => l.key === key);

  const options: Option[] = text
    ? [
      ...rows.filter((r) => `${r.serialNo} ${r.description}`.toLowerCase().includes(text)).slice(0, 8).map((r) => ({ line: boqLine(r), detail: `Unit: ${r.unit} · Project list` })),
      ...found.slice(0, 8).map((m) => ({ line: materialLine(m), detail: `Unit: ${m.unit} · Code ${m.code}` })),
    ]
    : (recent.length ? recent : rows.slice(0, 6).map(boqLine)).map((l) => ({ line: l, detail: `Unit: ${l.unit}` }));

  const add = (l: SimpleLine) => {
    if (!has(l.key)) onChange([...lines, l]);
    setPanel('');
  };
  const update = (key: string, patch: Partial<SimpleLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <View style={styles.gap} testID="simple-step-materials">
      <StepHeader step={2} of={4} title="What materials do you need?" hint="Search, tap a material to add it, then set the quantity." />

      {lines.length ? (
        <View style={styles.gap}>
          <Text style={styles.label}>Your list ({lines.length})</Text>
          {lines.map((l, i) => (
            <View key={l.key} style={styles.line} testID={`simple-line-${i}`}>
              <Text style={styles.name}>{l.name}</Text>
              {l.kind === 'extra' ? <Text style={styles.tag}>Extra material for: {l.forItem}</Text> : null}
              {l.kind === 'new' ? <Text style={[styles.tag, styles.tagNew]} testID={`simple-line-new-${i}`}>New material · the purchaser will check it</Text> : null}
              <QtyStepper value={l.qty} onChange={(v) => update(l.key, { qty: v })} unit={l.unit} testID={`simple-qty-${i}`} />
              {over.has(l.key) ? <Notice tone="wait" testID={`simple-over-${i}`}>More than planned for this project. A manager will need to approve it.</Notice> : null}
              {l.kind === 'extra' ? <Field label="Why is it needed?" hint="Example: extra clamps for the long duct run" value={l.remark} onChangeText={(v) => update(l.key, { remark: v })} maxLength={300} testID={`simple-reason-${i}`} /> : null}
              {open === l.key ? (
                <View style={styles.gap}>
                  <Field label="Description or size (optional)" value={l.details} onChangeText={(v) => update(l.key, { details: v })} maxLength={500} testID={`simple-details-${i}`} />
                  {l.kind !== 'extra' ? <Field label="Note (optional)" value={l.remark} onChangeText={(v) => update(l.key, { remark: v })} maxLength={300} testID={`simple-note-${i}`} /> : null}
                </View>
              ) : null}
              <View style={styles.row}>
                {open !== l.key ? <Pressable accessibilityRole="button" onPress={() => setOpen(l.key)} style={styles.link} testID={`simple-more-${i}`}><Text style={styles.linkText}>Add description or note</Text></Pressable> : null}
                <Pressable accessibilityRole="button" onPress={() => onChange(lines.filter((x) => x.key !== l.key))} style={styles.link} testID={`simple-remove-${i}`}><Text style={[styles.linkText, styles.danger]}>Remove</Text></Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {panel === 'extra' ? <AddExtraMaterial rows={rows} onAdd={add} onCancel={() => setPanel('')} /> : null}
      {panel === 'new' ? <AddNewMaterial initialName={q.trim()} onAdd={add} onCancel={() => setPanel('')} /> : null}

      {!panel ? (
        <View style={styles.gap}>
          <Field label={lines.length ? 'Add another material' : 'Search materials'} hint="Type the name or code, e.g. copper pipe" value={q} onChangeText={setQ} testID="simple-search" />
          {!text ? <Text style={styles.label}>{recent.length ? 'You used these recently' : 'Materials for this project'}</Text> : null}
          {options.map((o) => {
            const added = has(o.line.key);
            return (
              <Pressable key={o.line.key} accessibilityRole="button" accessibilityState={{ disabled: added }} disabled={added} onPress={() => add(o.line)} style={({ pressed }) => [styles.option, pressed && styles.pressed]} testID={`simple-option-${o.line.key}`}>
                <View style={styles.flex}>
                  <Text style={styles.name}>{o.line.name}</Text>
                  <Text style={styles.detail}>{o.detail}</Text>
                </View>
                <Text style={[styles.add, added && styles.added]}>{added ? 'Added ✓' : '+ Add'}</Text>
              </Pressable>
            );
          })}
          {text && !options.length ? <Notice tone="info" testID="simple-not-found">No material found for “{q.trim()}”. Check the spelling, or add it as a new material below.</Notice> : null}
          {rows.length ? <BigButton title="Add an extra material for this work" variant="secondary" onPress={() => setPanel('extra')} testID="simple-open-extra" /> : null}
          <BigButton title="Add a new material" variant="secondary" onPress={() => setPanel('new')} testID="simple-open-new" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  label: { fontSize: 18, fontWeight: '700', color: colors.text },
  line: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  detail: { fontSize: 15, color: colors.textMuted, marginTop: 2 },
  tag: { fontSize: 15, color: '#1E3A8A' },
  tagNew: { color: '#78350F', fontWeight: '700' },
  option: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  pressed: { opacity: 0.6 },
  add: { fontSize: 17, fontWeight: '800', color: colors.primary },
  added: { color: colors.success },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  danger: { color: colors.danger },
});
