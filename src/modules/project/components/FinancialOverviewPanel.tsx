import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../../shared/designSystem';
import { formatMoney } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { projectFinanceApi, type DrillRow, type FinancialOverview } from '../../projectFinance/projectFinanceApi';

type Boq = FinancialOverview['boqs'][number];
const m = (v: number | null) => (v == null ? '—' : formatMoney(v));
const BOQ_COLS: Column<Boq>[] = [
  { key: 'no', label: 'BOQ', width: 80, render: (b) => b.number, sort: (b) => b.number },
  { key: 'name', label: 'Name', width: 180, render: (b) => `${b.name}${b.counted ? '' : ' (not approved)'}` },
  { key: 'tender', label: 'Tender', width: 110, align: 'right', render: (b) => m(b.tender) },
  { key: 'var', label: 'Variations', width: 110, align: 'right', render: (b) => m(b.additional - b.reduced + b.changed) },
  { key: 'rev', label: 'Revised', width: 110, align: 'right', render: (b) => m(b.revised) },
  { key: 'pen', label: 'Pending', width: 100, align: 'right', render: (b) => m(b.pending) },
  { key: 'exe', label: 'Execution cost', width: 120, align: 'right', render: (b) => m(b.executionCost) },
];
const DRILL_COLS: Column<DrillRow>[] = [
  { key: 'ref', label: 'Reference', width: 140, render: (r) => r.reference || '—' },
  { key: 'desc', label: 'Description', width: 300, render: (r) => r.description },
  { key: 'amt', label: 'Amount', width: 120, align: 'right', render: (r) => m(r.amount), sort: (r) => r.amount },
];

// Ten headline numbers (tap one for the transactions behind it) and the BOQ-wise split. Hidden without cost access.
export function FinancialOverviewPanel({ projectId }: { projectId: string }) {
  const [o, setO] = useState<FinancialOverview | null>(null);
  const [drill, setDrill] = useState<{ metric: string; label: string; rows: DrillRow[] } | null>(null);
  useEffect(() => { projectFinanceApi.overview(projectId).then(setO).catch(() => setO(null)); }, [projectId]);
  if (!o) return null;
  const h = o.headline;
  const tiles: { label: string; value: number | null; metric?: string }[] = [
    { label: 'Original tender value', value: h.tender, metric: 'tender' }, { label: 'Approved additional variations', value: h.additional, metric: 'additional' },
    { label: 'Approved reduced variations', value: h.reduced, metric: 'reduced' }, { label: 'Approved changed work', value: h.changed, metric: 'changed' },
    { label: 'Revised contract value', value: h.revised }, { label: 'Pending variation value', value: h.pending, metric: 'pending' },
    { label: 'Actual execution cost', value: h.actualCost, metric: 'actualCost' }, { label: 'Remaining project budget', value: h.remainingBudget },
    { label: 'Indicative project margin', value: h.indicativeMargin }, { label: 'Outstanding supplier payments', value: h.supplierOutstanding, metric: 'supplierOutstanding' },
  ];
  const open = async (t: (typeof tiles)[number]) => { if (t.metric) setDrill({ metric: t.metric, label: t.label, rows: await projectFinanceApi.drill(projectId, t.metric) }); };
  return (
    <View style={styles.wrap} testID="financial-overview">
      <Text style={styles.title}>Project financials</Text>
      <View style={styles.tiles}>
        {tiles.map((t) => (
          <Pressable key={t.label} style={styles.tile} onPress={() => void open(t)} disabled={!t.metric} testID={`fo-${t.metric ?? t.label.split(' ')[0].toLowerCase()}`}>
            <Text style={styles.muted}>{t.label}{t.metric ? ' ›' : ''}</Text>
            <Text style={styles.value}>{m(t.value)}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.muted}>Kept separate: contract revenue {m(o.groups.contractRevenue.revised)} · purchases ordered {m(o.groups.purchases.ordered)} / received {m(o.groups.purchases.received)} · stock at site {m(o.groups.stock.valueAtSite)} · expenses {m(o.groups.expenses.labour + o.groups.expenses.subcontractor + o.groups.expenses.other)} · supplier liability {m(o.groups.liabilities.supplierOutstanding)}</Text>
      {drill ? (
        <View style={styles.wrap} testID="fo-drill">
          <View style={styles.row}><Text style={styles.title}>{drill.label}</Text><Button title="Close" variant="ghost" onPress={() => setDrill(null)} /></View>
          <DataTable columns={DRILL_COLS} rows={drill.rows} keyOf={(r) => `${r.source}-${r.sourceId}-${r.reference}-${r.amount}`} testID="fo-drill-table" empty="No transactions." />
        </View>
      ) : null}
      <DataTable columns={BOQ_COLS} rows={o.boqs} keyOf={(b) => b.id} testID="fo-boqs" empty="No BOQs." />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, marginTop: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { minWidth: 170, flexGrow: 1, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.surface },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  value: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
