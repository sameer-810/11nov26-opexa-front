import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { api, ApiError } from '../../../shared/api/apiClient';
import { formatDate, formatDateTime, formatNumber, parseNumber } from '../../../shared/format';
import { submitOrQueue } from '../../../shared/offline/outbox';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Panel, QuickLinks, Steps } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { b, type Act } from '../../inventory/blocks';
import { CountPage, type CountPatch } from '../../inventory/components/CountPage';
import { PhotoBox } from '../../documents/PhotoBox';
import { invoiceApi, openPrint } from '../../invoice/invoiceApi';
import { projectApi } from '../../project/api/projectApi';
import { receivingApi } from '../api/receivingApi';
import { canRecordAtSite } from '../canRecord';
import { LOT_LABEL, LOT_TONE, type Lot } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'LotDetail'>;
type Row = { good: string; broken: string; remark: string };
const IDS = { good: 'rcv-good', broken: 'rcv-damaged', remark: 'rcv-remark', row: 'lot-line', result: 'lot-result' };

// One supplier challan that reached the site: count it, and it is added to the project store.
export function LotDetailScreen({ navigation, route }: Props) {
  const { projectId, lotId } = route.params;
  const { user } = useAuth();
  const [lot, setLot] = useState<Lot | null>(null);
  const [project, setProject] = useState('');
  const [canRecord, setCanRecord] = useState(false);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [notes, setNotes] = useState('');
  const [overReason, setOverReason] = useState('');
  const [error, setError] = useState('');
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  // Start with "everything arrived in good condition"; the person only changes what differs.
  const allCame = (l: Lot) => setRows(Object.fromEntries(l.lines.map((x) => [x.id, { good: String(x.qty), broken: '', remark: '' }])));
  useEffect(() => {
    // The project is only needed for its name and to decide whether this person may check the lot in.
    Promise.all([receivingApi.lot(projectId, lotId), projectApi.get(projectId).catch(() => null)])
      .then(([l, p]) => {
        setLot(l);
        setProject(p?.name ?? 'Project');
        setCanRecord(canRecordAtSite(user, p?.memberIds ?? []));
        allCame(l);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load'));
  }, [projectId, lotId, user]);

  const back = () => navigation.navigate('ProjectLots', { id: projectId });
  if (!lot) return <AppScreen title="Receive Challan" onBack={back}>{error ? <ErrorBanner message={error} /> : <Skeleton kind="record" />}</AppScreen>;

  const open = lot.status === 'in-transit';
  const editing = open && canRecord;
  const change = (id: string, patch: CountPatch) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));
  const extra = lot.lines.some((x) => (parseNumber(rows[x.id]?.good ?? '') ?? 0) + (parseNumber(rows[x.id]?.broken ?? '') ?? 0) > x.qty);

  const submit = async () => {
    setError('');
    setLineErrors({});
    const errs: Record<string, string> = {};
    const lines = lot.lines.map((x) => {
      const good = parseNumber(rows[x.id]?.good ?? '');
      const damaged = parseNumber(rows[x.id]?.broken ?? '') ?? 0;
      if (good === null || good < 0) errs[x.id] = 'Write the good quantity (0 if nothing came)';
      // More than the lot: allowed within the company tolerance, beyond it only with a reason (sent for approval).
      else if (good + damaged > x.qty && overReason.trim().length < 3) errs[x.id] = `Only ${formatNumber(x.qty)} ${x.unit} came in this lot. Give a reason below to send the extra for approval.`;
      return { lineId: x.id, qtyReceived: good ?? 0, qtyDamaged: damaged, remark: rows[x.id]?.remark.trim() || undefined };
    });
    if (Object.keys(errs).length) {
      setLineErrors(errs);
      return setError('Check the quantities');
    }
    setBusy(true);
    try {
      const r = await submitOrQueue<Lot>(`Check in Delivery ${lot.lotNo}`, 'POST', `/projects/${projectId}/lots/${lotId}/receive`, { notes: notes.trim() || undefined, overReceiptReason: overReason.trim() || undefined, lines });
      if (r.queued) {
        setCanRecord(false);
        setMessage('No network. Saved on this phone - it will be sent automatically when you are back online.');
        setBusy(false);
        return;
      }
      const done = r.data;
      setLot(done);
      setMessage(done.overReceipts?.some((o) => o.status === 'pending_approval') ? 'Saved. The extra quantity is held for approval.' : done.status === 'received' ? 'Saved. Everything came and is in the project store.' : 'Saved. The buyer has been told what was short or broken.');
    } catch (e) {
      if (e instanceof ApiError) {
        setLineErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
        setError(e.message);
      } else setError('Something went wrong');
    }
    setBusy(false);
  };
  const print = (link: () => Promise<{ url: string }>) => async () => { try { await openPrint((await link()).url); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not open'); } };
  const actions: Act[] = editing ? [
    { title: 'All Came', onPress: () => allCame(lot), testID: 'rcv-all' },
    { title: 'Save', icon: 'check', primary: true, onPress: () => void submit(), loading: busy, testID: 'rcv-submit' },
  ] : [];

  return (
    <CountPage
      title={`${editing ? 'Receive ' : ''}Challan ${lot.challanNo}`} onBack={back} testID="lot-detail-screen" actions={actions} from={lot.vendorName ?? 'Supplier'} to={`${project} Project Store`}
      text={editing ? 'Count each item and write what came. When you save, it is added to this project store.' : open ? 'Waiting for the site team to count it.' : 'This challan was counted and added to the project store.'}
      words={{ sent: 'On Challan', good: 'Came' }} withBroken ids={IDS} editing={editing} onChange={change} problem={error} problemID="rcv-error"
      rows={lot.lines.map((x) => ({ id: x.id, code: x.serialNo, name: x.description, unit: x.unit, sent: x.qty, error: lineErrors[x.id], ...(open ? editing ? rows[x.id] : { good: '', broken: '', remark: '' } : { good: String(x.qtyReceived ?? 0), broken: String(x.qtyDamaged), remark: x.remark }) }))}
      top={message ? <Text style={b.good} accessibilityLiveRegion="polite" testID="lot-message">{message}</Text> : null}
      side={(
        <Panel title={project} right={<StatusChip label={LOT_LABEL[lot.status]} tone={LOT_TONE[lot.status]} testID="lot-status" />} testID="lot-side">
          <Text style={b.small}>Lot {lot.lotNo} of {lot.poNumber}{lot.vehicleNo ? `, vehicle ${lot.vehicleNo}` : ''}</Text>
          <Steps items={[
            { state: 'done', label: 'Left The Supplier', sub: lot.vendorName ?? undefined, right: formatDate(lot.dispatchDate) },
            { state: open ? 'now' : 'done', label: 'At Site', sub: editing ? 'You are counting' : open ? 'To be counted' : `Counted by ${lot.receivedBy?.name ?? 'someone'}`, right: open ? 'Now' : formatDate(lot.receivedAt), testID: 'lot-received-by' },
            { state: open ? 'later' : 'done', label: 'In Project Store', sub: open ? 'Added when you save' : `Added on ${formatDateTime(lot.receivedAt)}` },
          ]} />
          {editing ? <TextField label="Received By" value={user?.name ?? ''} editable={false} testID="rcv-by" /> : null}
          <PhotoBox of={{ projectId, type: 'lot', id: lotId, label: `Challan ${lot.challanNo}` }} label="Photo Of Challan" canAdd={canRecord} testID="rcv-photo" />
          {editing ? <TextField label="Note" value={notes} onChangeText={setNotes} placeholder="Optional" testID="rcv-notes" /> : lot.receiptNotes ? <Text style={b.text}>{lot.receiptNotes}</Text> : null}
          <QuickLinks label="Print" items={[
            { label: 'Print Lot', onPress: print(() => invoiceApi.lotPrintLink(projectId, lotId)), testID: 'lot-print' },
            ...(lot.receivedAt ? [{ label: 'Print Receipt', onPress: print(() => api<{ url: string }>(`/projects/${projectId}/lots/${lotId}/grn-print-link`)), testID: 'lot-grn-print' }] : []),
          ]} />
        </Panel>
      )}
    >
      {editing && extra ? <Panel title="More Came Than The Challan"><TextField label="Reason For The Extra Quantity" value={overReason} onChangeText={setOverReason} testID="rcv-over-reason" /><Text style={b.small}>The extra quantity is held until it is approved.</Text></Panel> : null}
      {lot.overReceipts?.map((o) => (
        <Panel key={o.id} title={`${o.number}, Extra Quantity`} note={o.status === 'pending_approval' ? 'Held for approval' : o.status === 'approved' ? 'Approved and taken into stock' : 'Rejected: return it to the supplier'} testID={`over-receipt-${o.number}`}>
          <Text style={b.text}>{o.lines.map((l) => `${l.description}: ${formatNumber(l.qty)} ${l.unit}`).join(', ')}. {o.reason}</Text>
          {o.poAmendments.length ? <Text style={b.small}>Order raised: {o.poAmendments.map((a) => `${formatNumber(a.oldQty)} to ${formatNumber(a.newQty)}`).join(', ')}</Text> : null}
        </Panel>
      ))}
    </CountPage>
  );
}
