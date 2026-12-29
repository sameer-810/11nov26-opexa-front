import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { CellPicker } from '../../../shared/ui/CellPicker';
import { Icon } from '../../../shared/ui/Icon';
import { useEnterNav, type NavKeyEvent } from '../../../shared/ui/enterNav';
import { colors, radius } from '../../../shared/designSystem';
import type { PickedFile } from '../api/requisitionApi';
import type { BalanceRow } from '../types';
import { pickImage } from './Attachments';

export type MrGridRow = { key: string; boqId: string; workOrderItemId: string; make: string; qty: string; remark: string; specification: string; images: PickedFile[] };
export const newMrGridRow = (): MrGridRow => ({ key: `row-${Date.now()}-${Math.random().toString(36).slice(2)}`, boqId: '', workOrderItemId: '', make: '', qty: '', remark: '', specification: '', images: [] });

// The first other row holding the same BOQ item, as its row number (0: none). The server refuses duplicates.
export const sameItemRow = (rows: MrGridRow[], index: number) => (rows[index].workOrderItemId ? rows.findIndex((r, i) => i !== index && r.workOrderItemId === rows[index].workOrderItemId) + 1 : 0);

type Props = { items: BalanceRow[]; value: MrGridRow[]; onChange: (rows: MrGridRow[]) => void };
const COLS = ['boq', 'material', 'specification', 'make', 'qty', 'remark'] as const;
type Col = typeof COLS[number];

const Chevron = () => <View style={styles.chevron} pointerEvents="none"><Icon name="chevronDown" size={15} color={colors.text} /></View>;

