import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { LP_STATUS, PAYMENT_STATUS, type LocalPurchase } from '../types';

// Local purchases as cards: status, what, how much, from whom, bill, payment; tap one to open it.
export function LpList({ rows, onOpen, showProject = false }: { rows: LocalPurchase[]; onOpen: (lp: LocalPurchase) => void; showProject?: boolean }) {
  return (
    <View style={styles.list}>
      {rows.map((r) => {
        const docs = r.attachments.length;
        return (
          <Pressable key={r.id} onPress={() => onOpen(r)} style={({ pressed }) => [styles.card, pressed && styles.pressed]} accessibilityRole="button" testID={`lp-${r.number}`}>
            <View style={styles.top}>
              <Text style={styles.title} numberOfLines={1}>{r.number} · {r.serialNo ? `${r.serialNo}. ` : ''}{r.description}</Text>
              <StatusChip label={LP_STATUS[r.status].label} tone={LP_STATUS[r.status].tone} />
            </View>
            <Text style={styles.line}>
              {formatNumber(r.qty)} {r.unit}{r.amount !== undefined ? ` × ${formatMoney(r.rate ?? 0)} = ${formatMoney(r.amount)}` : ''} from {r.vendorName} · bill {r.billNo || '—'}
            </Text>
            <Text style={styles.muted}>
              {showProject && r.projectName ? `${r.projectName} · ` : ''}{r.siteName ?? ''} · {formatDate(r.purchaseDate)} · {PAYMENT_STATUS[r.paymentStatus]} · {docs ? `${docs} document${docs === 1 ? '' : 's'}` : 'no document'}{r.overBy ? ` · over BOQ by ${formatNumber(r.overBy)}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 4, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.surfaceAlt },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  title: { fontSize: 15, fontWeight: '700', color: colors.text, flexShrink: 1 },
  line: { fontSize: 14, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
