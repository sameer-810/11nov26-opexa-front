import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { Lines, List, Panel } from '../../../shared/ui/page';
import { Notice } from '../../../shared/ui/simple';
import { stockPlanApi, type StockPlanLine } from '../../stockPlan/stockPlanApi';
import { RequestSteps, useTimeline } from '../components/RequisitionTimeline';
import { STATUS_WORD } from '../stage';
import type { Requisition } from '../types';
import { useIsOwner } from '../../../shared/useIsOwner';

// "5 available. 3 need to be purchased." Reading availability reserves nothing: the store and the purchaser
// still reserve, transfer and issue under their own rules.
export function stockSentence(l: Pick<StockPlanLine, 'need' | 'available' | 'toPurchase'>): string {
  if (l.need <= 0) return 'Already arranged.';
  if (l.available >= l.need) return 'Available in our stores.';
  if (l.available > 0) return `${formatNumber(l.available)} available. ${formatNumber(l.toPurchase)} need to be purchased.`;
  return 'Not in stock. It will be purchased.';
}

// After sending: where the request is now, what was asked, and what the stores have of it.
export function Submitted({ req, attachFailed }: { req: Requisition; attachFailed: number }) {
  const owner = useIsOwner();
  const time = useTimeline(req.id, req.status);
  const [stock, setStock] = useState<StockPlanLine[] | null>(null);
  useEffect(() => {
    let live = true;
    stockPlanApi.get(req.id).then((p) => { if (live) setStock(p.lines.filter((l) => l.stockLink)); }).catch(() => { if (live) setStock([]); });
    return () => { live = false; };
  }, [req.id]);
  const newOnes = req.lines.filter((l) => l.newMaterial).length;

  return (
    <View style={styles.gap} testID="simple-submitted">
      <Text style={styles.good} accessibilityLiveRegion="polite" testID="simple-success">{owner && req.status === 'open' ? 'Your material request is approved.' : 'Your material request has been submitted successfully.'}</Text>
      <RequestSteps events={time.events} status={req.status} items={`${req.lines.length} item${req.lines.length === 1 ? '' : 's'}`} neededBy={req.neededBy} />
      <Panel><Lines items={[{ label: 'Request', value: req.number, testID: 'simple-done-number' }, { label: 'Status', value: STATUS_WORD[req.status], testID: 'simple-done-status' }]} /></Panel>
      {req.overBoq && !(owner && req.status === 'open') ? <Notice tone="wait" testID="simple-done-over">Some quantities need manager approval. You will get a message when it is decided.</Notice> : null}
      {newOnes ? <Notice tone="info" testID="simple-done-new">{newOnes === 1 ? 'One new material' : `${newOnes} new materials`} will be checked by the purchaser first.</Notice> : null}
      {attachFailed ? <Notice tone="problem" testID="simple-done-attach">{attachFailed === 1 ? 'One file' : `${attachFailed} files`} could not be uploaded. Open the request and add it again.</Notice> : null}
      <List items={req.lines.map((l) => ({ key: l.id, title: l.description, right: `${formatNumber(l.qtyRequested)} ${l.unit}` }))} />
      {stock?.length ? <List title="In Our Stores" testID="simple-stock" items={stock.map((l) => ({ key: l.requisitionLineId, title: l.description, sub: stockSentence(l), testID: `simple-stock-${l.serialNo}` }))} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  good: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.success },
});
