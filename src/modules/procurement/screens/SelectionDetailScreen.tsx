import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Lines, Panel, Split, Steps, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { rupees } from '../../purchaseOrder/where';
import { procurementApi } from '../api/procurementApi';
import type { Allocation, Selection } from '../types';
import { History, Loading, errorText, styles, useLoad } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'SelectionDetail'>;
const LABEL: Record<Selection['status'], string> = { pending_approval: 'Waiting', approved: 'Approved', rejected: 'Rejected', sent_back: 'Sent Back', ordered: 'Ordered', cancelled: 'Cancelled' };
const talked = (a: Allocation) => [a.vendorName, a.negotiatedRate != null && a.quotedRate != null ? `was ${rupees(a.quotedRate)}` : '', a.lowest ? 'lowest price' : 'not the lowest price'].filter(Boolean).join(', ');
const COLS: Column<Allocation>[] = [
  { key: 'item', label: 'Item', width: 260, render: (a) => <Two title={a.description ?? ''} sub={talked(a)} /> },
  { key: 'qty', label: 'Qty', width: 110, align: 'right', render: (a) => `${formatNumber(a.qty)} ${a.unit ?? ''}` },
  { key: 'rate', label: 'Rate', width: 110, align: 'right', render: (a) => rupees(a.rate) },
  { key: 'gst', label: 'GST', width: 70, align: 'right', render: (a) => `${a.taxPercent}%` },
  { key: 'amount', label: 'Amount', width: 130, align: 'right', render: (a) => rupees(a.amount), total: (rows) => rupees(rows.reduce((t, a) => t + a.amount, 0)) },
];

export function SelectionDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const wide = useWide(900);
  const fetcher = useCallback(() => procurementApi.selection(id), [id]);
  const { data: s, error, reload } = useLoad(fetcher);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const generate = async () => {
    setBusy(true); setProblem('');
    try { await procurementApi.generatePos(id); await reload(); } catch (e) { setProblem(errorText(e)); } finally { setBusy(false); }
  };
  const tone = s?.status === 'approved' || s?.status === 'ordered' ? 'success' : s?.status === 'pending_approval' ? 'warning' : 'neutral';
  const make = s?.status === 'approved' ? <Button title="Make Orders" onPress={generate} loading={busy} style={wide ? undefined : { flex: 1 }} testID="sel-generate" /> : null;
  const agreed = s?.status === 'approved' || s?.status === 'ordered';

  return (
    <AppScreen title={s ? `Supplier Chosen For ${s.requisitionNumber ?? s.rfqNumber ?? s.number}` : 'Supplier Chosen'} onBack={() => (s ? navigation.navigate('RfqDetail', { id: s.rfqId }) : navigation.goBack())} right={wide ? make : null} footer={wide ? null : make} testID="selection-screen">
      <Loading kind="record" error={error} onRetry={reload} loaded={Boolean(s)} />
      {problem ? <ErrorBanner message={problem} /> : null}
      {s ? (
        <>
          <Split
            main={(
              <>
                <DataTable columns={COLS} rows={s.allocations} keyOf={(a) => `${a.requisitionLineId}-${a.quoteId}`} testID="sel-items" footLabel="Total" rowTestID={(a) => `sel-alloc-${a.serialNo}`} phoneRow={(a) => ({ title: a.description ?? '', sub: `${formatNumber(a.qty)} ${a.unit ?? ''} at ${rupees(a.rate)}, ${talked(a)}`, right: rupees(a.amount) })} />
                <Panel title="Why This One"><Text style={styles.text}>{s.justification}</Text></Panel>
              </>
            )}
            side={(
              <Panel title={s.number} right={<StatusChip label={LABEL[s.status]} tone={tone} testID="sel-status" />}>
                <Steps items={[
                  { state: 'done', label: 'Supplier Chosen', sub: rupees(s.amount) },
                  { state: agreed ? 'done' : s.status === 'pending_approval' ? 'now' : 'later', label: 'Approval', sub: s.status === 'pending_approval' ? 'All levels above got the message, one of them approves' : LABEL[s.status] === 'Ordered' ? 'Approved' : LABEL[s.status] },
                  { state: s.status === 'ordered' ? 'done' : s.status === 'approved' ? 'now' : 'later', label: 'Order Sent' },
                ]} />
                {s.purchaseOrderIds.length ? <Lines items={s.purchaseOrderIds.map((poId, i) => ({ label: s.purchaseOrderIds.length > 1 ? `Order ${i + 1}` : 'Order', value: 'Open', onPress: () => navigation.navigate('PurchaseOrderDetail', { id: poId }), testID: `sel-po-${i}` }))} /> : null}
              </Panel>
            )}
          />
          <History rows={s.history} />
        </>
      ) : null}
    </AppScreen>
  );
}
