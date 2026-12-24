import { StyleSheet, Text, TextInput, View } from 'react-native';
import { formatNumber, parseNumber } from '../../../shared/format';
import { TextField } from '../../../shared/ui/TextField';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { colors, radius, spacing } from '../../../shared/designSystem';
import type { BalanceRow } from '../types';
import { MakeRemarkFields, type MakeRemark } from './MakeRemarkFields';

export type BoqEntry = { qty: string; specification: string } & MakeRemark;

type Props = { rows: BalanceRow[]; value: Record<string, BoqEntry>; onChange: (id: string, entry: BoqEntry) => void };

// One BOQ item: what has happened to it so far (each figure labelled, with its unit) and, set apart, the one box the
// engineer fills in: the quantity to request now. Once a quantity is entered, its specification.
export function BoqLines({ rows, value, onChange }: Props) {
  // Enter moves through the quantity and specification boxes, row after row (it only moves the cursor).
  const nav = useEnterNav();
  return (
    <View style={styles.list}>
      {rows.map((r, i) => {
        const entry = value[r.workOrderItemId] ?? { qty: '', specification: '' };
        const n = parseNumber(entry.qty) ?? 0;
        const left = Math.max(r.balance, 0);
        const willExceed = n > 0 && n > left;
        const figures: Array<[string, number | undefined, string]> = [
          ['BOQ qty', r.boqQty, 'boq'],
          ['Requested before', r.requested, 'requested'],
          ['Approved before', r.approved, 'approved'],
          ['Ordered', r.ordered, 'ordered'],
          ['Delivered', r.delivered, 'delivered'],
          ['Pending delivery', r.pending, 'pending'],
        ];
        return (
          <View key={r.workOrderItemId} style={[styles.item, n > 0 && styles.itemOn]} testID={`req-item-${r.serialNo}`}>
            <View style={styles.head}>
              <Text style={[styles.itemTitle, styles.flex]}>{r.serialNo}. {r.description}</Text>
              <Text style={styles.boqTag}>{r.boqNumber ?? 'BOQ-001'}</Text>
              <Text style={styles.tag}>BOQ material</Text>
            </View>
            <View style={styles.body}>
              <View style={styles.figures}>
                {figures.filter(([, v]) => v !== undefined).map(([label, v, key]) => (
                  <View key={key} style={styles.figure} testID={`req-${key}-${r.serialNo}`}>
                    <Text style={styles.figureLabel}>{label}</Text>
                    <Text style={styles.figureValue}>{formatNumber(v ?? 0)} <Text style={styles.unitSmall}>{r.unit}</Text></Text>
                  </View>
                ))}
                <View style={[styles.figure, styles.balanceBox]} testID={`req-balance-${r.serialNo}`}>
                  <Text style={styles.figureLabel}>Available BOQ balance</Text>
                  <Text style={[styles.figureValue, r.balance <= 0 ? styles.extra : styles.balance]}>{formatNumber(r.balance)} <Text style={styles.unitSmall}>{r.unit}</Text></Text>
                </View>
              </View>
              <View style={[styles.askBox, n > 0 && styles.askOn, willExceed && styles.askWarn]}>
                <Text style={styles.askLabel} nativeID={`ask-${r.workOrderItemId}`}>Quantity to request</Text>
                <View style={styles.qtyRow}>
                  <TextInput
                    {...nav.cell(i, 0)}
                    value={entry.qty}
                    onChangeText={(v) => onChange(r.workOrderItemId, { ...entry, qty: v })}
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    placeholder="0"
                    placeholderTextColor="#475569"
                    style={[styles.qtyInput, willExceed && styles.qtyWarn]}
                    accessibilityLabel={`Quantity to request for ${r.description}, in ${r.unit}`}
                    accessibilityLabelledBy={`ask-${r.workOrderItemId}`}
                    testID={`req-qty-${r.serialNo}`}
                  />
                  <Text style={styles.unit}>{r.unit}</Text>
                </View>
                {n > 0 && !willExceed ? <Text style={styles.after} testID={`req-after-${r.serialNo}`}>Balance after this: {formatNumber(left - n)} {r.unit}</Text> : null}
                {willExceed ? <Text style={styles.extraNote} testID={`req-exceed-${r.serialNo}`}>{formatNumber(n - left)} {r.unit} over the BOQ balance: needs a BOQ variation</Text> : null}
              </View>
            </View>
            {n > 0 ? (
              <>
                <TextField {...nav.cell(i, 1)} label="Specification (optional)" value={entry.specification} onChangeText={(v) => onChange(r.workOrderItemId, { ...entry, specification: v })} placeholder="Size, grade…" maxLength={500} testID={`req-spec-${r.serialNo}`} />
                <MakeRemarkFields make={entry.make} remark={entry.remark} onChange={(v) => onChange(r.workOrderItemId, { ...entry, ...v })} testID={`req-${r.serialNo}`} />
              </>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  item: { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  itemOn: { borderColor: colors.primary, backgroundColor: '#F8FAFC' },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  itemTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  tag: { fontSize: 12, fontWeight: '700', color: '#003B5C', backgroundColor: '#CCE9F2', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  boqTag: { fontSize: 12, fontWeight: '700', color: '#5B21B6', backgroundColor: '#EDE9FE', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  body: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, alignItems: 'stretch' },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flexGrow: 1, flexBasis: 320 },
  figure: { minWidth: 104, flexGrow: 1, paddingVertical: 6, paddingHorizontal: 8, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  balanceBox: { backgroundColor: '#ECFDF5' },
  figureLabel: { fontSize: 12, color: colors.textMuted },
  figureValue: { fontSize: 15, fontWeight: '700', color: colors.text },
  unitSmall: { fontSize: 12, fontWeight: '400', color: colors.textMuted },
  balance: { color: colors.success },
  extra: { color: colors.danger },
  // The one place to type: blue, labelled, with the unit beside it.
  askBox: { flexBasis: 200, flexGrow: 0, gap: 4, padding: spacing.sm, borderRadius: radius.md, borderWidth: 2, borderColor: '#66C6E3', backgroundColor: '#E6F4F8', justifyContent: 'center' },
  askOn: { borderColor: colors.primary },
  askWarn: { borderColor: colors.danger, backgroundColor: '#FEF2F2' },
  askLabel: { fontSize: 13, fontWeight: '800', color: '#003B5C' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qtyInput: { width: 110, borderWidth: 1, borderColor: '#00A6D6', backgroundColor: '#FFFFFF', borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 10, fontSize: 17, fontWeight: '700', textAlign: 'right', color: colors.text },
  qtyWarn: { borderColor: colors.danger },
  unit: { fontSize: 14, fontWeight: '600', color: colors.text },
  after: { fontSize: 12, color: colors.textMuted },
  extraNote: { fontSize: 12, fontWeight: '700', color: colors.danger },
});
