import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatNumber as n } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Two } from '../../../shared/ui/page';
import type { ClosureSiteRow } from '../types';

type Props = { rows: ClosureSiteRow[]; canAct: boolean; onReturn: (r: ClosureSiteRow) => void; onTransfer: (r: ClosureSiteRow) => void };

// Movements only some materials have, said in one small line.
const other = (r: ClosureSiteRow) => ([['Bought nearby', r.purchased], ['Moved in', r.movedIn], ['Moved out', r.movedOut], ['On the way', r.pendingTransfers]] as [string, number][])
  .filter(([, v]) => v).map(([label, v]) => `${label} ${n(v)}`).join(', ');

// What is still in the project store before closing, how it came and went, and what to do with it.
export function ClosureStockTable({ rows, canAct, onReturn, onTransfer }: Props) {
  if (!rows.length) return <Text style={styles.ok} testID="closing-no-stock">No material is left at site.</Text>;
  const actions = (r: ClosureSiteRow) => (
    <View style={styles.actions}>
      <Button title="Return" variant="outline" onPress={() => onReturn(r)} testID={`closing-return-${r.code}`} />
      <Button title="Move" variant="outline" onPress={() => onTransfer(r)} testID={`closing-transfer-${r.code}`} />
    </View>
  );
  const left = (r: ClosureSiteRow) => `${n(r.remaining)} ${r.unit}`;
  const columns: Column<ClosureSiteRow>[] = [
    { key: 'name', label: 'Material', width: 200, render: (r) => <Two title={r.name} sub={other(r)} />, csv: (r) => r.name },
    { key: 'left', label: 'Left', width: 120, render: (r) => <Two title={left(r)} sub={r.custodian ? `with ${r.custodian}` : undefined} />, csv: left },
    { key: 'received', label: 'Received', width: 90, align: 'right', render: (r) => n(r.received) },
    { key: 'used', label: 'Used', width: 80, align: 'right', render: (r) => n(r.used) },
    { key: 'returned', label: 'Sent Back', width: 105, align: 'right', render: (r) => n(r.returned) },
    { key: 'damaged', label: 'Damaged', width: 105, align: 'right', render: (r) => n(r.damaged) },
    { key: 'boq', label: 'BOQ Item', width: 150, render: (r) => r.boqItem ?? 'Not in the BOQ' },
    ...(canAct ? [{ key: 'do', label: '', width: 200, noExport: true, render: actions } as Column<ClosureSiteRow>] : []),
  ];
  return (
    <DataTable columns={columns} rows={rows} keyOf={(r) => r.key} testID="closing-stock" rowTestID={(r) => `closing-row-${r.code}`} compactBelow={600}
      phoneRow={(r) => ({ title: r.name, sub: [`Received ${n(r.received)}, used ${n(r.used)}, sent back ${n(r.returned)}`, other(r)].filter(Boolean).join(', '), right: left(r), extra: canAct ? actions(r) : undefined })} />
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 8 },
  ok: { fontSize: 15, color: colors.success, fontWeight: '600' },
});
