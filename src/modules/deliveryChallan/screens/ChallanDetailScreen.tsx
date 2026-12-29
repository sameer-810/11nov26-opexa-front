import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatDate, formatDateTime, formatNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FromTo, Lines, Panel, QuickLinks, Split, Steps, Two } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { ActionPage, b, Note, type Act } from '../../inventory/blocks';
import { openPrint } from '../../invoice/invoiceApi';
import { AttachmentList } from '../../requisition/components/Attachments';
import { challanApi } from '../api/challanApi';
import { CHALLAN_STATUS, type ChallanLine, type DeliveryChallan } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ChallanDetail'>;

const HELP = 'What came on this challan, who received it, and what is still to come.';
const HISTORY = { created: 'Created', confirmed: 'Confirmed', cancelled: 'Cancelled' } as const;

export function ChallanDetailScreen({ navigation, route }: Props) {
  const { id, justCreated, attachFailed } = route.params;
  const { user } = useAuth();
  const [dc, setDc] = useState<DeliveryChallan | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setDc(await challanApi.get(id));
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const back = () => (dc ? navigation.navigate('RequisitionDetail', { id: dc.requisitionId }) : navigation.navigate('Challans'));
  if (loadError) return <AppScreen title="Challan" onBack={() => navigation.navigate('Challans')}><ErrorState message={loadError} onRetry={load} /></AppScreen>;
  if (!dc) return <AppScreen title="Challan" onBack={() => navigation.navigate('Challans')}><Skeleton kind="record" /></AppScreen>;

  const cancelled = dc.status === 'cancelled';
  const pending = dc.status === 'pending_confirmation';
  const manager = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.STORE_MANAGE);
  const mine = dc.preparedBy?.id === user?.id;
  // D4: a second person confirms; the one who recorded it may withdraw it while it waits.
  const canConfirm = pending && manager && !mine;
  const canCancel = (dc.status === 'active' && manager) || (pending && (manager || mine));
  const act = async (what: string, fn: () => Promise<void>) => {
    setBusy(what);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    }
    setBusy('');
  };
  const doCancel = () => {
    if (reason.trim().length < 3) return setError('Give a reason for cancelling');
    return act('cancel', async () => {
      setDc(await challanApi.cancel(dc.id, reason.trim()));
      setCancelling(false);
    });
  };

  const actions: Act[] = [
    { title: 'Print Challan', short: 'Print', onPress: () => void act('print', async () => openPrint((await challanApi.printLink(dc.id)).url)), loading: busy === 'print', testID: 'dc-print' },
    ...(canConfirm ? [{ title: 'Material Received', short: 'Received', icon: 'check' as const, primary: true, onPress: () => void act('confirm', async () => setDc(await challanApi.confirm(dc.id))), loading: busy === 'confirm', testID: 'dc-confirm' }] : []),
  ];
  const qty = (n: number, l: ChallanLine) => `${formatNumber(n)} ${l.unit}`;
  const columns: Column<ChallanLine>[] = [
    { key: 'item', label: 'Item', width: 260, render: (l) => (l.specification ? <Two title={l.description} sub={l.specification} /> : l.description) },
    { key: 'asked', label: 'Asked', width: 100, align: 'right', render: (l) => qty(l.qtyApproved, l) },
    { key: 'now', label: 'On This Challan', width: 120, align: 'right', render: (l) => qty(l.qty, l), textStyle: () => ({ fontWeight: '600' }) },
    { key: 'came', label: 'Came So Far', width: 110, align: 'right', hidden: cancelled, render: (l) => qty(l.cumulative, l) },
    { key: 'left', label: 'Still To Come', width: 110, align: 'right', hidden: cancelled, render: (l) => qty(l.pending, l) },
  ];
  const who = (p: { name: string } | null) => p?.name ?? '-';

  return (
    <ActionPage title={`Challan ${dc.number}`} help={HELP} onBack={back} testID="challan-detail-screen" actions={actions}>
      {justCreated ? <Text style={b.good} testID="dc-created">Challan {dc.number} created. {pending ? 'Stock is added once the store or project manager confirms it.' : 'Stock at site is updated.'}</Text> : null}
      {pending ? <Note bold="Waiting for confirmation." testID="dc-awaiting">The quantity is held for this challan. It is added to the project store when the store or project manager confirms that the material came.{mine && manager ? ' You wrote this challan, so someone else must confirm it.' : ''}</Note> : null}
      {attachFailed ? <ErrorBanner message="The challan was saved, but some papers could not be uploaded." testID="dc-attach-failed" /> : null}
      {error && !cancelling ? <ErrorBanner message={error} testID="dc-error" /> : null}
      {cancelled ? (
        <Panel title="This Challan Is Cancelled">
          <Text style={b.bad} testID="dc-cancelled">Cancelled by {who(dc.cancelledBy)} on {formatDateTime(dc.cancelledAt)}: {dc.cancelReason}</Text>
          <Text style={b.text} testID="dc-cancelled-note">The quantities were taken back out of stock. Open the material request to see what is pending now.</Text>
        </Panel>
      ) : null}
      <FromTo from={dc.supplierName || 'Main Store'} to={`${dc.projectName ?? 'Project'} Project Store`} text={`For ${dc.requisitionNumber ?? 'a material request'}, ${formatDate(dc.date)}`} />
      <Split
        main={(
          <>
            <DataTable testID="dc-lines" columns={columns} rows={dc.lines} keyOf={(l) => l.id} rowTestID={(l) => `dc-line-${l.serialNo}`} phoneRow={(l) => ({ title: l.description, sub: cancelled ? `${qty(l.qtyApproved, l)} asked` : `${qty(l.qtyApproved, l)} asked, ${qty(l.pending, l)} still to come`, right: qty(l.qty, l) })} />
            {dc.lines.filter((l) => (l.qtyRejected ?? 0) > 0).map((l) => <Panel key={l.id} testID={`dc-rejected-${l.serialNo}`}><Text style={b.bad}>{qty(l.qtyRejected ?? 0, l)} Not Taken</Text><Text style={b.text}>{l.description}: {l.rejectReason}. It is still to come on the request.</Text></Panel>)}
            <AttachmentList items={dc.attachments} onError={setError} fetchFile={(a) => challanApi.downloadAttachment(dc.id, a)} />
          </>
        )}
        side={(
          <>
            <Panel title={dc.projectName ?? 'Project'} right={<StatusChip label={CHALLAN_STATUS[dc.status].label} tone={cancelled ? 'danger' : CHALLAN_STATUS[dc.status].tone} testID="dc-status" />} testID="dc-info">
              <Lines items={[
                { label: 'Supplier', value: dc.supplierName || '-' }, ...(dc.vendorChallanNo ? [{ label: 'Their Challan', value: dc.vendorChallanNo }] : []), ...(dc.vehicleNo ? [{ label: 'Vehicle', value: dc.vehicleNo }] : []),
                { label: 'Written By', value: who(dc.preparedBy) }, { label: 'Received By', value: dc.receivedByName || '-' },
                ...(dc.confirmedBy ? [{ label: 'Confirmed By', value: dc.confirmedBy.name, sub: formatDateTime(dc.confirmedAt), testID: 'dc-confirmed-by' }] : []),
                ...(dc.challanType === 'returnable' ? [{ label: 'Must Go Back', value: dc.returnBy ? `By ${formatDate(dc.returnBy)}` : 'Yes', testID: 'dc-returnable' }] : []),
              ]} />
              {dc.deliveryAddress ? <Text style={b.small}>Deliver to {dc.deliveryAddress}</Text> : null}
              {dc.remarks ? <Text style={b.text}>{dc.remarks}</Text> : null}
              <QuickLinks label="This challan" items={[{ label: 'Open Material Request', onPress: () => navigation.navigate('RequisitionDetail', { id: dc.requisitionId }), testID: 'dc-open-mr' }, ...(canCancel ? [{ label: 'Cancel Challan', onPress: () => { setError(''); setCancelling(true); }, testID: 'dc-cancel' }] : [])]} />
            </Panel>
            <Panel title="History" testID="dc-history"><Steps items={dc.history.map((h) => ({ state: 'done' as const, label: `${HISTORY[h.action]} by ${who(h.by)}`, sub: [formatDateTime(h.at), h.comment].filter(Boolean).join(', ') }))} /></Panel>
          </>
        )}
      />
      {cancelling ? (
        <Dialog title="Cancel This Challan" help={pending ? 'The held quantity is released. No stock was added yet. The challan stays on record.' : 'The stock this challan added is taken back and the quantity is pending again. The challan stays on record.'} onClose={() => setCancelling(false)}
          footer={<><Button title="Keep It" variant="outline" onPress={() => setCancelling(false)} /><Button title="Yes, Cancel Challan" onPress={() => void doCancel()} loading={busy === 'cancel'} testID="dc-cancel-confirm" /></>}>
          <TextField label="Why Cancel" value={reason} onChangeText={setReason} testID="dc-cancel-reason" />
          {error ? <ErrorBanner message={error} testID="dc-error" /> : null}
        </Dialog>
      ) : null}
    </ActionPage>
  );
}
