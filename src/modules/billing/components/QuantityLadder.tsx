import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { Panel } from '../../../shared/ui/page';
import type { LowSide } from '../billingApi';

// Each step a quantity goes through, from the BOQ to the bill.
export function ladderSteps(l: LowSide): { key: string; label: string; qty: number | null }[] {
  return [
    { key: 'boq', label: 'BOQ', qty: l.boqQty },
    { key: 'variation', label: 'BOQ change', qty: l.variationQty },
    { key: 'executed', label: 'Fixed', qty: l.executedQty },
    { key: 'measured', label: 'Measured', qty: l.measuredQty },
    { key: 'verified', label: 'Client checked', qty: l.clientVerifiedQty },
    { key: 'approved', label: 'Approved', qty: l.approvedQty },
    { key: 'billed', label: 'Billed', qty: l.billedQty },
  ];
}

export function QuantityLadder({ line }: { line: LowSide }) {
  return (
    <Panel testID={`ladder-${line.serialNo}`}>
      <Text style={styles.title}>{line.serialNo} {line.description}, {line.unit}</Text>
      <View style={styles.row}>
        {ladderSteps(line).map((step) => (
          <View key={step.key} style={styles.step} testID={`ladder-${line.serialNo}-${step.key}`}>
            <Text style={styles.muted}>{step.label} </Text><Text style={styles.qty}>{step.qty == null ? 'None' : formatNumber(step.qty)}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.muted}>You can bill up to {formatNumber(line.allowedQty)} {line.unit}</Text>
      {line.overBoq ? <Text style={styles.warn} testID={`ladder-${line.serialNo}-over`}>Approved {formatNumber(line.overBoqQty)} {line.unit} more than you can bill. {line.overBoqHint ?? ''}</Text> : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  step: { minWidth: 76 },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  qty: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  warn: { fontSize: 14, lineHeight: 19, color: '#8A3F0C' },
});
