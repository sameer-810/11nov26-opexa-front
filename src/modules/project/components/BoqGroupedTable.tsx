import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import type { BoqItemInput, BoqSummary, BoqViewLine } from '../types';
import { BoqLineHistory } from './BoqLineHistory';
import { useBoqItemDraft } from './useBoqItemDraft';

// Below this width the sheet becomes one card per line (and the BOQ panel edits in its own form instead).
export const BOQ_WIDE_MIN = 700;

// Inline editing on the wide sheet: the tapped row turns into inputs in place (Excel-like). Only the Tendering cells edit.
export type BoqInline = {
  editingId: string | null;
  onStart: (line: BoqViewLine) => void;
  onSave: (line: BoqViewLine, input: BoqItemInput) => Promise<void>;
  onCancel: () => void;
  onDelete: (line: BoqViewLine) => Promise<void>;
};

type Props = { lines: BoqViewLine[]; summary?: BoqSummary; onPressItem?: (line: BoqViewLine) => void; inline?: BoqInline };
type Col = { key: keyof BoqViewLine; label: string; width: number; kind: 'text' | 'qty' | 'money' };
type Group = { key: 'tender' | 'variation' | 'execution'; label: string; tone: string; cols: Col[] };
type EditKey = 'serialNo' | 'itemCode' | 'description' | 'quantity' | 'unit' | 'rate';
const EDITABLE: Partial<Record<keyof BoqViewLine, EditKey>> = { serialNo: 'serialNo', itemCode: 'itemCode', description: 'description', quantity: 'quantity', unit: 'unit', rate: 'rate' };

// The client's BOQ sheet: Tendering (the BOQ as awarded) | Variation (approved plus / minus) | Execution (approved measurement).
const GROUPS: Group[] = [
  { key: 'tender', label: 'TENDERING', tone: '#CCE9F2', cols: [
    { key: 'serialNo', label: 'Sr. No.', width: 64, kind: 'text' }, { key: 'description', label: 'Description', width: 280, kind: 'text' },
    { key: 'unit', label: 'Unit', width: 64, kind: 'text' }, { key: 'quantity', label: 'Quantity', width: 90, kind: 'qty' },
    { key: 'rate', label: 'Unit Price', width: 110, kind: 'money' }, { key: 'itemCode', label: 'BOQ No.', width: 90, kind: 'text' },
    { key: 'amount', label: 'Total Amount', width: 130, kind: 'money' },
  ] },
  { key: 'variation', label: 'VARIATION', tone: '#FEF3C7', cols: [
    { key: 'variationQty', label: 'Variation Qty', width: 100, kind: 'qty' },
    { key: 'variationAmount', label: 'Variation Total', width: 130, kind: 'money' },
    { key: 'variationRemark', label: 'Variation Remark', width: 220, kind: 'text' },
  ] },
  { key: 'execution', label: 'EXECUTION', tone: '#DCFCE7', cols: [
    { key: 'executionQty', label: 'Execution Qty', width: 100, kind: 'qty' },
    { key: 'executionAmount', label: 'Execution Total', width: 130, kind: 'money' },
    { key: 'executionRemark', label: 'Execution Remark', width: 220, kind: 'text' },
  ] },
];

const signed = (n: number) => `${n > 0 ? '+' : ''}${formatNumber(n)}`;
function cell(l: BoqViewLine, c: Col): string {
  const v = l[c.key];
  if (v === null || v === undefined || v === '') return '—';
  if (c.key === 'variationQty') return Number(v) === 0 ? '—' : signed(Number(v));
  if (c.kind === 'qty') return formatNumber(Number(v));
  if (c.kind === 'money') return formatMoney(Number(v));
  return String(v);
}

