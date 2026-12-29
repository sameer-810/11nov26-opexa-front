import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber, parseNumber } from '../../../shared/format';
import { useUnits } from '../../../shared/units';
import { Button } from '../../../shared/ui/Button';
import { CellPicker } from '../../../shared/ui/CellPicker';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { Icon } from '../../../shared/ui/Icon';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { useEnterNav, type NavKeyEvent } from '../../../shared/ui/enterNav';
import { useWide } from '../../../shared/ui/page';
import { colors, radius } from '../../../shared/designSystem';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { Material } from '../../inventory/types';
import type { BalanceRow } from '../types';
import { pickImage } from './Attachments';
import { isTaken, materialProduct, newMrGridRow, orderRows, productOf, sameItemRow, takenByOthers, type MrGridRow, type MrRowKind } from './mrLines';
import { useMasterMaterials } from './useMasterMaterials';

export { newMrGridRow, sameItemRow, type MrGridRow };

type Props = { items: BalanceRow[]; value: MrGridRow[]; onChange: (rows: MrGridRow[]) => void };
const COLS = ['boq', 'material', 'specification', 'make', 'unit', 'qty', 'remark'] as const;
type Col = typeof COLS[number];

const Chevron = () => <View style={styles.chevron} pointerEvents="none"><Icon name="chevronDown" size={15} color={colors.text} /></View>;

// A table column on a wide screen; a labelled field of the row's card on a phone.
const Cell = ({ card, label, style, children }: { card: boolean; label: string; style: StyleProp<ViewStyle>; children: ReactNode }) =>
  card ? <View style={styles.cardCell}>{label ? <Text style={styles.th}>{label}</Text> : null}{children}</View> : <View style={style}>{children}</View>;

