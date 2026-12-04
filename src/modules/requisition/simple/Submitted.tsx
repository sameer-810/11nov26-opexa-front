import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate, formatNumber } from '../../../shared/format';
import { BigButton, Notice } from '../../../shared/ui/simple';
import { stockPlanApi, type StockPlanLine } from '../../stockPlan/stockPlanApi';
import { REQ_STATUS_LABEL, type Requisition } from '../types';

// "5 available. 3 need to be purchased." Reading availability reserves nothing: the store and the purchaser
// still reserve, transfer and issue under their own rules.
export function stockSentence(l: Pick<StockPlanLine, 'need' | 'available' | 'toPurchase'>): string {
  if (l.need <= 0) return 'Already arranged.';
  if (l.available >= l.need) return 'Available in our stores.';
  if (l.available > 0) return `${formatNumber(l.available)} available. ${formatNumber(l.toPurchase)} need to be purchased.`;
  return 'Not in stock. It will be purchased.';
}

type Props = { req: Requisition; attachFailed: number; onView: () => void; onAnother: () => void; onHome: () => void };

export function Submitted({ req, attachFailed, onView, onAnother, onHome }: Props) {
  const [stock, setStock] = useState<StockPlanLine[] | null>(null);
  useEffect(() => {
    let live = true;
    stockPlanApi.get(req.id).then((p) => { if (live) setStock(p.lines.filter((l) => l.stockLink)); }).catch(() => { if (live) setStock([]); });
    return () => { live = false; };
  }, [req.id]);
  const newOnes = req.lines.filter((l) => l.newMaterial).length;

  return (
    <View style={styles.gap} testID="simple-submitted">
      <View style={styles.success}>
        <Text style={styles.tick}>✓</Text>
        <Text style={styles.title} accessibilityRole="header" testID="simple-success">Your material request has been submitted successfully.</Text>
      </View>
      <View style={styles.facts}>
        <Fact label="Request number" value={req.number} testID="simple-done-number" />
        <Fact label="Project" value={req.projectName ?? req.projectCode ?? ''} />
        <Fact label="Submitted on" value={formatDate(req.createdAt)} />
        <Fact label="Status" value={REQ_STATUS_LABEL[req.status]} testID="simple-done-status" />
      </View>
      {req.overBoq ? <Notice tone="wait" testID="simple-done-over">Some quantities need manager approval. You will get a notification when it is decided.</Notice> : null}
      {newOnes ? <Notice tone="info" testID="simple-done-new">{newOnes === 1 ? 'One new material' : `${newOnes} new materials`} will be checked by the purchaser first.</Notice> : null}
      {attachFailed ? <Notice tone="problem" testID="simple-done-attach">{attachFailed === 1 ? 'One attachment' : `${attachFailed} attachments`} could not be uploaded. Open the request and add it again.</Notice> : null}
      {stock && stock.length ? (
        <View style={styles.stock} testID="simple-stock">
          <Text style={styles.stockTitle}>Stock check</Text>
          {stock.map((l) => (
            <View key={l.requisitionLineId} style={styles.stockLine} testID={`simple-stock-${l.serialNo}`}>
              <Text style={styles.stockName}>{l.description}</Text>
              <Text style={styles.stockText}>{stockSentence(l)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <BigButton title="View request" icon="clipboard" onPress={onView} testID="simple-view-request" />
      <BigButton title="Request more materials" variant="secondary" onPress={onAnother} testID="simple-another" />
      <BigButton title="Go to home" variant="quiet" onPress={onHome} testID="simple-home" />
    </View>
  );
}

function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} testID={testID}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  success: { alignItems: 'center', gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#86EFAC' },
  tick: { fontSize: 44, color: colors.success, fontWeight: '800' },
  title: { fontSize: 22, fontWeight: '800', color: '#14532D', textAlign: 'center' },
  facts: { borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  factLabel: { fontSize: 16, color: colors.textMuted },
  factValue: { fontSize: 17, fontWeight: '700', color: colors.text, flexShrink: 1, textAlign: 'right' },
  stock: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  stockTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  stockLine: { gap: 2 },
  stockName: { fontSize: 16, fontWeight: '700', color: colors.text },
  stockText: { fontSize: 16, color: colors.text },
});