// One screen, three groups (decision D1: execution = approved measurement). Wide screens get the sheet (scrolls sideways),
// phones one card per line. Money columns are left out for people who may not see rates (the server removes them).
export function BoqGroupedTable({ lines, summary, onPressItem, inline }: Props) {
  const { width } = useWindowDimensions();
  const money = lines.some((l) => l.rate !== undefined);
  const groups = GROUPS.map((g) => ({ ...g, cols: g.cols.filter((c) => money || c.kind !== 'money') }));
  const pressFor = (l: BoqViewLine) => (inline ? () => inline.onStart(l) : onPressItem ? () => onPressItem(l) : undefined);

  const body = width < BOQ_WIDE_MIN ? (
    <View style={styles.cards} testID="boq-grouped-cards">
      {lines.map((l) => (
        <Pressable key={l.id} onPress={onPressItem ? () => onPressItem(l) : undefined} disabled={!onPressItem} style={({ pressed }) => [styles.card, pressed && styles.pressed]} testID={`boqg-row-${l.serialNo}`}>
          <Text style={styles.cardTitle}>{l.serialNo}. {l.description}</Text>
          {groups.map((g) => (
            <View key={g.key} style={[styles.cardGroup, { backgroundColor: g.tone }]}>
              <Text style={styles.groupLabel}>{g.label}</Text>
              {g.cols.filter((c) => !['serialNo', 'description'].includes(c.key)).map((c) => (
                <View key={c.key} style={styles.pair}>
                  <Text style={styles.pairLabel}>{c.label}</Text>
                  <Text style={styles.pairValue}>{cell(l, c)}{c.kind === 'qty' && cell(l, c) !== '—' ? ` ${l.unit}` : ''}</Text>
                </View>
              ))}
            </View>
          ))}
        </Pressable>
      ))}
    </View>
  ) : (
    <ScrollView horizontal testID="boq-grouped-table">
      <View style={styles.table}>
        <View style={styles.row}>
          {groups.map((g) => (
            <Text key={g.key} style={[styles.groupHead, { width: g.cols.reduce((s, c) => s + c.width, 0), backgroundColor: g.tone }]} testID={`boqg-group-${g.key}`}>{g.label}</Text>
          ))}
        </View>
        <View style={[styles.row, styles.head]}>
          {groups.flatMap((g) => g.cols.map((c) => (
            <Text key={c.key} style={[styles.th, { width: c.width }, c.kind !== 'text' && styles.right]} testID={`boqg-col-${c.key}`}>{c.label}</Text>
          )))}
        </View>
        {lines.map((l) => (inline && inline.editingId === l.id ? (
          <InlineRow key={l.id} line={l} groups={groups} inline={inline} />
        ) : (
          <Pressable key={l.id} onPress={pressFor(l)} disabled={!pressFor(l)} style={({ pressed }) => [styles.row, pressed && styles.pressed]} testID={`boqg-row-${l.serialNo}`}>
            {groups.flatMap((g) => g.cols.map((c) => (
              <Text key={c.key} style={[styles.td, { width: c.width }, c.kind !== 'text' && styles.right, c.key === 'variationQty' && Number(l.variationQty) < 0 && styles.minus]} numberOfLines={2}>{cell(l, c)}</Text>
            )))}
          </Pressable>
        )))}
      </View>
    </ScrollView>
  );

  return (
    <View style={styles.gap}>
      {body}
      {summary ? <BoqSummaryTable summary={summary} money={money} /> : null}
    </View>
  );
}

// One line in edit mode: its Tendering cells become inputs in place (Total follows Qty × Unit Price as you type).
// Tab moves between cells (the browser's focus order), Enter saves, Escape cancels. Variation and Execution stay read-only.
function InlineRow({ line, groups, inline }: { line: BoqViewLine; groups: Group[]; inline: BoqInline }) {
  const { form, set, errors, error, setError, busy, setBusy, save } = useBoqItemDraft({ initial: line, format: 'sitc', onSave: (input) => inline.onSave(line, input) });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const total = formatMoney((parseNumber(form.quantity) ?? 0) * (parseNumber(form.rate) ?? 0));
  const onKey = (e: { nativeEvent: { key: string } }) => { if (e.nativeEvent.key === 'Escape') inline.onCancel(); };
  const remove = async () => {
    setBusy('delete');
    try {
      await inline.onDelete(line);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
      setBusy('');
    }
  };
  const field = (k: EditKey, c: Col) => {
    const numeric = k === 'quantity' || k === 'rate';
    return (
      <TextInput
        key={c.key}
        testID={`inline-${k}`}
        accessibilityLabel={c.label}
        value={form[k]}
        onChangeText={set(k)}
        onSubmitEditing={() => void save()}
        onKeyPress={onKey}
        autoFocus={k === 'quantity'}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        style={[styles.editInput, { width: c.width }, numeric && styles.right, errors[k] && styles.editError]}
      />
    );
  };

  return (
    <View testID={`boqg-edit-${line.serialNo}`}>
      <View style={[styles.row, styles.editRow]}>
        {groups.flatMap((g) => g.cols.map((c) => {
          const k = g.key === 'tender' ? EDITABLE[c.key] : undefined;
          if (k) return field(k, c);
          const value = c.key === 'amount' ? total : cell(line, c);
          return <Text key={c.key} style={[styles.td, { width: c.width }, c.kind !== 'text' && styles.right]} numberOfLines={2}>{value}</Text>;
        }))}
      </View>
      <View style={styles.editBar}>
        {error ? <ErrorBanner message={error} testID="boqg-inline-error" /> : null}
        {Object.keys(errors).length ? <Text style={styles.editHint}>Check the highlighted cells.</Text> : null}
        <View style={styles.editActions}>
          <View style={styles.remarks}>
            <Text style={styles.remarksLabel}>Remarks</Text>
            <TextInput value={form.remarks} onChangeText={set('remarks')} onSubmitEditing={() => void save()} onKeyPress={onKey} maxLength={500} accessibilityLabel="Remarks" testID="inline-remarks" style={[styles.editInput, styles.remarksInput]} />
          </View>
          <Button title="Save item" onPress={() => void save()} loading={busy === 'save'} testID="inline-save" />
          <Button title="Cancel" variant="ghost" onPress={inline.onCancel} testID="inline-cancel" />
          {confirmDelete
            ? <Button title="Yes, delete this item" onPress={remove} loading={busy === 'delete'} style={styles.danger} testID="inline-confirm-delete" />
            : <Button title="Delete" variant="ghost" onPress={() => setConfirmDelete(true)} testID="inline-delete" />}
          <Button title={historyOpen ? 'Hide line history' : 'Line history'} variant="ghost" onPress={() => setHistoryOpen((o) => !o)} testID="inline-history" />
        </View>
        {historyOpen ? <BoqLineHistory itemId={line.id} /> : null}
      </View>
    </View>
  );
}

