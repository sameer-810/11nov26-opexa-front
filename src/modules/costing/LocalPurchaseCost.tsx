import { Text, View } from 'react-native';
import { formatDate, formatNumber } from '../../shared/format';
import { Lines, List, Panel } from '../../shared/ui/page';
import { StatusChip } from '../../shared/ui/StatusChip';
import { s } from '../inventory/ui';
import { LP_STATUS, PAYMENT_STATUS, type LpStatus, type PaymentStatus } from '../localPurchase/types';
import { rupees, type LpCosting } from './costingApi';

// Local purchases in the project's cost: what is counted (received), on the way, waiting for approval and still
// to pay; each purchase opens its bill.
export function LocalPurchaseCost({ lp, onOpen }: { lp: LpCosting; onOpen: (id: string) => void }) {
  if (!lp.count) return null;
  return (
    <View style={s.list} testID="pc-local-purchases">
      <Panel title="Local Purchases" note="Received ones are already inside the material cost.">
        <Lines items={[
          { label: 'Received and counted', sub: `BOQ items ${rupees(lp.countedBoq)}, other items ${rupees(lp.countedNonBoq)}`, value: rupees(lp.counted), testID: 'pc-lp-counted' },
          { label: 'Approved, not received yet', value: rupees(lp.committed), testID: 'pc-lp-committed' },
          { label: 'Waiting for approval', value: rupees(lp.pendingApproval), testID: 'pc-lp-pending' },
          { label: 'Still to pay', value: rupees(lp.unpaid), testID: 'pc-lp-unpaid' },
        ]} />
      </Panel>
      <List items={(lp.rows ?? []).map((r) => ({
        key: r.id, testID: `pc-lp-${r.number}`, onPress: () => onOpen(r.id),
        title: `${r.description}, ${formatNumber(r.qty)} ${r.unit}${r.inBoq ? '' : ' (outside BOQ)'}`,
        sub: `${r.number}, ${r.vendorName}${r.billNo ? `, bill ${r.billNo}` : ''}, ${formatDate(r.purchaseDate)}, ${PAYMENT_STATUS[r.paymentStatus as PaymentStatus] ?? r.paymentStatus}, ${r.documents ? `${r.documents} document${r.documents === 1 ? '' : 's'}` : 'no bill attached'}`,
        right: <View style={s.row}><StatusChip label={LP_STATUS[r.status as LpStatus]?.label ?? r.status} tone={LP_STATUS[r.status as LpStatus]?.tone ?? 'neutral'} /><Text style={s.title}>{rupees(r.amount)}</Text></View>,
      }))} />
    </View>
  );
}
