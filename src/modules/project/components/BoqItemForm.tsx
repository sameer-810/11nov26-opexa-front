import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, radius, spacing } from '../../../shared/designSystem';
import type { ItemForm } from '../project.validation';
import { LINE_APPROVAL_LABEL, type BoqFormat, type BoqItemInput } from '../types';
import { unitCodes, useUnits } from '../../../shared/units';
import type { BoqLine } from './BoqTable';
import { BoqLineHistory } from './BoqLineHistory';
import { useBoqItemDraft } from './useBoqItemDraft';

type Props = {
  initial?: BoqLine;
  format?: BoqFormat;
  money?: boolean; // false: this person may not see or set rates
  suggestedSerial?: string;
  onSave: (input: BoqItemInput) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
  onDuplicate?: () => Promise<void>;
};

export function BoqItemForm({ initial, format = 'sitc', suggestedSerial, onSave, onCancel, onDelete, onDuplicate, money = true }: Props) {
  const { form, set, errors, error, setError, busy, setBusy, save, split, converts } = useBoqItemDraft({ initial, format, suggestedSerial, onSave, money });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [unitOpen, setUnitOpen] = useState(false);
  // Where the Unit cell sits (inside the sideways-scrolling table), so its list opens right under it.
  const [unitCell, setUnitCell] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const [rowY, setRowY] = useState(0);
  const [scrollX, setScrollX] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);

  const remove = async () => {
    if (!onDelete) return;
    setBusy('delete');
    try {
      await onDelete();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
      setBusy('');
    }
  };

  // The central unit catalogue; an item saved with a unit outside it (imported, or since switched off) keeps it as a choice.
  const unitOptions = unitCodes(useUnits(), form.unit);
  const qty = parseNumber(form.quantity) ?? 0;
  const amt = (r: string) => formatMoney(qty * (parseNumber(r) ?? 0));
  const input = (k: keyof ItemForm, label: string, testID: string, width: number, num = false) => ({ k, label, testID, width, num });
  // Same column order and names as the BOQ sheet; totals are worked out as you type.
  const cells: Array<ReturnType<typeof input> | { label: string; width: number; value: string; testID: string }> = [
    input('serialNo', 'SR. NO.', 'bi-serial', 70),
    input('itemCode', 'Item code', 'bi-item-code', 100),
    input('description', 'Description', 'bi-desc', 300),
    input('specification', 'Specification', 'bi-spec', 240),
    input('quantity', 'Qty', 'bi-qty', 90, true),
    input('unit', 'Unit', 'bi-unit', 80),
    ...(!money ? [] : split
      ? [
          input('supplyRate', 'Unit supply rate (₹)', 'bi-supply-rate', 130, true),
          input('installationRate', 'Unit install. rate (₹)', 'bi-installation-rate', 130, true),
          { label: 'Total supply', width: 125, value: amt(form.supplyRate), testID: 'bi-total-supply' },
          { label: 'Total install.', width: 125, value: amt(form.installationRate), testID: 'bi-total-install' },
          { label: 'Total', width: 125, value: formatMoney(qty * ((parseNumber(form.supplyRate) ?? 0) + (parseNumber(form.installationRate) ?? 0))), testID: 'bi-total' },
        ]
      : [input('rate', 'SITC rate (₹)', 'bi-rate', 130, true), { label: 'Total', width: 125, value: amt(form.rate), testID: 'bi-total' }]),
    input('remarks', 'Remarks', 'bi-remarks', 200),
    // Editing a line shows its tracked quantities; they come from approvals and site records, not from this form.
    ...(initial?.approvalStatus ? [
      { label: 'Original BOQ qty', width: 110, value: qtyText(initial.originalQty), testID: 'bi-original-qty' },
      { label: 'MD-approved qty', width: 110, value: qtyText(initial.boqApprovedQty), testID: 'bi-approved-qty' },
      { label: 'Variation qty', width: 100, value: qtyText(initial.variationQty), testID: 'bi-variation-qty' },
      { label: 'Execution qty', width: 100, value: qtyText(initial.executedQty), testID: 'bi-executed-qty' },
      { label: 'Remaining qty', width: 100, value: qtyText(initial.remainingQty), testID: 'bi-remaining-qty' },
      { label: 'Approval status', width: 150, value: LINE_APPROVAL_LABEL[initial.approvalStatus], testID: 'bi-approval-status' },
    ] : []),
  ];
  const shownErrors = cells.flatMap((c) => ('k' in c && errors[c.k] ? [{ ...c, message: errors[c.k] as string }] : []));

  return (
    <View style={styles.box} testID="boq-item-form">
      <Text style={styles.title}>{initial ? `Edit item ${initial.serialNo}` : 'Add BOQ item'}</Text>
      {error ? <ErrorBanner message={error} testID="boq-item-error" /> : null}
      {converts && initial ? <Text testID="boq-item-converts" style={styles.placeholder}>{`Quantity and rate will be converted from ${initial.unit} to ${form.unit} when you save, keeping the amount. Type a new quantity to set your own.`}</Text> : null}
      <View style={styles.tableWrap}>
      <ScrollView horizontal onScroll={(e) => setScrollX(e.nativeEvent.contentOffset.x)} scrollEventThrottle={16}>
        <View style={styles.table}>
          <View style={[styles.row, styles.head]}>
            {cells.map((c) => <Text key={c.label} style={[styles.th, { width: c.width }]}>{c.label}</Text>)}
          </View>
          <View style={styles.row} onLayout={(e) => setRowY(e.nativeEvent.layout.y)}>
            {cells.map((c) => ('k' in c ? (c.k === 'unit' ? (
              <Pressable
                key={c.label}
                testID={c.testID}
                accessibilityRole="button"
                accessibilityLabel={`Unit: ${form.unit || 'not chosen'}`}
                accessibilityState={{ expanded: unitOpen }}
                onPress={() => setUnitOpen((o) => !o)}
                onLayout={(e) => { const l = e.nativeEvent.layout; setUnitCell({ x: l.x, y: l.y, w: l.width, h: l.height }); }}
                style={[styles.input, styles.select, { width: c.width }, errors.unit ? styles.inputError : null]}
              >
                <Text style={form.unit ? styles.selectText : styles.placeholder}>{form.unit || 'Choose'}</Text>
                <Text style={styles.placeholder}>▾</Text>
              </Pressable>
            ) : (
              <TextInput
                key={c.label}
                testID={c.testID}
                accessibilityLabel={c.label}
                value={form[c.k]}
                onChangeText={set(c.k)}
                keyboardType={c.num ? 'decimal-pad' : 'default'}
                maxLength={c.k === 'remarks' ? 500 : undefined}
                style={[styles.input, { width: c.width }, c.num && styles.right, errors[c.k] ? styles.inputError : null]}
              />
            )) : (
              <Text key={c.label} style={[styles.td, styles.right, { width: c.width }]} testID={c.testID}>{c.value}</Text>
            )))}
          </View>
        </View>
      </ScrollView>
      {unitOpen ? (
        <View style={[styles.menu, { top: rowY + unitCell.y + unitCell.h + 1, left: unitCell.x - scrollX, minWidth: Math.max(unitCell.w, 110) }]} accessibilityRole="menu" testID="bi-unit-menu">
          {unitOptions.map((u) => (
            <Pressable
              key={u}
              accessibilityRole="menuitem"
              accessibilityState={{ selected: u === form.unit }}
              onPress={() => { set('unit')(u); setUnitOpen(false); }}
              style={({ pressed }) => [styles.option, u === form.unit && styles.optionOn, pressed && styles.optionOn]}
              testID={`bi-unit-${u}`}
            >
              <Text style={styles.selectText}>{u}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      </View>
      {shownErrors.map((e) => <Text key={e.label} style={styles.error} testID={`${e.testID}-error`}>{e.label}: {e.message}</Text>)}
      <View style={styles.actions}>
        <Button title={initial ? 'Save item' : 'Add item'} onPress={save} loading={busy === 'save'} testID="bi-save" />
        <Button title="Cancel" variant="ghost" onPress={onCancel} />
        {onDuplicate ? <Button title="Duplicate" variant="ghost" onPress={() => void onDuplicate()} testID="bi-duplicate" /> : null}
        {onDelete && !confirmDelete ? <Button title="Delete" variant="ghost" onPress={() => setConfirmDelete(true)} testID="bi-delete" /> : null}
        {initial ? <Button title={historyOpen ? 'Hide line history' : 'Line history'} variant="ghost" onPress={() => setHistoryOpen((o) => !o)} testID="bi-history" /> : null}
        {onDelete && confirmDelete ? (
          <Button title="Yes, delete this item" onPress={remove} loading={busy === 'delete'} style={styles.danger} testID="bi-confirm-delete" />
        ) : null}
      </View>
      {historyOpen && initial ? <BoqLineHistory itemId={initial.id} /> : null}
    </View>
  );
}

const qtyText = (v: number | null | undefined) => (v === null || v === undefined ? '—' : formatNumber(v));

const styles = StyleSheet.create({
  // zIndex: the Unit list hangs below the box, so the whole box must sit above the BOQ table that follows it.
  box: { position: 'relative', zIndex: 50, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md, backgroundColor: '#F8FAFC' },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  head: { backgroundColor: colors.surfaceAlt, borderBottomWidth: 1, borderBottomColor: colors.border },
  th: { fontSize: 13, fontWeight: '700', color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 8 },
  td: { fontSize: 14, color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 10, backgroundColor: colors.surfaceAlt },
  input: { fontSize: 14, color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 10, borderRightWidth: 1, borderRightColor: colors.border },
  inputError: { backgroundColor: '#FEF2F2', borderColor: colors.danger, borderWidth: 1 },
  right: { textAlign: 'right' },
  error: { fontSize: 13, color: colors.danger },
  select: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectText: { fontSize: 14, color: colors.text },
  placeholder: { fontSize: 14, color: '#475569' },
  // Floats over the content below (like a native select) instead of pushing it down.
  tableWrap: { position: 'relative', zIndex: 20 },
  menu: { position: 'absolute', zIndex: 30, borderWidth: 1, borderColor: colors.border, borderRadius: 6, backgroundColor: colors.surface, paddingVertical: 2, boxShadow: '0px 6px 16px rgba(15,23,42,0.16)' },
  option: { paddingHorizontal: 10, paddingVertical: 5 },
  optionOn: { backgroundColor: colors.surfaceAlt },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  danger: { backgroundColor: colors.danger },
});