export function MrSpreadsheet({ items, value, onChange }: Props) {
  const rows = value.length ? value : [newMrGridRow()];
  const boqs = useMemo(() => [...new Map(items.map((i) => [i.boqId ?? '', i.boqNumber ?? 'BOQ-001'])).entries()].filter(([id]) => id).map(([id, label]) => ({ id, label })), [items]);
  const put = (key: string, patch: Partial<MrGridRow>) => onChange(rows.map((r) => r.key === key ? { ...r, ...patch } : r));
  const drop = (key: string) => onChange(rows.length === 1 ? [newMrGridRow()] : rows.filter((r) => r.key !== key));
  // With one BOQ in the project its number is there from the start.
  const boqOf = (r: MrGridRow) => r.boqId || (boqs.length === 1 ? boqs[0].id : '');
  const add = () => onChange([...rows, newMrGridRow()]);
  // Enter walks the row cell by cell, then the next row; past the last row it adds one, exactly as "+ Add row" does.
  const nav = useEnterNav(add);
  const image = async (r: MrGridRow) => { const f = await pickImage(); if (f && !r.images.some((x) => x.name === f.name)) put(r.key, { images: [...r.images, f] }); };
  return <ScrollView horizontal style={styles.sheet} contentContainerStyle={styles.scroll} testID="mr-spreadsheet"><View style={styles.table}>
    <View style={[styles.tr, styles.head]}>{HEAD.map(([h, w]) => <Text key={h} style={[styles.th, w]}>{h}</Text>)}</View>
    {rows.map((r, index) => {
      const materialOptions = items.filter((i) => i.boqId === boqOf(r)).map((i) => ({ id: i.workOrderItemId, label: `${i.serialNo} · ${i.description}` }));
      const item = items.find((i) => i.workOrderItemId === r.workOrderItemId); const excess = Boolean(item) && (parseNumber(r.qty) ?? 0) > Math.max(0, item?.balance ?? 0);
      const at = (c: Col) => COLS.indexOf(c);
      const twin = sameItemRow(rows, index);
      // Tab moves between the cells as before and never adds a row.
      const tab = (c: Col) => (back: boolean) => { nav.move(index, at(c), back, false); };
      const cell = (c: Col) => ({ ref: nav.ref(index, at(c)), onKeyPress: (e: unknown) => { const k = e as NavKeyEvent; if (k.nativeEvent.key === 'Tab') tab(c)(Boolean(k.shiftKey ?? k.nativeEvent.shiftKey)); else nav.onEnter(index, at(c), k); } });
      const picker = (c: Col) => ({ inputRef: nav.ref(index, at(c)), onNext: () => { nav.move(index, at(c)); }, onTab: tab(c) });
      return <View key={r.key} style={[styles.tr, excess && styles.excess]} testID={`mr-grid-row-${index + 1}`}>
        <Text style={styles.serial}>{index + 1}</Text>
        <View style={styles.boq}><CellPicker {...picker('boq')} value={boqs.find((b) => b.id === boqOf(r))?.label ?? ''} placeholder="Search BOQ" options={boqs} onPick={(id) => { if (id !== boqOf(r)) put(r.key, { boqId: id, workOrderItemId: '' }); else if (id !== r.boqId) put(r.key, { boqId: id }); }} style={styles.full} inputStyle={styles.pick} testID={`mr-boq-${index + 1}`} /><Chevron /></View>
        <View style={[styles.material, styles.stack]}>
          <View><CellPicker {...picker('material')} value={item ? `${item.serialNo} · ${item.description}` : ''} placeholder={boqOf(r) ? 'Search material' : 'Select BOQ first'} options={materialOptions} onPick={(id) => put(r.key, { boqId: boqOf(r), workOrderItemId: id })} style={styles.full} inputStyle={styles.pick} testID={`mr-material-${index + 1}`} /><Chevron /></View>
          {twin ? <Text style={styles.over} accessibilityLiveRegion="polite" testID={`mr-duplicate-${index + 1}`}>Already chosen in row {twin}. Change the quantity there instead.</Text> : null}
          <TextInput {...cell('specification')} value={r.specification} onChangeText={(specification) => put(r.key, { specification })} placeholder="Specification" accessibilityLabel={`Specification for row ${index + 1}`} placeholderTextColor={colors.textMuted} style={styles.input} testID={`mr-spec-${index + 1}`} />
        </View>
        <TextInput {...cell('make')} value={r.make} onChangeText={(make) => put(r.key, { make })} style={[styles.input, styles.make]} placeholder="Make" placeholderTextColor={colors.textMuted} accessibilityLabel={`Make for row ${index + 1}`} testID={`mr-make-${index + 1}`} />
        <Text style={styles.unit}>{item?.unit ?? '—'}</Text>
        <View style={styles.qty}><TextInput {...cell('qty')} value={r.qty} onChangeText={(qty) => put(r.key, { qty })} keyboardType="decimal-pad" style={[styles.input, excess && styles.qtyExcess]} placeholder="0" placeholderTextColor={colors.textMuted} accessibilityLabel={`Quantity for row ${index + 1}`} testID={`mr-qty-${index + 1}`} />{excess ? <Text style={styles.over}>{formatNumber((parseNumber(r.qty) ?? 0) - Math.max(0, item?.balance ?? 0))} over</Text> : null}</View>
        <TextInput {...cell('remark')} value={r.remark} onChangeText={(remark) => put(r.key, { remark })} style={[styles.input, styles.remark]} placeholder="Remark" placeholderTextColor={colors.textMuted} accessibilityLabel={`Remark for row ${index + 1}`} testID={`mr-remark-${index + 1}`} />
        <View style={styles.refs}><Pressable onPress={() => void image(r)} accessibilityRole="button" accessibilityLabel={`Add an image to row ${index + 1}`} style={styles.small} testID={`mr-image-${index + 1}`}><Text style={styles.link}>+ Image</Text></Pressable>{r.images.map((f, i) => <View key={`${f.name}-${i}`} style={styles.file}><Text numberOfLines={1} style={styles.fileText}>{f.name}</Text><Pressable onPress={() => put(r.key, { images: r.images.filter((_, n) => n !== i) })} accessibilityRole="button" accessibilityLabel={`Remove ${f.name}`} hitSlop={8}><Text style={styles.link}>×</Text></Pressable></View>)}</View>
        <Pressable onPress={() => drop(r.key)} accessibilityRole="button" accessibilityLabel={`Delete row ${index + 1}`} style={[styles.small, styles.del]} testID={`mr-delete-${index + 1}`}><Text style={styles.b}>Delete</Text></Pressable>
      </View>;
    })}
    <Button title="+ Add Row" variant="outline" onPress={add} style={styles.add} testID="mr-add-row" />
  </View></ScrollView>;
}

const styles = StyleSheet.create({
  sheet: { flexGrow: 0, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  scroll: { minWidth: '100%' },
  table: { flex: 1, minWidth: 1080 },
  tr: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 6, paddingVertical: 7, borderBottomWidth: 1, borderColor: colors.border },
  head: { backgroundColor: '#F1F3F6' },
  th: { fontSize: 12.5, lineHeight: 17, fontWeight: '600', color: colors.text },
  serial: { width: 54, paddingTop: 8, textAlign: 'center', fontWeight: '700', color: colors.text },
  boq: { width: 128 },
  material: { flexGrow: 1, flexBasis: 280 },
  stack: { gap: 6 },
  make: { width: 156 },
  unit: { width: 48, paddingTop: 9, textAlign: 'center', color: colors.textMuted },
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
  add: { alignSelf: 'flex-start', margin: 8 },
});
const HEAD = [['Serial No', { width: 54 }], ['BOQ Number', styles.boq], ['Material Description', styles.material], ['Approved Supplier / Make', styles.make], ['Unit', { width: 48 }], ['Quantity', styles.qty], ['Remark', styles.remark], ['Reference', styles.refs], ['', styles.del]] as const;