// The one item table of a request: BOQ lines (and extra material for a BOQ item) first, Non-BOQ material last.
// A material is chosen once: what another row holds is not offered again.
export function MrSpreadsheet({ items, value, onChange }: Props) {
  const rows = orderRows(value.length ? value : [newMrGridRow()]);
  const latest = useRef(rows);
  latest.current = rows;
  const card = !useWide(600);
  const boqs = useMemo(() => [...new Map(items.map((i) => [i.boqId ?? '', i.boqNumber ?? 'BOQ-001'])).entries()].filter(([id]) => id).map(([id, label]) => ({ id, label })), [items]);
  const units = useUnits();
  const [search, setSearch] = useState('');
  const { materials, add: known } = useMasterMaterials(rows.some((r) => r.kind !== 'boq'), search);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState('');
  const picks = useRef<Record<string, Partial<MrGridRow>>>({}); // Escape after typing brings the pick back

  const put = (key: string, patch: Partial<MrGridRow>) => onChange(latest.current.map((r) => r.key === key ? { ...r, ...patch } : r));
  const drop = (key: string) => onChange(rows.length === 1 ? [newMrGridRow()] : rows.filter((r) => r.key !== key));
  const add = (kind: MrRowKind) => onChange(orderRows([...latest.current, newMrGridRow(kind)]));
  // Enter walks the row cell by cell, then the next row; past the last row it adds one of the same group.
  const nav = useEnterNav(() => add(rows[rows.length - 1].kind === 'extra' ? 'extra' : 'boq'));
  const image = async (r: MrGridRow) => { const f = await pickImage(); if (f && !r.images.some((x) => x.name === f.name)) put(r.key, { images: [...r.images, f] }); };
  // With one BOQ in the project its number is there from the start.
  const boqOf = (r: MrGridRow) => r.boqId || items.find((i) => i.workOrderItemId === r.workOrderItemId)?.boqId || (boqs.length === 1 ? boqs[0].id : '');

  const pick = (key: string, m: Material) => {
    const patch = { materialId: m.id, label: m.name, unit: m.unit, specification: m.specifications ?? '', isNew: m.verification === 'pending' };
    picks.current[key] = patch;
    put(key, patch);
  };
  // Typing over a chosen material releases it at once.
  const type = (key: string, text: string) => {
    setSearch(text);
    setProblems((p) => ({ ...p, [key]: '' }));
    const before = picks.current[key] ?? rows.find((r) => r.key === key && r.materialId);
    if (before) picks.current[key] = before;
    put(key, before?.label === text ? before : { label: text, materialId: '', isNew: false, specification: '', ...(before && latest.current.find((r) => r.key === key)?.materialId ? { unit: '' } : {}) });
  };
  // A material missing from the master: added there, marked "New - verify" until the purchaser checks it.
  const create = async (r: MrGridRow) => {
    const name = r.label.trim();
    if (name.length < 2 || !r.unit.trim()) return setProblems((p) => ({ ...p, [r.key]: 'Enter the material name and unit' }));
    setSaving(r.key);
    try {
      const m = await inventoryApi.createMaterial({ name, unit: r.unit.trim() });
      known(m);
      // The server gives back the existing material when the same name and unit already exist.
      if (isTaken(takenByOthers(latest.current, r.key, items), materialProduct(m))) return setProblems((p) => ({ ...p, [r.key]: `${m.name} is already in this request` }));
      pick(r.key, m);
    } catch (e) {
      setProblems((p) => ({ ...p, [r.key]: e instanceof ApiError ? e.message : 'Could not add the material' }));
    } finally {
      setSaving('');
    }
  };

  // Approved extra-work (non-tendered) items: extra material linked to one is billed to the client through it.
  const billVia = [{ value: '', label: 'Not billed' }, ...items.filter((b) => b.tendered === false && ['approved', 'regularised'].includes(b.additionalStatus ?? '')).map((b) => ({ value: b.workOrderItemId, label: `Bill via ${b.serialNo}. ${b.description.slice(0, 25)}` }))];

  const table = <View style={card ? styles.cards : styles.table}>
    {card ? null : <View style={[styles.tr, styles.head]}>{HEAD.map(([h, w]) => <Text key={h} style={[styles.th, w]}>{h}</Text>)}</View>}
    {rows.map((r, index) => {
      const n = index + 1;
      const extra = r.kind === 'extra';
      const item = items.find((i) => i.workOrderItemId === r.workOrderItemId);
      const unit = r.kind === 'boq' ? item?.unit : r.unit;
      const taken = takenByOthers(rows, r.key, items);
      const ofBoq = items.filter((i) => i.boqId === boqOf(r));
      const excess = r.kind === 'boq' && Boolean(item) && (parseNumber(r.qty) ?? 0) > Math.max(0, item?.balance ?? 0);
      const at = (c: Col) => COLS.indexOf(c);
      const twin = sameItemRow(rows, index, items);
      // Tab moves between the cells as before and never adds a row.
      const tab = (c: Col) => (back: boolean) => { nav.move(index, at(c), back, false); };
      const cell = (c: Col) => ({ ref: nav.ref(index, at(c)), onKeyPress: (e: unknown) => { const k = e as NavKeyEvent; if (k.nativeEvent.key === 'Tab') tab(c)(Boolean(k.shiftKey ?? k.nativeEvent.shiftKey)); else nav.onEnter(index, at(c), k); } });
      const picker = (c: Col) => ({ inputRef: nav.ref(index, at(c)), onNext: () => { nav.move(index, at(c)); }, onTab: tab(c), style: styles.full, inputStyle: styles.pick });
      const materialOptions = materials.filter((m) => !isTaken(taken, materialProduct(m))).map((m) => ({ id: m.id, label: `${m.name} (${m.unit})`, hint: m.verification === 'pending' ? `${m.code} · new` : m.code }));
      const pickById = (id: string) => { const m = materials.find((x) => x.id === id); if (m) pick(r.key, m); };
      const serial = <Text style={card ? styles.cardSerial : styles.serial} testID={`mr-serial-${n}`}>{n}</Text>;
      const tag = r.kind === 'boq' ? null : <StatusChip label={extra ? 'Non-BOQ' : 'Extra For BOQ Item'} tone="warning" testID={`mr-tag-${n}`} />;
      const boqCell = <View><CellPicker {...picker('boq')} value={boqs.find((b) => b.id === boqOf(r))?.label ?? ''} placeholder="Search BOQ" options={boqs} onPick={(id) => { if (id !== boqOf(r)) put(r.key, { boqId: id, workOrderItemId: '' }); else if (id !== r.boqId) put(r.key, { boqId: id }); }} testID={`mr-boq-${n}`} /><Chevron /></View>;
      const remove = <Pressable onPress={() => drop(r.key)} accessibilityRole="button" accessibilityLabel={`Delete row ${n}`} style={[styles.small, !card && styles.del]} testID={`mr-delete-${n}`}><Text style={styles.b}>Delete</Text></Pressable>;
      return <View key={r.key} style={[card ? styles.card : styles.tr, excess && styles.excess]} testID={`mr-grid-row-${n}`}>
        {card ? <View style={styles.cardHead}>{serial}{tag}<View style={styles.flex} />{remove}</View> : serial}
        {extra ? (card ? null : <View style={styles.boq}>{tag}</View>) : <Cell card={card} label="BOQ Number" style={[styles.boq, styles.stack]}>{card ? null : tag}{boqCell}</Cell>}
        <Cell card={card} label="Material Description" style={[styles.material, styles.stack]}>
          {r.kind === 'boq' ? <View><CellPicker {...picker('material')} value={item ? `${item.serialNo} · ${item.description}` : ''} placeholder={boqOf(r) ? 'Search material' : 'Select BOQ first'}
            options={ofBoq.filter((i) => !isTaken(taken, productOf('boq', i.workOrderItemId, null, i.unit, items))).map((i) => ({ id: i.workOrderItemId, label: `${i.serialNo} · ${i.description}` }))}
            onPick={(id) => put(r.key, { boqId: boqOf(r), workOrderItemId: id })} testID={`mr-material-${n}`} /><Chevron /></View> : null}
          {r.kind === 'package' ? <>
            <View><CellPicker {...picker('boq')} inputRef={undefined} value={item ? `${item.serialNo} · ${item.description}` : ''} placeholder={boqOf(r) ? 'For which BOQ item?' : 'Select BOQ first'} options={ofBoq.map((i) => ({ id: i.workOrderItemId, label: `${i.serialNo} · ${i.description}` }))} onPick={(id) => put(r.key, { boqId: boqOf(r), workOrderItemId: id })} testID={`mr-parent-${n}`} /><Chevron /></View>
          </> : null}
          {r.kind === 'boq' ? null : <View><CellPicker {...picker('material')} value={r.label} placeholder="Search material" options={materialOptions} onPick={pickById} onText={(t) => type(r.key, t)} testID={`mr-material-${n}`} /><Chevron /></View>}
          {r.kind !== 'boq' && !r.materialId && r.label.trim() ? <Button title="Not in the list? Add as new material" variant="ghost" onPress={() => void create(r)} loading={saving === r.key} testID={`mr-new-material-${n}`} style={styles.self} /> : null}
          {r.isNew ? <StatusChip label="New – verify" tone="warning" /> : null}
          {problems[r.key] ? <Text style={styles.over} accessibilityLiveRegion="polite" testID={`mr-problem-${n}`}>{problems[r.key]}</Text> : null}
          {twin ? <Text style={styles.over} accessibilityLiveRegion="polite" testID={`mr-duplicate-${n}`}>Already chosen in row {twin}. Change the quantity there instead.</Text> : null}
          {r.kind === 'boq' ? <TextInput {...cell('specification')} value={r.specification} onChangeText={(specification) => put(r.key, { specification })} placeholder="Specification" accessibilityLabel={`Specification for row ${n}`} placeholderTextColor={colors.textMuted} style={styles.input} testID={`mr-spec-${n}`} /> : null}
          {r.kind === 'package' && billVia.length > 1 ? <ChoiceChips label="Billed to the client?" options={billVia} value={r.extraWorkItemId ?? ''} onChange={(x) => put(r.key, { extraWorkItemId: x || undefined })} testID={`mr-bill-${n}`} /> : null}
        </Cell>
        {extra ? (card ? null : <View style={styles.make} />) : <Cell card={card} label="Approved Supplier / Make" style={styles.make}><TextInput {...cell('make')} value={r.make} onChangeText={(make) => put(r.key, { make })} style={styles.input} placeholder="Make" placeholderTextColor={colors.textMuted} accessibilityLabel={`Make for row ${n}`} testID={`mr-make-${n}`} /></Cell>}
        <Cell card={card} label="Unit" style={styles.unit}>
          {extra && !r.materialId
            ? <CellPicker {...picker('unit')} value={r.unit} placeholder="Unit" options={units.map((u) => ({ id: u.code, label: u.code, hint: u.name }))} onPick={(id) => put(r.key, { unit: id })} onText={(t) => put(r.key, { unit: t })} testID={`mr-unit-${n}`} />
            : <Text style={[styles.unitText, card && styles.left]} testID={`mr-unit-text-${n}`}>{unit || '—'}</Text>}
        </Cell>
        <Cell card={card} label="Quantity" style={styles.qty}><TextInput {...cell('qty')} value={r.qty} onChangeText={(qty) => put(r.key, { qty })} keyboardType="decimal-pad" style={[styles.input, excess && styles.qtyExcess]} placeholder="0" placeholderTextColor={colors.textMuted} accessibilityLabel={`Quantity for row ${n}`} testID={`mr-qty-${n}`} />{excess ? <Text style={styles.over}>{formatNumber((parseNumber(r.qty) ?? 0) - Math.max(0, item?.balance ?? 0))} over</Text> : null}</Cell>
        <Cell card={card} label="Remark" style={styles.remark}><TextInput {...cell('remark')} value={r.remark} onChangeText={(remark) => put(r.key, { remark })} style={styles.input} placeholder="Remark" placeholderTextColor={colors.textMuted} accessibilityLabel={`Remark for row ${n}`} testID={`mr-remark-${n}`} /></Cell>
        {r.kind === 'boq'
          ? <Cell card={card} label="" style={styles.refs}><Pressable onPress={() => void image(r)} accessibilityRole="button" accessibilityLabel={`Add an image to row ${n}`} style={styles.small} testID={`mr-image-${n}`}><Text style={styles.link}>+ Image</Text></Pressable>{r.images.map((f, i) => <View key={`${f.name}-${i}`} style={styles.file}><Text numberOfLines={1} style={styles.fileText}>{f.name}</Text><Pressable onPress={() => put(r.key, { images: r.images.filter((_, x) => x !== i) })} accessibilityRole="button" accessibilityLabel={`Remove ${f.name}`} hitSlop={8}><Text style={styles.link}>×</Text></Pressable></View>)}</Cell>
          : card ? null : <View style={styles.refs} />}
        {card ? null : remove}
      </View>;
    })}
    <View style={[styles.adds, card && styles.addsCard]}>
      <Button title="+ Add Row" variant="outline" onPress={() => add('boq')} testID="mr-add-row" />
      {items.length ? <Button title="+ Extra Material For A BOQ Item" variant="ghost" onPress={() => add('package')} testID="mr-add-package" /> : null}
      <Button title="+ Add Extra Material" variant="outline" onPress={() => add('extra')} testID="req-extra-add" />
    </View>
  </View>;

  return card
    ? <View testID="mr-spreadsheet">{table}</View>
    : <ScrollView horizontal style={styles.sheet} contentContainerStyle={styles.scroll} testID="mr-spreadsheet">{table}</ScrollView>;
}

