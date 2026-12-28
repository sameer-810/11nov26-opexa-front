import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { parseNumber } from '../../../shared/format';
import { useUnits } from '../../../shared/units';
import { Button } from '../../../shared/ui/Button';
import { CellPicker } from '../../../shared/ui/CellPicker';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { Icon } from '../../../shared/ui/Icon';
import { Panel, useWide } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { UnitField } from '../../../shared/ui/UnitField';
import { rupees } from '../../invoice/money';

export type QuoteRow = { description: string; unit: string; qty: string; rate: string };
export const blankRow = (): QuoteRow => ({ description: '', unit: 'Nos', qty: '', rate: '' });
export const amountOf = (r: QuoteRow) => (parseNumber(r.qty) ?? 0) * (parseNumber(r.rate) ?? 0);

// The price list: one table to type in on a computer, one card for each item on a phone.
export function QuoteLines({ rows, onChange, foot }: { rows: QuoteRow[]; onChange: (rows: QuoteRow[]) => void; foot: ReactNode }) {
  const wide = useWide(900);
  const units = useUnits();
  const add = () => onChange([...rows, blankRow()]);
  const nav = useEnterNav(add);
  const set = (i: number, k: keyof QuoteRow) => (v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const remove = (i: number) => (rows.length > 1 ? (
    <Pressable onPress={() => onChange(rows.filter((_, j) => j !== i))} style={styles.trash} accessibilityRole="button" accessibilityLabel={`Remove item ${i + 1}`} testID={`qf-remove-${i}`}><Icon name="trash" size={18} color={colors.textMuted} /></Pressable>
  ) : null);
  const addButton = <Button title="Add Item" icon="plus" variant="outline" onPress={add} testID="qf-add" style={styles.self} />;

  if (!wide) return (
    <>
      {rows.map((r, i) => (
        <Panel key={i} title={`Item ${i + 1}`} right={remove(i)} testID={`qf-line-${i}`}>
          <TextField label="Item" value={r.description} onChangeText={set(i, 'description')} testID={`qf-desc-${i}`} />
          <View style={styles.three}>
            <View style={styles.third}><UnitField label="Unit" value={r.unit} onChangeText={set(i, 'unit')} testID={`qf-unit-${i}`} /></View>
            <View style={styles.third}><TextField label="Qty" value={r.qty} onChangeText={set(i, 'qty')} keyboardType="decimal-pad" testID={`qf-qty-${i}`} /></View>
            <View style={styles.third}><TextField label="Rate" value={r.rate} onChangeText={set(i, 'rate')} keyboardType="decimal-pad" testID={`qf-rate-${i}`} /></View>
          </View>
          <View style={styles.between}><Text style={styles.text}>Amount</Text><Text style={styles.b}>{rupees(amountOf(r))}</Text></View>
        </Panel>
      ))}
      {addButton}
      <Panel>{foot}</Panel>
    </>
  );

  const input = (i: number, col: number, k: 'description' | 'qty' | 'rate', id: string, name: string) => (
    <TextInput {...nav.cell(i, col)} value={rows[i][k]} onChangeText={set(i, k)} inputMode={k === 'description' ? 'text' : 'decimal'} accessibilityLabel={`${name}, item ${i + 1}`} style={[styles.input, k !== 'description' && styles.right]} testID={`qf-${id}-${i}`} />
  );
  return (
    <Panel flush>
      <View role="table">
        <View role="row" style={styles.row}>
          {[['Item', styles.item], ['Unit', styles.unit], ['Qty', styles.num], ['Rate', styles.num], ['Amount', styles.amount]].map(([t, w]) => <Text key={t as string} role="columnheader" style={[styles.head, w as object, w !== styles.item && w !== styles.unit && styles.right]}>{t as string}</Text>)}
          <View style={styles.end} />
        </View>
        {rows.map((r, i) => (
          <View key={i} role="row" style={[styles.row, styles.line]} testID={`qf-line-${i}`}>
            <View role="cell" style={styles.item}>{input(i, 0, 'description', 'desc', 'Item')}</View>
            <View role="cell" style={styles.unit}><CellPicker value={r.unit} options={units.map((u) => ({ id: u.code, label: u.code, hint: u.name }))} onPick={set(i, 'unit')} onText={set(i, 'unit')} onNext={() => nav.move(i, 1)} inputRef={nav.ref(i, 1)} accessibilityLabel={`Unit, item ${i + 1}`} testID={`qf-unit-${i}`} style={styles.full} inputStyle={styles.input} /></View>
            <View role="cell" style={styles.num}>{input(i, 2, 'qty', 'qty', 'Quantity')}</View>
            <View role="cell" style={styles.num}>{input(i, 3, 'rate', 'rate', 'Rate')}</View>
            <Text role="cell" style={[styles.text, styles.amount, styles.right]}>{rupees(amountOf(r))}</Text>
            <View role="cell" style={styles.end}>{remove(i)}</View>
          </View>
        ))}
      </View>
      <View style={styles.foot}>{foot}</View>
      <View style={styles.add}>{addButton}</View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, minHeight: 46 },
  line: { borderTopWidth: 1, borderColor: colors.border, minHeight: 56 },
  head: { fontSize: 14, fontWeight: '500', color: colors.textMuted, paddingHorizontal: 9 },
  item: { flex: 1, minWidth: 0 },
  unit: { width: 90 },
  num: { width: 105 },
  amount: { width: 115 },
  end: { width: 44, alignItems: 'center' },
  full: { width: '100%' },
  input: { width: '100%', minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 8, fontSize: 15, color: colors.text, backgroundColor: colors.surface },
  right: { textAlign: 'right' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  trash: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  self: { alignSelf: 'flex-start' },
  foot: { borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt, paddingLeft: 23, paddingRight: 66, paddingVertical: 14 },
  add: { padding: 14 },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  three: { flexDirection: 'row', gap: 10 },
  third: { flex: 1, minWidth: 0 },
});
