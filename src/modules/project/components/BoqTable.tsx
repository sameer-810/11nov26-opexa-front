import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { LINE_APPROVAL_LABEL, type BoqColumn, type BoqColumnKey, type BoqItem, type BoqViewLine } from '../types';

export type BoqLine = BoqItem & Partial<Omit<BoqViewLine, keyof BoqItem>>;
type Props = { columns: BoqColumn[]; lines: BoqLine[]; onPressItem?: (item: BoqLine) => void };

const QTY: BoqColumnKey[] = ['quantity', 'variationQty', 'executedQty', 'approvedQty', 'originalQty', 'boqApprovedQty', 'remainingQty'];
const MONEY: BoqColumnKey[] = ['rate', 'supplyRate', 'installationRate', 'amount', 'supplyAmount', 'installationAmount', 'originalAmount', 'variationAmount', 'executedAmount'];
const TOTALLED: BoqColumnKey[] = ['amount', 'supplyAmount', 'installationAmount', 'originalAmount', 'variationAmount', 'executedAmount'];
const WIDTH: Partial<Record<BoqColumnKey, number>> = { serialNo: 64, itemCode: 90, description: 300, unit: 70, remarks: 200, approvalStatus: 150 };
const widthOf = (k: BoqColumnKey) => WIDTH[k] ?? (MONEY.includes(k) ? 125 : 100);
const numeric = (k: BoqColumnKey) => QTY.includes(k) || MONEY.includes(k);

function cell(line: BoqLine, k: BoqColumnKey): string {
  const v = line[k];
  if (v === null || v === undefined || v === '') return '—';
  if (k === 'approvalStatus') return LINE_APPROVAL_LABEL[line.approvalStatus ?? 'draft'];
  if (QTY.includes(k)) return formatNumber(Number(v));
  if (MONEY.includes(k)) return formatMoney(Number(v));
  return String(v);
}
const overCell = (line: BoqLine, k: BoqColumnKey) => Boolean(line.overBoq) && (k === 'executedQty' || k === 'approvedQty') && Number(line[k] ?? 0) > line.quantity;

// 3B: renders the project's configured columns on the shared DataTable (P10); over-BOQ lines are highlighted.
export function BoqTable({ columns, lines, onPressItem }: Props) {
  // No price access: the server sends no rates, so there are no money columns or totals.
  const money = !lines.length || lines.some((l) => l.rate !== undefined);
  const cols: Column<BoqLine>[] = [...columns].filter((c) => c.visible && (money || !MONEY.includes(c.key))).sort((a, b) => a.order - b.order).map((c) => ({
    key: c.key,
    label: c.label,
    width: widthOf(c.key),
    align: numeric(c.key) ? 'right' : 'left',
    render: (l) => cell(l, c.key),
    sort: (l) => (numeric(c.key) ? Number(l[c.key] ?? 0) : String(l[c.key] ?? '')),
    textStyle: (l) => (overCell(l, c.key) ? styles.overText : undefined),
    total: TOTALLED.includes(c.key) ? (rows) => formatMoney(rows.reduce((s, l) => s + Number(l[c.key] ?? 0), 0)) : undefined,
  }));
  const over = lines.filter((l) => l.overBoq).length;
  return (
    <View style={styles.gap}>
      {over ? <Text style={styles.overText} testID="boq-over-summary">{over} line{over === 1 ? '' : 's'} executed or approved beyond the BOQ quantity</Text> : null}
      <DataTable
        columns={cols}
        rows={lines}
        keyOf={(l) => l.id}
        testID="boq"
        cardTestID="boq-cards"
        rowTestID={(l) => `boq-row-${l.serialNo}`}
        onRowPress={onPressItem}
        rowStyle={(l) => (l.overBoq ? styles.overRow : undefined)}
        cardExtra={(l) => (l.overBoq ? <Text style={styles.overText} testID={`boq-over-${l.serialNo}`}>Over BOQ by {formatNumber(l.overBoqQty ?? 0)} {l.unit}</Text> : null)}
        footLabel={`Total (${lines.length} items)`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sm },
  overRow: { backgroundColor: '#FFF7ED' },
  overText: { color: '#B45309', fontWeight: '700' },
});
