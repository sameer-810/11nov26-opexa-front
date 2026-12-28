import { StyleSheet, Text, View } from 'react-native';
import { colors, palette } from '../../../shared/designSystem';
import { Steps, useWide, type Step } from '../../../shared/ui/page';
import { daysWord, dueOf, lateDays, stageOf } from '../bills';
import type { Invoice } from '../invoiceApi';
import { dayMonth } from '../money';

const TODO: Record<string, string> = { Checked: 'Check', Sent: 'Send To Client', Money: 'Money Comes' };

export function stepsOf(i: Invoice): Step[] {
  const stage = stageOf(i);
  const paid = stage === 'paid';
  const sent = dayMonth(i.issuedAt);
  const late = lateDays(i);
  const out = i.status === 'issued';
  return [
    { state: 'done', label: 'Made', sub: dayMonth(i.createdAt) },
    { state: out || stage === 'send' ? 'done' : 'now', label: 'Checked', sub: out ? sent : stage === 'send' ? 'Approved' : i.earlyBilling?.status === 'pending' ? 'Waiting for approval' : 'Your turn' },
    { state: out ? 'done' : stage === 'send' ? 'now' : 'later', label: 'Sent', sub: sent },
    { state: paid ? 'done' : out ? 'now' : 'later', label: 'Money', sub: paid ? 'Received' : out ? (late > 0 ? daysWord(late) : `Due ${dayMonth(dueOf(i))}`) : '' },
    { state: paid ? 'done' : 'later', label: 'Closed' },
  ];
}

// The five steps of a bill: in one line on a computer, one below the other on a phone.
export function BillSteps({ inv }: { inv: Invoice }) {
  const wide = useWide(760);
  const items = stepsOf(inv);
  if (!wide) return <Steps items={items.map(({ sub, ...i }) => ({ ...i, label: i.state === 'done' ? i.label : TODO[i.label] ?? i.label, right: sub }))} testID="inv-steps" />;
  return (
    <View style={styles.line} testID="inv-steps">
      {items.map((i, n) => (
        <View key={i.label} style={n < items.length - 1 ? styles.leg : null} accessibilityLabel={`${i.label}${i.sub ? `, ${i.sub}` : ''}, ${i.state === 'done' ? 'done' : i.state === 'now' ? 'now' : 'still to come'}`}>
          <View style={styles.track}>
            <View style={[styles.dot, i.state === 'done' && styles.done, i.state === 'now' && styles.now]} />
            {n < items.length - 1 ? <View style={[styles.bar, i.state === 'done' && styles.done]} /> : null}
          </View>
          <Text style={styles.name}>{i.label}</Text>
          {i.sub ? <Text style={styles.sub}>{i.sub}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row' },
  leg: { flex: 1 },
  track: { flexDirection: 'row', alignItems: 'center', height: 20, marginBottom: 6 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 5, borderColor: '#DFE5EE', backgroundColor: colors.surface },
  bar: { flex: 1, height: 4, backgroundColor: '#DFE5EE' },
  done: { backgroundColor: palette.blue, borderColor: palette.blue },
  now: { borderColor: palette.orange },
  name: { fontSize: 15, fontWeight: '600', color: colors.text },
  sub: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
