import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { can, canSeeCosting, PERMS } from '../../../shared/permissions';
import type { User } from '../../auth/types';
import { formatMoney } from '../../../shared/format';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { projectFinanceApi, type Financials } from '../../projectFinance/projectFinanceApi';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const CAT_LABEL: Record<string, string> = { material: 'Material', labour: 'Labour', subcontract: 'Subcontract', installation: 'Installation', transport: 'Transport', equipment: 'Equipment', other: 'Other' };

// P7: the project's money on one card (from the finance service, the same numbers as Estimate & profit) with
// links into the places the figures come from. Only for people who may see costing.
export function FinanceSummary({ navigation, user, projectId: id }: { navigation: Nav; user: User | null; projectId: string }) {
  const [f, setF] = useState<Financials | null>(null);
  const show = canSeeCosting(user) || can(user, PERMS.REPORTS_VIEW);
  useEffect(() => {
    if (show) projectFinanceApi.financials(id).then(setF).catch(() => setF(null));
  }, [id, show]);
  if (!show || !f) return null;
  const links: { title: string; testID: string; go: () => void }[] = [
    { title: 'Costing', testID: 'fs-costing', go: () => navigation.navigate('ProjectCost', { id }) },
    { title: 'Cost ledger', testID: 'fs-ledger', go: () => navigation.navigate('ProjectCostLedger', { id }) },
    { title: 'Estimate & profit', testID: 'fs-finance', go: () => navigation.navigate('ProjectFinance', { id }) },
    { title: 'Client billing', testID: 'fs-billing', go: () => navigation.navigate('ProjectBilling', { id }) },
    { title: 'Vouchers', testID: 'fs-vouchers', go: () => navigation.navigate('Vouchers') },
    { title: 'Subcontract', testID: 'fs-subcontract', go: () => navigation.navigate('Subcontract') },
    { title: 'Purchase orders', testID: 'fs-pos', go: () => navigation.navigate('PurchaseOrders') },
    { title: 'Attendance', testID: 'fs-attendance', go: () => navigation.navigate('TeamAttendance') },
  ];
  const cats = f.categories.filter((c) => c.actual > 0 || c.estimate > 0);
  return (
    <View style={styles.card} testID="finance-summary">
      <Text style={styles.title}>Money on this project</Text>
      <View style={styles.grid}>
        <Cell label="Original tender value" value={formatMoney(f.revenue.tender ?? f.revenue.contract)} testID="fs-tender" />
        <Cell label="Approved variations" value={formatMoney(f.revenue.approvedVariation ?? 0)} testID="fs-variation" />
        <Cell label="Revised contract value" value={formatMoney(f.revenue.contract)} testID="fs-contract" />
        <Cell label="Pending variations (not in contract)" value={formatMoney(f.revenue.pendingVariation ?? 0)} testID="fs-pending" />
        <Cell label="Actual execution cost" value={formatMoney(f.actual.cost)} warn={f.overrun} testID="fs-actual" />
        <Cell label="Indicative margin" value={formatMoney(f.actualMargin?.value ?? f.revenue.contract - f.actual.cost)} warn={f.overrun} testID="fs-profit" />
        <Cell label="Billed" value={formatMoney(f.revenue.billed)} testID="fs-billed" />
        <Cell label="Estimated cost" value={formatMoney(f.estimate.cost)} />
        <Cell label="Committed" value={formatMoney(f.committed.cost)} />
        <Cell label="Est. profit" value={`${formatMoney(f.estimate.margin)}${f.estimate.marginPct != null ? ` (${f.estimate.marginPct}%)` : ''}`} />
      </View>
      {cats.length ? <Text style={styles.muted} testID="fs-categories">Actual by category: {cats.map((c) => `${CAT_LABEL[c.key] ?? c.key} ${formatMoney(c.actual)}`).join(' · ')}</Text> : null}
      <View style={styles.links}>
        {links.map((l) => <Pressable key={l.testID} onPress={l.go} testID={l.testID}><Text style={styles.link}>{l.title} ›</Text></Pressable>)}
      </View>
    </View>
  );
}

function Cell({ label, value, warn, testID }: { label: string; value: string; warn?: boolean; testID?: string }) {
  return (
    <View style={styles.cell}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, warn && styles.warn]} testID={testID}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  cell: { minWidth: 150, flexGrow: 1 },
  label: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  value: { fontSize: 15, fontWeight: '700', color: colors.text },
  warn: { color: colors.danger },
  muted: { fontSize: 13, color: colors.textMuted },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  link: { fontSize: 13, color: colors.primary, fontWeight: '700' },
});