const styles = StyleSheet.create({
  sheet: { flexGrow: 0, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  scroll: { minWidth: '100%' },
  table: { flex: 1, minWidth: 1080 },
  tr: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 6, paddingVertical: 7, borderBottomWidth: 1, borderColor: colors.border },
  cards: { gap: 10 },
  card: { gap: 8, padding: 12, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.lg, backgroundColor: colors.surface },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardSerial: { fontSize: 16, fontWeight: '700', color: colors.text },
  cardCell: { gap: 4 },
  flex: { flex: 1 },
  self: { alignSelf: 'flex-start' },
  left: { textAlign: 'left' },
  head: { backgroundColor: '#F1F3F6' },
  th: { fontSize: 12.5, lineHeight: 17, fontWeight: '600', color: colors.text },
  serial: { width: 54, paddingTop: 8, textAlign: 'center', fontWeight: '700', color: colors.text },
  boq: { width: 128 },
  material: { flexGrow: 1, flexBasis: 280 },
  stack: { gap: 6 },
  make: { width: 156 },
  unit: { width: 72 },
  unitText: { paddingTop: 9, textAlign: 'center', color: colors.textMuted },
  qty: { width: 90 },
  remark: { width: 176 },
  refs: { width: 92 },
  del: { width: 58 },
  input: { minHeight: 36, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.sm, paddingHorizontal: 9, fontSize: 14, color: colors.text, backgroundColor: colors.surface },
  chevron: { position: 'absolute', zIndex: 3, right: 7, top: 11 },
  pick: { paddingRight: 24, width: '100%', minHeight: 36, borderColor: colors.borderStrong },
  full: { width: '100%' },
  small: { minHeight: 36, justifyContent: 'center' },
  link: { fontSize: 14, fontWeight: '600', color: colors.primary },
  b: { fontSize: 14, fontWeight: '600', color: colors.text },
  file: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fileText: { flex: 1, fontSize: 12.5, color: colors.textMuted },
  excess: { backgroundColor: '#FEF2F2' },
  qtyExcess: { borderColor: colors.danger },
  over: { fontSize: 12.5, color: colors.danger, fontWeight: '700' },
  adds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, margin: 8 },
  addsCard: { flexDirection: 'column', alignItems: 'stretch', margin: 0 },
});
const HEAD = [['Serial No', { width: 54 }], ['BOQ Number', styles.boq], ['Material Description', styles.material], ['Approved Supplier / Make', styles.make], ['Unit', styles.unit], ['Quantity', styles.qty], ['Remark', styles.remark], ['Reference', styles.refs], ['', styles.del]] as const;
