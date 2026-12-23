import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { colors, radius, spacing } from '../../../shared/designSystem';
import type { PickedFile } from '../api/requisitionApi';
import type { BalanceRow } from '../types';
import { pickImage } from './Attachments';

export type MrGridRow = { key: string; boqId: string; workOrderItemId: string; make: string; qty: string; remark: string; specification: string; images: PickedFile[] };
export const newMrGridRow = (): MrGridRow => ({ key: `row-${Date.now()}-${Math.random().toString(36).slice(2)}`, boqId: '', workOrderItemId: '', make: '', qty: '', remark: '', specification: '', images: [] });

type Props = { items: BalanceRow[]; value: MrGridRow[]; onChange: (rows: MrGridRow[]) => void };
type PickerProps = { value: string; placeholder: string; options: { id: string; label: string }[]; onPick: (id: string) => void; onNext: (back: boolean) => void; inputRef?: (x: ComponentRef<typeof TextInput> | null) => void; testID: string };

// Keyboard-capable cell picker. Web sends ArrowUp/Down/Enter/Tab/Escape; mobile still gets native text entry and tap selection.
function CellPicker({ value, placeholder, options, onPick, onNext, inputRef, testID }: PickerProps) {
  const [open, setOpen] = useState(false); const [query, setQuery] = useState(''); const [at, setAt] = useState(0);
  const shown = useMemo(() => { const q = (open ? query : value).trim().toLowerCase(); return q ? options.filter((x) => x.label.toLowerCase().includes(q)) : options; }, [open, query, value, options]);
  const choose = (id: string) => { onPick(id); setOpen(false); setQuery(''); setAt(0); };
  return <View style={styles.cellPicker}>
    <TextInput ref={inputRef} value={open ? query : value} onFocus={() => { setOpen(true); setQuery(value); }} onChangeText={(v) => { setOpen(true); setQuery(v); setAt(0); }} placeholder={placeholder} style={styles.input} testID={testID}
      onKeyPress={(e) => { const k = e.nativeEvent.key; if (k === 'ArrowDown') { setOpen(true); setAt((n) => Math.min(n + 1, Math.max(0, shown.length - 1))); } else if (k === 'ArrowUp') setAt((n) => Math.max(0, n - 1)); else if (k === 'Escape') setOpen(false); else if (k === 'Enter') { if (open && shown[at]) choose(shown[at].id); else onNext(false); } else if (k === 'Tab') { setOpen(false); onNext(Boolean((e.nativeEvent as unknown as { shiftKey?: boolean }).shiftKey)); } }} />
    {open && shown.length ? <View style={styles.menu}>{shown.slice(0, 8).map((x, i) => <Pressable key={x.id} onPress={() => choose(x.id)} style={[styles.option, i === at && styles.optionOn]}><Text numberOfLines={1}>{x.label}</Text></Pressable>)}</View> : null}
  </View>;
}

