import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, touch } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { BigButton, Field, Notice, QtyStepper } from '../../../shared/ui/simple';
import type { Material } from '../../inventory/types';
import type { BalanceRow } from '../types';
import { AddExtraMaterial, AddNewMaterial, useMaterialSearch } from './AddMaterialForms';
import { inList, isNonBoq, keyOf, orderLines, overBalance, takenBy, type SimpleLine } from './simpleLines';
import { StepTitle } from './StepTitle';

type Props = {
  rows: BalanceRow[];
  recent: SimpleLine[];
  lines: SimpleLine[];
  onChange: (lines: SimpleLine[]) => void;
};

type Option = { line: SimpleLine; detail: string };
const boqLine = (r: BalanceRow): SimpleLine => ({ key: keyOf({ kind: 'boq', workOrderItemId: r.workOrderItemId }), kind: 'boq', name: r.description, unit: r.unit, qty: '1', details: '', remark: '', workOrderItemId: r.workOrderItemId, materialId: r.materialId ?? undefined });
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
  // The project's BOQs, when it has more than one: choosing one narrows the list to that BOQ's materials.
  const boqs = [...new Set(rows.map((r) => r.boqNumber).filter((b): b is string => !!b))];
  const [boq, setBoq] = useState('');
  const inBoq = boq ? rows.filter((r) => r.boqNumber === boq) : rows;
  const boqDetail = (r: BalanceRow) => `Unit: ${r.unit} · ${r.boqNumber ?? 'Project list'} · ${formatNumber(Math.max(0, r.balance))} ${r.unit} left to request`;
  const text = q.trim().toLowerCase();
  const over = new Set(overBalance(lines, rows).map((l) => l.key));
  const taken = takenBy(lines, rows);
  const has = (l: SimpleLine) => inList(l, lines, rows);
  const [twice, setTwice] = useState('');

  const all: Option[] = text
    ? [
      ...inBoq.filter((r) => `${r.serialNo} ${r.description}`.toLowerCase().includes(text)).slice(0, 8).map((r) => ({ line: boqLine(r), detail: boqDetail(r) })),
      ...found.slice(0, 8).map((m) => ({ line: materialLine(m), detail: `Unit: ${m.unit} · Code ${m.code}` })),
    ]
    : boq ? inBoq.slice(0, 12).map((r) => ({ line: boqLine(r), detail: boqDetail(r) }))
      : (recent.length ? recent : rows.slice(0, 6).map(boqLine)).map((l) => ({ line: l, detail: `Unit: ${l.unit}` }));

  // What is in the list is not offered again.
  const options = all.filter((o) => !has(o.line));

  const add = (l: SimpleLine) => {
    setTwice(has(l) ? l.name : '');
    if (!has(l)) onChange(orderLines([...lines, l]));
    setPanel('');
  };
  const update = (key: string, patch: Partial<SimpleLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <View style={styles.gap} testID="simple-step-materials">
      <StepTitle title="What Material Do You Need" hint="Search, tap a material to add it, then set the quantity." />

      {lines.length ? (
        <View style={styles.gap}>
          <Text style={styles.label}>Your list ({lines.length})</Text>
          {lines.map((l, i) => (
            <View key={l.key} style={styles.line} testID={`simple-line-${i}`}>
              <Text style={styles.name}>{i + 1}. {l.name}</Text>
              {isNonBoq(l) ? <Text style={[styles.tag, styles.tagNew]} testID={`simple-line-nonboq-${i}`}>Non-BOQ</Text> : null}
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
                <Pressable accessibilityRole="button" onPress={() => { setTwice(''); onChange(lines.filter((x) => x.key !== l.key)); }} style={styles.link} testID={`simple-remove-${i}`}><Text style={[styles.linkText, styles.danger]}>Remove</Text></Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {twice ? <Notice tone="problem" testID="simple-twice">{twice} is already in your list. Change its quantity there.</Notice> : null}
      {panel === 'extra' ? <AddExtraMaterial rows={rows} taken={taken} onAdd={add} onCancel={() => setPanel('')} /> : null}
      {panel === 'new' ? <AddNewMaterial initialName={q.trim()} onAdd={add} onCancel={() => setPanel('')} /> : null}

      {!panel ? (
        <View style={styles.gap}>
          <Field label={lines.length ? 'Add another material' : 'Search materials'} hint="Type the name or code, e.g. copper pipe" value={q} onChangeText={setQ} testID="simple-search" />
          {boqs.length > 1 ? (
            <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="BOQ" testID="simple-boq">
              {['', ...boqs].map((b) => (
                <Pressable key={b || 'all'} onPress={() => setBoq(b)} accessibilityRole="radio" accessibilityState={{ selected: boq === b }} style={[styles.boq, boq === b && styles.boqOn]} testID={`simple-boq-${b || 'all'}`}>
                  <Text style={[styles.boqText, boq === b && styles.boqTextOn]}>{b || 'All BOQs'}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {!text ? <Text style={styles.label}>{boq ? `Materials of ${boq}` : recent.length ? 'You used these recently' : 'Materials for this project'}</Text> : null}
          {options.map((o) => (
            <Pressable key={o.line.key} accessibilityRole="button" onPress={() => add(o.line)} style={({ pressed }) => [styles.option, pressed && styles.pressed]} testID={`simple-option-${o.line.key}`}>
              <View style={styles.flex}>
                <Text style={styles.name}>{o.line.name}</Text>
                <Text style={styles.detail}>{o.detail}</Text>
              </View>
              <Text style={styles.add}>+ Add</Text>
            </Pressable>
          ))}
          {!text && !options.length ? <Notice tone="info" testID="simple-no-list">This project has no approved BOQ materials to pick from yet. Search the material list above, or add a new material below.</Notice> : null}
          {text && !all.length ? <Notice tone="info" testID="simple-not-found">No material found for “{q.trim()}”. Check the spelling, or add it as a new material below.</Notice> : null}
          {rows.length ? <BigButton title="Extra Material For This Work" variant="secondary" onPress={() => setPanel('extra')} testID="simple-open-extra" /> : null}
          <BigButton title="Material Not In The List" variant="secondary" onPress={() => setPanel('new')} testID="simple-open-new" />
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
  tag: { fontSize: 15, color: '#173460' },
  tagNew: { color: '#78350F', fontWeight: '700' },
  option: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  pressed: { opacity: 0.6 },
  add: { fontSize: 17, fontWeight: '800', color: colors.primary },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  danger: { color: colors.danger },
  boq: { minHeight: touch, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  boqOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  boqText: { fontSize: 14, fontWeight: '600', color: colors.text },
  boqTextOn: { color: '#FFFFFF' },
});
