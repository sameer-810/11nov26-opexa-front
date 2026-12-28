import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { glass } from '../../../shared/designSystem';
import { GlassCard } from '../../../shared/ui/Glass';
import { Icon, type IconName } from '../../../shared/ui/Icon';

// Figure card: label, big value, optional change vs last period.
export function StatCard({ label, value, delta, sub, onPress, testID }: {
  icon?: IconName; tint?: string; label: string; value: string; delta?: number | null; sub?: string; onPress?: () => void; testID?: string;
}) {
  const up = (delta ?? 0) >= 0;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.statWrap, pressed && styles.pressed]} accessibilityRole={onPress ? 'button' : undefined} testID={testID}>
      <GlassCard style={styles.stat}>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
        {delta !== undefined && delta !== null ? (
          <View style={styles.deltaRow}>
            <Icon name={up ? 'arrowUp' : 'arrowDown'} size={14} color={up ? glass.green : glass.pink} strokeWidth={2.4} />
            <Text style={[styles.delta, { color: up ? glass.green : glass.pink }]}>{Math.abs(delta)}%</Text>
          </View>
        ) : null}
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </GlassCard>
    </Pressable>
  );
}

// Titled glass panel with an icon and an optional action on the right.
export function Panel({ title, action, onAction, children, style, testID }: {
  icon?: IconName; title: string; action?: string; onAction?: () => void; children: ReactNode; style?: object; testID?: string;
}) {
  return (
    <GlassCard style={[styles.panel, style]} testID={testID}>
      <View style={styles.panelHead}>
        <Text style={styles.panelTitle} accessibilityRole="header">{title}</Text>
        {action && onAction ? (
          <Pressable onPress={onAction} accessibilityRole="link" style={styles.action}>
            <Text style={styles.actionText}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </GlassCard>
  );
}

const TONE = {
  paid: { bg: '#E3F1E8', fg: '#1D5C37', label: 'Paid' },
  part: { bg: '#DCE8FA', fg: '#173460', label: 'Part paid' },
  unpaid: { bg: '#EDF4FE', fg: '#2F5FB3', label: 'Unpaid' },
};
export function PayChip({ status }: { status: keyof typeof TONE }) {
  const t = TONE[status];
  return <View style={[styles.chip, { backgroundColor: t.bg }]}><Text style={[styles.chipText, { color: t.fg }]}>{t.label}</Text></View>;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  statWrap: { flexGrow: 1, flexBasis: 220 },
  stat: { gap: 6, height: '100%' },
  statLabel: { fontSize: 15, color: glass.ink, fontWeight: '500', textTransform: 'capitalize' },
  statValue: { fontSize: 21, fontWeight: '600', color: glass.ink },
  deltaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  delta: { fontSize: 13, fontWeight: '700' },
  sub: { fontSize: 13, color: glass.inkMuted },
  panel: { gap: 16, flexGrow: 1, flexBasis: 380 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  panelTitle: { flex: 1, fontSize: 16.5, fontWeight: '600', color: glass.ink, textTransform: 'capitalize' },
  action: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 7, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: glass.line },
  actionText: { fontSize: 13, color: glass.indigo, fontWeight: '600' },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 5, alignSelf: 'flex-start' },
  chipText: { fontSize: 12, fontWeight: '700' },
});
