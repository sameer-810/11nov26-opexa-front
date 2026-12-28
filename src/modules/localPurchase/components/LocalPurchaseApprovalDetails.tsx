import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../../shared/designSystem';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { openBlob } from '../../../shared/download';
import { Button } from '../../../shared/ui/Button';
import { localPurchaseApi } from '../localPurchaseApi';
import { DOC_KIND, PAYMENT_METHOD, PAYMENT_STATUS, type LocalPurchase } from '../types';

// What the approver checks before approving a local purchase: what, how much, which site, the shop, payment and the bill.
export function LocalPurchaseApprovalDetails({ d, onOpen }: { d: LocalPurchase; onOpen: () => void }) {
  const [problem, setProblem] = useState('');
  const preview = async (docId: string) => {
    try { if (!openBlob(await localPurchaseApi.document(d.id, docId))) setProblem('Open this on a computer to see the bill.'); } catch { setProblem('Could not open the document'); }
  };
  return (
    <View style={styles.gap} testID="approval-local-purchase">
      <Text style={styles.text}>{d.serialNo ? `S.No ${d.serialNo} ` : ''}{d.description}{d.billable ? '' : ' (not in the BOQ)'}: {formatNumber(d.qty)} {d.unit}{d.amount !== undefined ? ` × ${formatMoney(d.rate ?? 0)} = ${formatMoney(d.amount)}` : ''}</Text>
      <Text style={styles.text}>{d.projectName}{d.siteName ? `, ${d.siteName}` : ''}, {d.vendorName}{d.supplierContact ? ` (${d.supplierContact})` : ''}, bill {d.billNo} of {formatDate(d.purchaseDate)}</Text>
      <Text style={styles.text}>{PAYMENT_METHOD[d.paymentMethod]}, {PAYMENT_STATUS[d.paymentStatus]}, bought by {d.purchasedBy?.name ?? 'not known'}{d.qtyReceived != null ? `, received ${formatNumber(d.qtyReceived)}` : ', not received yet'}</Text>
      <Text style={styles.text}>Why from a shop: {d.reason}{d.overBy ? `, more than the BOQ by ${formatNumber(d.overBy)} ${d.unit}` : ''}</Text>
      {d.attachments.length ? d.attachments.map((a) => (
        <View key={a.id} style={styles.row}>
          <Text style={styles.text}>{DOC_KIND[a.kind]}: {a.name}</Text>
          <Button title="View" variant="ghost" onPress={() => void preview(a.id)} testID={`approval-lp-doc-${a.name}`} />
        </View>
      )) : <Text style={styles.warn}>No bill attached.</Text>}
      {problem ? <Text style={styles.warn}>{problem}</Text> : null}
      <Button title="Open the purchase" variant="ghost" onPress={onOpen} testID="approval-lp-open" />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  text: { fontSize: 14, color: colors.text },
  warn: { fontSize: 14, color: colors.warning, fontWeight: '700' },
});
