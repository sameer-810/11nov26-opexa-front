import { useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { formatDate, formatDateTime, formatNumber, parseNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { Panel, QuickLinks, Steps, useWide, type Step } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { b, Note, type Act } from '../../inventory/blocks';
import { countResult, CountPage, type CountPatch, type CountRow } from '../../inventory/components/CountPage';
import { PhotoBox } from '../../documents/PhotoBox';
import { openPrint } from '../../invoice/invoiceApi';
import { AttachmentList } from '../../requisition/components/Attachments';
import { materialApi } from '../api/materialApi';
import { useSubmitKey } from '../submitKey';
import { RETURN_STATUS_LABEL, RETURN_TONE, type MaterialReturn, type WarehouseChoice } from '../types';

type Props = { r: MaterialReturn; onChange: (r: MaterialReturn) => void; onBack: () => void; top?: ReactNode };
type RLine = MaterialReturn['lines'][number];
type Settle = 'found' | 'shortage' | 'back_to_site';
// What this person can do now: choose the store, send it, count it, settle what is short, or only read.
type Mode = 'route' | 'send' | 'count' | 'settle' | 'read';
const SETTLE = [{ value: 'found', label: 'Came Later' }, { value: 'shortage', label: 'Lost On The Way' }, { value: 'back_to_site', label: 'Back At Site' }];
// Return Challan of a store issue: what did not arrive stays issued unless it turns up.
const ISSUE_SETTLE = [{ value: 'found', label: 'Came Later' }, { value: 'shortage', label: 'Lost On The Way' }, { value: 'back_to_site', label: 'Still With The Holder' }];
const DID: Record<string, string> = { created: 'Return Challan Made', requested: 'Return Asked', routed: 'Main Store Chosen', dispatched: 'Left The Site', received: 'Counted, All Came', received_short: 'Counted, Came Short', discrepancy_resolved: 'Short Quantity Settled', rejected: 'Rejected' };
const has = (v?: string) => (v ?? '').trim() !== '';

// One return, from the site's request until the counted quantity matches. The server checks every step again.
export function ReturnPage({ r, onChange, onBack, top }: Props) {
  const { user } = useAuth();
  const wide = useWide(768);
  const [stores, setStores] = useState<WarehouseChoice[]>([]);
  const [store, setStore] = useState(r.warehouseId ?? '');
  const [rows, setRows] = useState<Record<string, CountPatch>>({});
  const [act, setAct] = useState<Record<string, Settle>>({});
  const [note, setNote] = useState('');
  const [vehicle, setVehicle] = useState(r.vehicleNo ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => { if (r.status === 'requested') materialApi.warehouses().then(setStores).catch(() => setStores([])); }, [r.status]);

  const routed = r.flow === 'routed';
  const issue = r.flow === 'issue';
  const submitKey = useSubmitKey();
  const manager = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.PURCHASE_MANAGE);
  const sender = can(user, PERMS.STORE_MANAGE) || can(user, PERMS.RECEIVING_RECORD) || can(user, PERMS.PROJECT_MANAGE);
  const storeTeam = (can(user, PERMS.STORE_MANAGE) || can(user, PERMS.SETTINGS_MANAGE) || user?.role === 'owner') && r.dispatchedBy?.id !== user?.id && !(issue && r.createdBy?.id === user?.id);
  // Whoever raised a return cannot confirm it.
  const decider = (manager || (r.type === 'store' && can(user, PERMS.STORE_MANAGE))) && r.createdBy?.id !== user?.id;
  const mode: Mode = r.status === 'requested' && can(user, PERMS.PURCHASE_MANAGE) ? 'route' : r.status === 'routed' && sender ? 'send'
    : (r.status === 'dispatched' && storeTeam) || (r.status === 'pending' && decider) ? 'count' : r.status === 'discrepancy' && manager && r.receivedBy?.id !== user?.id ? 'settle' : 'read';

  const to = r.type === 'transfer' ? r.toProject?.name ?? 'Another Project' : r.type === 'vendor' ? r.vendor?.name ?? 'Supplier' : r.warehouseName ?? 'Main Store';
  const sent = (l: RLine) => l.qtyDispatched ?? l.qty;
  // Quantity that should have arrived: a store issue return has no separate dispatch step.
  const left = (l: RLine) => (issue ? l.qty : l.qtyDispatched ?? 0);
  const settleOptions = issue ? ISSUE_SETTLE : SETTLE;
  const finished = ['received', 'accepted', 'discrepancy'].includes(r.status);
  const row = (l: RLine): CountRow => ({
    id: l.id, code: l.serialNo, name: l.description, type: 'Material', unit: l.unit, sent: mode === 'send' ? l.qty : sent(l), remark: '',
    good: mode === 'send' || mode === 'count' ? rows[l.id]?.good ?? String(mode === 'send' ? l.qty : sent(l)) : finished ? String(l.qtyReceived ?? sent(l)) : '',
    broken: mode === 'count' ? rows[l.id]?.broken ?? '' : l.qtyDamaged ? String(l.qtyDamaged) : '',
  });
  const list = r.lines.map(row);
  const short = r.lines.filter((l) => left(l) - (l.qtyReceived ?? 0) > 1e-9);

  const run = async (key: string, fn: () => Promise<MaterialReturn>) => {
    setBusy(key);
    setError('');
    try {
      onChange(await fn());
      setNote('');
      setRows({});
      submitKey.done();
    } catch (e) {
      setError(e instanceof ApiError ? (e.details.length ? `${e.message}: ${e.details.map((d) => d.message).join(', ')}` : e.message) : 'Something went wrong');
    }
    setBusy('');
  };
  // A quantity must be a number between nothing and what was asked or sent.
  const wrongQty = () => {
    const x = list.find((l) => { const n = parseNumber(l.good); return n === null || n < 0 || n > l.sent; });
    if (x) setError(`${x.name}: write 0 to ${formatNumber(x.sent)} ${x.unit}`);
    return Boolean(x);
  };
  const saveCount = () => {
    if (wrongQty()) return;
    if (!routed && !issue) return void run('count', () => materialApi.decide(r.id, 'accepted', note.trim() || undefined, r.lines.filter((l) => has(rows[l.id]?.good)).map((l) => ({ lineId: l.id, qtyReceived: parseNumber(rows[l.id].good ?? '') ?? 0 }))));
    const body = { note: note || undefined, lines: list.map((l) => ({ lineId: l.id, qtyReceived: parseNumber(l.good) ?? 0, qtyDamaged: has(l.broken) ? parseNumber(l.broken) ?? -1 : undefined })) };
    void run('count', () => materialApi.receiveReturn(r.id, body, submitKey.keyFor(body)));
  };
  const reject = () => (note.trim().length < 3 ? setError('Write why it is rejected in the note') : void run('reject', () => (routed ? materialApi.rejectReturn(r.id, note.trim()) : materialApi.decide(r.id, 'rejected', note.trim()))));
  const print = async (kind: 'challan' | 'gatepass') => {
    try { await openPrint((await materialApi.printLink(r.id, kind)).url); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not open'); }
  };

  const save: Partial<Record<Mode, Act>> = {
    route: { title: 'Save Main Store', onPress: () => (store ? void run('route', () => materialApi.routeReturn(r.id, store, note || undefined)) : setError('Choose the main store')), loading: busy === 'route', testID: 'return-route-save' },
    send: { title: 'Make Return Challan', onPress: () => { if (!wrongQty()) void run('send', () => materialApi.dispatchReturn(r.id, { vehicleNo: vehicle || undefined, lines: list.map((l) => ({ lineId: l.id, qty: parseNumber(l.good) ?? 0 })) })); }, loading: busy === 'send', testID: 'return-dispatch-save' },
    count: { title: 'Save Count', icon: 'check', onPress: saveCount, loading: busy === 'count', testID: routed || issue ? 'return-receive-save' : 'return-accept' },
    settle: { title: 'Save And Close', icon: 'check', onPress: () => { const body = { remarks: note.trim(), lines: short.filter((l) => act[l.id]).map((l) => ({ lineId: l.id, action: act[l.id] })) }; void run('settle', () => materialApi.resolveReturn(r.id, body, submitKey.keyFor(body))); }, loading: busy === 'settle', testID: 'return-resolve-save' },
  };
  // On a phone the two count buttons fill the bottom; printing is in the panel.
  const printAbove = wide || mode !== 'count';
  const printable = !routed || Boolean(r.dispatchedAt);
  const actions: Act[] = [
    ...(printable && printAbove ? [{ title: 'Print', onPress: () => void print('challan'), testID: 'return-print-challan' }] : []),
    ...(mode === 'count' ? [{ title: 'All Came', onPress: () => setRows({}), testID: 'return-all' }] : []),
    ...(save[mode] ? [{ ...save[mode], primary: true } as Act] : []),
  ];

  const text = mode === 'count' ? (r.type === 'store' ? 'Count each item and write what you received. It must match the return challan.' : `Write what reached ${to}. It must match the return challan.`)
    : mode === 'send' ? 'Write what is leaving now. The main store will count the same list.' : mode === 'route' ? 'Choose the main store it goes to.' : mode === 'settle' ? 'Less came than was sent. Settle each line below.'
      : { requested: 'Waiting for the main store to be chosen.', routed: 'Waiting for the site to send it.', dispatched: 'On the way. The main store counts what comes.', pending: 'Waiting for the count.', discrepancy: 'Less came than was sent. A manager settles it.', received: 'Counted and added to the stock.', accepted: 'Counted and finished.', rejected: 'This return was rejected.' }[r.status];
  const gone = routed ? r.dispatchedAt : r.createdAt;
  const closed = ['received', 'accepted'].includes(r.status);
  const steps: Step[] = [
    { state: 'done', label: 'Collected At Site', sub: r.createdBy?.name ?? undefined, right: formatDate(r.createdAt), testID: 'return-step-requested' },
    ...(routed ? [{ state: r.status === 'requested' ? 'now' : r.warehouseId ? 'done' : 'later', label: 'Main Store Chosen', sub: r.warehouseName ?? undefined, right: r.routedAt ? formatDate(r.routedAt) : undefined, testID: 'return-step-routed' } as Step] : []),
    { state: gone ? 'done' : r.status === 'routed' ? 'now' : 'later', label: 'Return Challan Made', sub: [r.gatePassNo && `Gate pass ${r.gatePassNo}`, r.vehicleNo && `vehicle ${r.vehicleNo}`].filter(Boolean).join(', ') || 'By the project store', right: gone ? formatDate(gone) : undefined, testID: 'return-step-dispatched' },
    { state: finished ? 'done' : gone && r.status !== 'rejected' ? 'now' : 'later', label: r.type === 'store' ? 'Main Store Counts' : 'Counted At The Other End', sub: r.receivedBy?.name, right: r.receivedAt ? formatDate(r.receivedAt) : undefined, testID: 'return-step-counted' },
    { state: closed ? 'done' : r.status === 'discrepancy' ? 'now' : 'later', label: 'Matched And Closed', sub: r.status === 'discrepancy' ? 'Quantity does not match' : undefined, testID: 'return-step-received' },
  ];
  const less = mode === 'count' ? list.flatMap((l) => { const x = countResult(l, true); const n = l.sent - (parseNumber(l.good) ?? l.sent); return x && n > 0 ? [`${formatNumber(n)} ${l.unit} ${l.name}`] : []; }) : [];

  return (
    <CountPage
      title={`${gone ? 'Return Challan' : 'Return'} ${r.number}`} onBack={onBack} testID="return-detail-screen" actions={actions} top={top} from={`${r.projectName ?? 'Project'} Project Store`} to={to} text={text}
      words={mode === 'send' ? { sent: 'Asked', good: 'Send Now' } : { sent: issue ? 'Requested' : gone ? 'On Return Challan' : 'Asked', good: 'You Received' }} check={mode === 'send' || !(finished || mode === 'count') ? '' : 'Match'} okWord="Matched"
      ids={{ good: mode === 'send' ? 'return-send' : 'return-got', broken: 'return-damaged', row: 'return-line', result: 'return-match' }} brokenInside withBroken={(routed || issue) && (mode === 'count' || list.some((l) => has(l.broken)))}
      rows={list} editing={mode === 'send' || mode === 'count'} onChange={(id, patch) => setRows((x) => ({ ...x, [id]: { ...x[id], ...patch } }))} problem={error} problemID="return-error"
      side={(
        <>
          <Panel title="Where It Is" right={<StatusChip label={RETURN_STATUS_LABEL[r.status]} tone={RETURN_TONE[r.status]} testID="return-status" />} testID="return-flow">
            <Steps items={steps} />
            {mode === 'route' ? <SelectField label="Main Store" value={store} onChange={setStore} options={stores.map((w) => ({ value: w.id, label: w.name }))} placeholder="Choose the main store" testID="return-route-store" /> : null}
            {mode === 'send' ? <TextField label="Vehicle Number" value={vehicle} onChangeText={setVehicle} placeholder="MH04AB1234" autoCapitalize="characters" testID="return-vehicle" /> : null}
            {mode === 'count' ? <TextField label="Received By" value={user?.name ?? ''} editable={false} /> : null}
            {['route', 'count', 'settle'].includes(mode) ? <TextField label={mode === 'settle' ? 'What Was Checked' : 'Note'} value={note} onChangeText={setNote} placeholder={mode === 'settle' ? 'Needed' : 'Optional'} maxLength={300} testID="return-note" /> : null}
            {gone && r.projectId ? <PhotoBox of={{ projectId: r.projectId, type: 'return', id: r.id, label: `Return ${r.number}` }} canAdd={mode === 'count'} testID="return-photos" /> : null}
            {mode === 'route' || (mode === 'count' && !routed && !issue) ? <Button title="Reject This Return" variant="ghost" onPress={reject} loading={busy === 'reject'} testID="return-reject" /> : null}
          </Panel>
          <Panel title="About This Return">
            <Text style={b.text}>{r.reason}</Text>
            <Text style={b.small} testID="return-store-info">{[r.returnable ? 'Comes back to site later' : 'Does not come back to site', r.gatePassNo && `gate pass ${r.gatePassNo}`, r.vehicleNo && `vehicle ${r.vehicleNo}`, r.challanNo && `reference ${r.challanNo}`].filter(Boolean).join(', ')}</Text>
            {r.decidedAt && !routed ? <Text style={b.small} testID="return-decided">{r.status === 'accepted' ? 'Confirmed' : 'Rejected'} by {r.decidedBy?.name ?? 'someone'} on {formatDateTime(r.decidedAt)}{r.decisionNote ? `, ${r.decisionNote}` : ''}</Text> : null}
            <AttachmentList items={r.attachments ?? []} onError={setError} fetchFile={(a) => materialApi.downloadAttachment(r.id, a)} />
            <QuickLinks label="Print" items={[...(printable && !printAbove ? [{ label: 'Print Challan', onPress: () => void print('challan'), testID: 'return-print-challan' }] : []), ...(r.gatePassNo ? [{ label: 'Print Gate Pass', onPress: () => void print('gatepass'), testID: 'return-print-gatepass' }] : [])]} />
          </Panel>
          {r.history?.length ? <Panel title="History" testID="return-history"><Steps items={r.history.map((h) => ({ state: 'done' as const, label: DID[h.action] ?? h.action.replace(/_/g, ' '), sub: [h.by?.name, formatDateTime(h.at), h.note].filter(Boolean).join(', ') }))} /></Panel> : null}
        </>
      )}
    >
      {less.length ? <Note bold={`${less.join(', ')} ${less.length > 1 ? 'are' : 'is'} short.`} testID="return-short">When you save, {r.createdBy?.name ?? 'the sender'} gets a message.{r.type === 'store' ? ` The short quantity stays open against ${r.projectName ?? 'the project'} until it is settled.` : ''}</Note> : null}
      {mode === 'settle' ? short.map((l) => (
        <Panel key={l.id} title={l.description} note={`Sent ${formatNumber(left(l))}, received ${formatNumber(l.qtyReceived ?? 0)} ${l.unit}`} testID={`return-settle-${l.serialNo}`}>
          <ChoiceChips label="What Happened To The Rest" value={act[l.id] ?? ''} onChange={(v) => setAct((a) => ({ ...a, [l.id]: v as Settle }))} options={settleOptions} testID={`return-resolve-${l.serialNo}`} />
        </Panel>
      )) : null}
      {r.lines.filter((l) => l.toSerialNo || l.qtyBack || l.resolution).map((l) => (
        <View key={l.id}><Text style={b.small}>{l.description}: {[l.toSerialNo && `item ${l.toSerialNo} at ${r.toProject?.name}`, l.qtyBack && `${formatNumber(l.qtyBack)} ${l.unit} back at site`, l.resolution && settleOptions.find((x) => x.value === l.resolution)?.label].filter(Boolean).join(', ')}</Text></View>
      ))}
    </CountPage>
  );
}
