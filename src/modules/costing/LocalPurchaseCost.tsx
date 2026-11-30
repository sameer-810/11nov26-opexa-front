import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../shared/designSystem';
import { formatDate, formatMoney, formatNumber } from '../../shared/format';
import { StatusChip } from '../../shared/ui/StatusChip';
import { LP_STATUS, PAYMENT_STATUS, type LpStatus, type PaymentStatus } from '../localPurchase/types';
import type { LpCosting } from './costingApi';

// Phase 6: local purchases in the project's cost - what is counted (received), committed (approved, on the way),
// waiting for approval and still unpaid - and each purchase, opening its bill.
export function LocalPurchaseCost({ lp, onOpen }: { lp: LpCosting; onOpen: (id: string) => void }) {
  if (!lp.count) return null;
  return (
    <View style={styles.gap} testID="pc-local-purchases">
      <Text style={styles.h2}>Local purchases</Text>
      <View style={styles.kpis}>
        <Kpi label="In cost (received)" value={formatMoney(lp.counted)} sub={`BOQ items ${formatMoney(lp.countedBoq)} · other ${formatMoney(lp.countedNonBoq)}`} testID="pc-lp-counted" />
        <Kpi label="Committed (approved, not received)" value={formatMoney(lp.committed)} testID="pc-lp-committed" />
        <Kpi label="Waiting for approval" value={formatMoney(lp.pendingApproval)} testID="pc-lp-pending" />
        <Kpi label="Still to pay" value={formatMoney(lp.unpaid)} tone={lp.unpaid > 0 ? 'warn' : undefined} testID="pc-lp-unpaid" />
      </View>
      <Text style={styles.muted}>Received purchases are already inside material cost above (BOQ items on their line, others as non-BOQ material).</Text>
      {(lp.rows ?? []).map((r) => (
        <Pressable key={r.id} onPress={() => onOpen(r.id)} style={({ pressed }) => [styles.row, pressed && styles.pressed]} accessibilityRole="button" testID={`pc-lp-${r.number}`}>
          <View style={styles.rowTop}>
            <Text style={styles.title} numberOfLines={1}>{r.number} · {r.serialNo ? `${r.serialNo}. ` : ''}{r.description}{r.inBoq ? '' : ' (outside BOQ)'}</Text>
            <StatusChip label={LP_STATUS[r.status as LpStatus]?.label ?? r.status} tone={LP_STATUS[r.status as LpStatus]?.tone ?? 'neutral'} />
          </View>
          <Text style={styles.text}>{formatNumber(r.qty)} {r.unit} × {formatMoney(r.rate)} = {formatMoney(r.amount)} · {r.vendorName} · bill {r.billNo || '—'} · {formatDate(r.purchaseDate)}</Text>
          <Text style={styles.muted}>{r.siteName ?? ''} · {PAYMENT_STATUS[r.paymentStatus as PaymentStatus] ?? r.paymentStatus} · {r.documents ? `${r.documents} document${r.documents === 1 ? '' : 's'}` : 'no bill attached'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Kpi({ label, value, sub, tone, testID }: { label: string; value: string; sub?: string; tone?: 'warn'; testID?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={[styles.kpiValue, tone === 'warn' && { color: colors.warning }]} testID={testID}>{value}</Text>
      {sub ? <Text style={styles.muted}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sm },
  h2: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kpi: { flexGrow: 1, flexBasis: 180, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 2 },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  kpiValue: { fontSize: 18, fontWeight: '800', color: colors.text },
  row: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm, gap: 2, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.surfaceAlt },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  title: { fontSize: 14, fontWeight: '700', color: colors.text, flexShrink: 1 },
  text: { fontSize: 14, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