// Totals at the bottom: tender, approved variation, revised (tender + variation), execution, and what remains to execute.
function BoqSummaryTable({ summary, money }: { summary: BoqSummary; money: boolean }) {
  const rows: Array<[string, { qty: number; amount?: number }, string]> = [
    ['Tendering Total', summary.tender, 'tender'], ['Variation Total', summary.variation, 'variation'], ['Revised BOQ Total', summary.revised, 'revised'],
    ['Execution Total', summary.execution, 'execution'], ['Remaining', summary.remaining, 'remaining'],
  ];
  return (
    <View style={styles.summary} testID="boq-summary">
      <View style={[styles.row, styles.head]}>
        <Text style={[styles.th, styles.sumLabel]}>Summary</Text>
        <Text style={[styles.th, styles.sumNum, styles.right]}>Quantity</Text>
        {money ? <Text style={[styles.th, styles.sumNum, styles.right]}>Amount</Text> : null}
      </View>
      {rows.map(([label, v, key]) => (
        <View key={key} style={[styles.row, key === 'revised' && styles.strong]} testID={`boq-sum-${key}`}>
          <Text style={[styles.td, styles.sumLabel]}>{label}</Text>
          <Text style={[styles.td, styles.sumNum, styles.right]}>{key === 'variation' ? signed(v.qty) : formatNumber(v.qty)}</Text>
          {money ? <Text style={[styles.td, styles.sumNum, styles.right]}>{v.amount === undefined ? '—' : formatMoney(v.amount)}</Text> : null}
        </View>
      ))}
      <Text style={styles.note}>Quantities add up all lines (mixed units). Execution is the approved measurement; billing never changes it.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  table: { borderWidth: 1, borderRightWidth: 0, borderColor: colors.border, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surface },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, minHeight: 38, alignItems: 'center' },
  head: { backgroundColor: colors.surfaceAlt },
  groupHead: { fontSize: 13, fontWeight: '800', color: colors.text, textAlign: 'center', paddingVertical: 6, letterSpacing: 1, borderRightWidth: 1, borderColor: colors.border },
  pressed: { backgroundColor: '#E6F4F8' },
  th: { fontSize: 13, fontWeight: '700', color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 8, borderRightWidth: 1, borderColor: colors.border, alignSelf: 'stretch' },
  td: { fontSize: 14, color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 8, borderRightWidth: 1, borderColor: colors.border, alignSelf: 'stretch' },
  right: { textAlign: 'right' },
  minus: { color: colors.danger, fontWeight: '700' },
  cards: { gap: spacing.sm },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  cardGroup: { borderRadius: radius.md, padding: spacing.sm, gap: 2 },
  groupLabel: { fontSize: 12, fontWeight: '800', color: colors.text, letterSpacing: 1 },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  pairLabel: { fontSize: 13, color: colors.textMuted, flexShrink: 1 },
  pairValue: { fontSize: 14, color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  summary: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', maxWidth: 560 },
  sumLabel: { flex: 2 },
  sumNum: { flex: 1 },
  strong: { backgroundColor: colors.surfaceAlt },
  note: { fontSize: 12, color: colors.textMuted, padding: spacing.sm },
  editRow: { backgroundColor: '#EEF8FB', minHeight: 44 },
  editInput: { fontSize: 14, color: colors.text, paddingHorizontal: 6, paddingVertical: 6, margin: 3, borderWidth: 1, borderColor: colors.primary, borderRadius: 4, backgroundColor: colors.surface },
  editError: { borderColor: colors.danger, backgroundColor: '#FEF2F2' },
  editBar: { gap: spacing.sm, padding: spacing.sm, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: '#F8FAFC' },
  editActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  editHint: { fontSize: 12, color: colors.danger },
  remarks: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexGrow: 1, minWidth: 240 },
  remarksLabel: { fontSize: 13, color: colors.textMuted },
  remarksInput: { flex: 1, minWidth: 160 },
  danger: { backgroundColor: colors.danger },
});
