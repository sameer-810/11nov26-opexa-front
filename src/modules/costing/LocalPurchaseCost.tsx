import { View } from 'react-native';
import { formatDate, formatNumber } from '../../shared/format';
import { Lines, Panel } from '../../shared/ui/page';
import { DataTable } from '../../shared/ui/DataTable';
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
      <DataTable testID="pc-lp-rows" rows={lp.rows ?? []} keyOf={(r) => r.id} rowTestID={(r) => `pc-lp-${r.number}`} onRowPress={(r) => onOpen(r.id)} columns={[
        { key: 'item', label: 'Item', width: 240, render: (r) => `${r.description}${r.inBoq ? '' : ' (outside BOQ)'}` },
        { key: 'qty', label: 'Quantity', width: 100, align: 'right', render: (r) => `${formatNumber(r.qty)} ${r.unit}` },
        { key: 'number', label: 'Purchase', width: 220, render: (r) => [r.number, r.vendorName, r.billNo ? `bill ${r.billNo}` : '', formatDate(r.purchaseDate)].filter(Boolean).join(', ') },
        { key: 'paid', label: 'Payment And Bill', width: 220, render: (r) => `${PAYMENT_STATUS[r.paymentStatus as PaymentStatus] ?? r.paymentStatus}, ${r.documents ? `${r.documents} document${r.documents === 1 ? '' : 's'}` : 'no bill attached'}` },
        { key: 'status', label: 'Status', width: 170, render: (r) => <StatusChip label={LP_STATUS[r.status as LpStatus]?.label ?? r.status} tone={LP_STATUS[r.status as LpStatus]?.tone ?? 'neutral'} /> },
        { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (r) => rupees(r.amount) },
      ]} />
    </View>
  );
}
