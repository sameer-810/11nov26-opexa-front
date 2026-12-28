import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatDate, formatMoney, parseNumber } from '../../../shared/format';
import { FormGrid } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import type { OpenInvoice } from '../receivablesApi';

export type Shares = Record<string, string>;
export const allocationsOf = (shares: Shares) => Object.entries(shares).map(([invoiceId, v]) => ({ invoiceId, amount: parseNumber(v) ?? 0 })).filter((a) => a.amount > 0);
// Fills the oldest bills first, up to what is available.
export const oldestFirst = (bills: OpenInvoice[], available: number): Shares => {
  let left = available;
  return Object.fromEntries(bills.map((i) => { const a = Math.max(0, Math.min(left, i.outstanding)); left -= a; return [i.id, a ? String(Math.round(a * 100) / 100) : '']; }));
};

// One box for each bill still to be paid.
export function Allocator({ bills, shares, onChange }: { bills: OpenInvoice[]; shares: Shares; onChange: (a: Shares) => void }) {
  if (!bills.length) return <Text style={styles.note}>No bill of this client is waiting for money, so the full amount is kept as advance.</Text>;
  return (
    <FormGrid columns={1}>
      {bills.map((i) => (
        <View key={i.id} testID={`rc-open-${i.number}`}>
          <TextField label={`${i.number}, ${formatMoney(i.outstanding)} to come`} value={shares[i.id] ?? ''} onChangeText={(v) => onChange({ ...shares, [i.id]: v })} keyboardType="decimal-pad" inputMode="decimal" testID={`rc-alloc-${i.number}`} />
          <Text style={styles.note}>{i.project}, {formatDate(i.invoiceDate)}</Text>
        </View>
      ))}
    </FormGrid>
  );
}

const styles = StyleSheet.create({ note: { fontSize: 14, lineHeight: 19, color: colors.textMuted } });
