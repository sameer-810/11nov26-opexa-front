import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import type { ClosureSiteRow } from '../types';

type Props = { rows: ClosureSiteRow[]; canAct: boolean; onReturn: (r: ClosureSiteRow) => void; onTransfer: (r: ClosureSiteRow) => void; onMove: (r: ClosureSiteRow) => void };
// What matters first: what, where, how much is left and with whom; then the actions; then its history.
const LEAD: [keyof ClosureSiteRow | 'product', string, number][] = [['product', 'Product', 220], ['siteName', 'Site', 120], ['remaining', 'Remaining', 95], ['custodian', 'Custodian', 120]];
const REST: [keyof ClosureSiteRow | 'product', string, number][] = [
  ['received', 'Received', 85], ['purchased', 'Purchased', 90], ['movedIn', 'Moved in', 85], ['used', 'Used', 70], ['movedOut', 'Moved out', 90], ['returned', 'Returned', 85],
  ['damaged', 'Damaged', 85], ['pendingTransfers', 'On the way', 95], ['boqItem', 'BOQ item', 200], ['location', 'Store / location', 220],
];
const NUM = new Set(['received', 'purchased', 'movedIn', 'used', 'movedOut', 'returned', 'damaged', 'remaining', 'pendingTransfers']);

// Closing check: what each site still holds, with where it came from and went, and what to do with it.
export function ClosureStockTable({ rows, canAct, onReturn, onTransfer, onMove }: Props) {
  if (!rows.length) return <Text style={styles.ok} testID="closing-no-stock">No material left at any site.</Text>;
  return (
    <ScrollView horizontal>
      <View style={styles.table} testID="closing-stock">
        <View style={[styles.row, styles.head]}>
          {LEAD.map(([k, label, w]) => <Text key={k} style={[styles.cell, styles.bold, { width: w }, NUM.has(k) && styles.num]}>{label}</Text>)}
          {canAct ? <Text style={[styles.cell, styles.bold, { width: 330 }]}>Action</Text> : null}
          {REST.map(([k, label, w]) => <Text key={k} style={[styles.cell, styles.bold, { width: w }, NUM.has(k) && styles.num]}>{label}</Text>)}
        </View>
        {rows.map((r) => (
          <View key={r.key} style={styles.row} testID={`closing-row-${r.code}-${r.siteName}`}>
            {LEAD.map(([k, , w]) => (
              <Text key={k} style={[styles.cell, { width: w }, NUM.has(k) && styles.num, k === 'remaining' && styles.left]} numberOfLines={2}>
                {k === 'product' ? `${r.name} (${r.unit}) · ${r.code}` : NUM.has(k) ? formatNumber(r[k] as number) : (r[k] as string) || '—'}
              </Text>
            ))}
            {canAct ? (
              <View style={[styles.cell, styles.actions, { width: 330 }]}>
                <Button title="Return to store" variant="outline" onPress={() => onReturn(r)} testID={`closing-return-${r.code}`} />
                <Button title="Transfer" variant="ghost" onPress={() => onTransfer(r)} testID={`closing-transfer-${r.code}`} />
                <Button title="Move site" variant="ghost" onPress={() => onMove(r)} testID={`closing-move-${r.code}`} />
              </View>
            ) : null}
            {REST.map(([k, , w]) => (
              <Text key={k} style={[styles.cell, { width: w }, NUM.has(k) && styles.num, k === 'remaining' && styles.left]} numberOfLines={2}>
                {k === 'product' ? `${r.name} (${r.unit}) · ${r.code}` : NUM.has(k) ? formatNumber(r[k] as number) : (r[k] as string) || '—'}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border, alignItems: 'center' },
  head: { backgroundColor: colors.surfaceAlt },
  cell: { padding: 8, fontSize: 14, color: colors.text },
  bold: { fontWeight: '700' },
  num: { textAlign: 'right' },
  left: { fontWeight: '800', color: colors.warning },
  actions: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  ok: { fontSize: 14, color: colors.success, fontWeight: '700' },
});
