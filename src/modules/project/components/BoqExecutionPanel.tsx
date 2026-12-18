import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { projectFinanceApi, type BoqExecution, type BoqExecutionLine } from '../../projectFinance/projectFinanceApi';

const n = (v: number) => formatNumber(v);
const m = (v: number) => formatMoney(v);
const COLS: Column<BoqExecutionLine>[] = [
  { key: 'serialNo', label: 'S.No', width: 60, render: (l) => l.serialNo, sort: (l) => l.serialNo },
  { key: 'description', label: 'Description', width: 220, render: (l) => l.description, search: (l) => l.description },
  { key: 'tender', label: 'Tender qty', width: 85, align: 'right', render: (l) => n(l.tenderQty) },
  { key: 'var', label: 'Variation', width: 80, align: 'right', render: (l) => n(l.variationQty) },
  { key: 'rev', label: 'Revised qty', width: 90, align: 'right', render: (l) => n(l.revisedQty) },
  { key: 'used', label: 'Consumed', width: 85, align: 'right', render: (l) => n(l.consumedQty) },
  { key: 'mat', label: 'Material', width: 100, align: 'right', render: (l) => m(l.material) },
  { key: 'lab', label: 'Labour', width: 100, align: 'right', render: (l) => m(l.labour) },
  { key: 'sub', label: 'Subcontractor', width: 110, align: 'right', render: (l) => m(l.subcontractor) },
  { key: 'oth', label: 'Other', width: 90, align: 'right', render: (l) => m(l.other) },
  { key: 'tot', label: 'Total cost', width: 110, align: 'right', render: (l) => m(l.totalCost), sort: (l) => l.totalCost },
];

// Actual cost per BOQ line, read from the cost ledger (nothing is entered twice). Hidden for people without cost access.
export function BoqExecutionPanel({ projectId }: { projectId: string }) {
  const [d, setD] = useState<BoqExecution | null>(null);
  useEffect(() => { projectFinanceApi.execution(projectId).then(setD).catch(() => setD(null)); }, [projectId]);
  if (!d) return null;
  const p = d.projectLevel;
  return (
    <View style={styles.wrap} testID="boq-execution">
      <Text style={styles.title}>Execution cost</Text>
      <DataTable columns={COLS} rows={d.lines} keyOf={(l) => l.workOrderItemId} testID="boq-execution-table" empty="No BOQ items." />
      <Text style={styles.muted} testID="boq-execution-project">Project-level cost (not tied to a BOQ line): material {m(p.material)} · labour {m(p.labour)} · subcontractor {m(p.subcontractor)} · other {m(p.other)} = {m(p.totalCost)}</Text>
      <Text style={styles.title} testID="boq-execution-total">Total execution cost {m(d.totals.totalCost)}</Text>
      {d.pendingEntries ? <Text style={styles.muted}>{d.pendingEntries} cost entr{d.pendingEntries === 1 ? 'y is' : 'ies are'} waiting for approval and not counted.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, marginTop: spacing.md },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