export function MrSpreadsheet({ items, value, onChange }: Props) {
  const refs = useRef<Record<string, Record<string, ComponentRef<typeof TextInput> | null>>>({});
  const rows = value.length ? value : [newMrGridRow()];
  const boqs = useMemo(() => [...new Map(items.map((i) => [i.boqId ?? '', i.boqNumber ?? 'BOQ-001'])).entries()].filter(([id]) => id).map(([id, label]) => ({ id, label })), [items]);
  const put = (key: string, patch: Partial<MrGridRow>) => onChange(rows.map((r) => r.key === key ? { ...r, ...patch } : r));
  const drop = (key: string) => onChange(rows.length === 1 ? [newMrGridRow()] : rows.filter((r) => r.key !== key));
  const add = () => onChange([...rows, newMrGridRow()]);
  const focus = (row: MrGridRow, col: string, back = false) => {
    const index = rows.findIndex((r) => r.key === row.key); const columns = ['boq', 'material', 'specification', 'make', 'qty', 'remark']; const at = columns.indexOf(col);
    const next = at + (back ? -1 : 1);
    if (next >= 0 && next < columns.length) refs.current[row.key]?.[columns[next]]?.focus();
    else if (!back) refs.current[rows[index + 1]?.key ?? '']?.boq?.focus();
    else refs.current[rows[index - 1]?.key ?? '']?.remark?.focus();
  };
  const image = async (r: MrGridRow) => { const f = await pickImage(); if (f && !r.images.some((x) => x.name === f.name)) put(r.key, { images: [...r.images, f] }); };
  return <ScrollView horizontal contentContainerStyle={styles.scroll} testID="mr-spreadsheet"><View style={styles.table}>
    <View style={[styles.tr, styles.head]}>{['Serial No', 'BOQ Number', 'Material Description', 'Approved Supplier / Make', 'Unit', 'Quantity', 'Remark', 'Reference', ''].map((h) => <Text key={h} style={styles.th}>{h}</Text>)}</View>
    {rows.map((r, index) => {
      const materialOptions = items.filter((i) => i.boqId === r.boqId).map((i) => ({ id: i.workOrderItemId, label: `${i.serialNo} · ${i.description}` }));
      const item = items.find((i) => i.workOrderItemId === r.workOrderItemId); const excess = (parseNumber(r.qty) ?? 0) > Math.max(0, item?.balance ?? 0);
      const setRef = (col: string) => (x: ComponentRef<typeof TextInput> | null) => { (refs.current[r.key] ??= {})[col] = x; };
      return <View key={r.key} style={[styles.tr, excess && styles.excess]} testID={`mr-grid-row-${index + 1}`}>
        <Text style={styles.serial}>{index + 1}</Text>
        <CellPicker inputRef={setRef('boq')} value={boqs.find((b) => b.id === r.boqId)?.label ?? ''} placeholder="Search BOQ" options={boqs} onPick={(id) => put(r.key, { boqId: id, workOrderItemId: '' })} onNext={(back) => focus(r, 'boq', back)} testID={`mr-boq-${index + 1}`} />
        <View style={styles.cellPicker}>
          <CellPicker inputRef={setRef('material')} value={item ? `${item.serialNo} · ${item.description}` : ''} placeholder={r.boqId ? 'Search material' : 'Select BOQ first'} options={materialOptions} onPick={(id) => put(r.key, { workOrderItemId: id })} onNext={(back) => focus(r, 'material', back)} testID={`mr-material-${index + 1}`} />
          <TextInput ref={setRef('specification')} value={r.specification} onChangeText={(specification) => put(r.key, { specification })} onKeyPress={(e) => { if (e.nativeEvent.key === 'Enter' || e.nativeEvent.key === 'Tab') focus(r, 'specification', Boolean((e.nativeEvent as unknown as { shiftKey?: boolean }).shiftKey)); }} placeholder="Specification" accessibilityLabel={`Specification for row ${index + 1}`} style={styles.input} testID={`mr-spec-${index + 1}`} />
        </View>
        <TextInput ref={setRef('make')} value={r.make} onChangeText={(make) => put(r.key, { make })} onKeyPress={(e) => { if (e.nativeEvent.key === 'Enter' || e.nativeEvent.key === 'Tab') focus(r, 'make', Boolean((e.nativeEvent as unknown as { shiftKey?: boolean }).shiftKey)); }} style={styles.input} placeholder="Make" testID={`mr-make-${index + 1}`} />
        <Text style={styles.unit}>{item?.unit ?? '—'}</Text>
        <View><TextInput ref={setRef('qty')} value={r.qty} onChangeText={(qty) => put(r.key, { qty })} keyboardType="decimal-pad" onKeyPress={(e) => { if (e.nativeEvent.key === 'Enter' || e.nativeEvent.key === 'Tab') focus(r, 'qty', Boolean((e.nativeEvent as unknown as { shiftKey?: boolean }).shiftKey)); }} style={[styles.input, excess && styles.qtyExcess]} placeholder="0" testID={`mr-qty-${index + 1}`} />{excess ? <Text style={styles.over}>{formatNumber((parseNumber(r.qty) ?? 0) - Math.max(0, item?.balance ?? 0))} over</Text> : null}</View>
        <TextInput ref={setRef('remark')} value={r.remark} onChangeText={(remark) => put(r.key, { remark })} onKeyPress={(e) => { if (e.nativeEvent.key === 'Enter' || e.nativeEvent.key === 'Tab') focus(r, 'remark', Boolean((e.nativeEvent as unknown as { shiftKey?: boolean }).shiftKey)); }} style={styles.input} placeholder="Remark" testID={`mr-remark-${index + 1}`} />
        <View style={styles.refs}><Button title="+ Image" variant="ghost" onPress={() => void image(r)} testID={`mr-image-${index + 1}`} />{r.images.map((f, i) => <View key={`${f.name}-${i}`} style={styles.file}><Text numberOfLines={1} style={styles.fileText}>{f.name}</Text><Button title="×" variant="ghost" onPress={() => put(r.key, { images: r.images.filter((_, n) => n !== i) })} /></View>)}</View>
        <Button title="Delete" variant="ghost" onPress={() => drop(r.key)} testID={`mr-delete-${index + 1}`} />
      </View>;
    })}
    <Button title="+ Add row" variant="outline" onPress={add} testID="mr-add-row" />
  </View></ScrollView>;
}

const styles = StyleSheet.create({ scroll: { paddingBottom: spacing.sm }, table: { minWidth: 1120, gap: 1 }, tr: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, padding: 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }, head: { backgroundColor: colors.surfaceAlt }, th: { width: 130, fontSize: 12, fontWeight: '800', color: colors.text }, serial: { width: 60, paddingTop: 11, textAlign: 'center', fontWeight: '700' }, cellPicker: { width: 150, zIndex: 2 }, input: { width: 140, minHeight: 40, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 8, color: colors.text, backgroundColor: colors.surface }, unit: { width: 70, paddingTop: 11, textAlign: 'center', color: colors.textMuted }, menu: { position: 'absolute', top: 42, left: 0, width: 230, maxHeight: 260, zIndex: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, backgroundColor: colors.surface }, option: { padding: 8, borderBottomWidth: 1, borderColor: colors.border }, optionOn: { backgroundColor: '#DBEAFE' }, refs: { width: 170, gap: 3 }, file: { flexDirection: 'row', alignItems: 'center', width: 170 }, fileText: { flex: 1, fontSize: 11 }, excess: { backgroundColor: '#FEF2F2', borderColor: colors.danger }, qtyExcess: { borderColor: colors.danger }, over: { fontSize: 11, color: colors.danger, fontWeight: '700' } });
