import { useCallback, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Panel, Steps } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import { ActionPage, b, type Act } from '../../inventory/blocks';
import { CountPage, type CountPatch } from '../../inventory/components/CountPage';
import { HandoverActions } from '../../inventory/components/HandoverActions';
import { useAction, useData } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';

const IDS = { good: 'trf-good', broken: 'trf-broken', remark: 'trf-remark', row: 'trf-line', result: 'trf-result' };
type Row = { good: string; broken: string; remark: string };
const num = (v: string) => parseNumber(v) ?? 0;

// A challan from the main store that reached a site. A named receiver writes good and broken; the rest is short.
export function ReceiveTransfer({ id, onBack }: { id: string; onBack: () => void }) {
  const { user } = useAuth();
  const fetcher = useCallback(async () => {
    const t = await inventoryApi.transfer(id);
    return { t, project: (await projectApi.get(t.to.id).catch(() => null))?.name ?? 'Project' };
  }, [id]);
  const { data, error, reload } = useData(fetcher);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [note, setNote] = useState('');
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  if (!data) return <ActionPage title="Receive Challan" onBack={onBack} actions={[]}>{error ? <ErrorState message={error} onRetry={reload} /> : <ActivityIndicator />}</ActionPage>;

  const { t, project } = data;
  const onWay = ['dispatched', 'partially_received'].includes(t.status);
  const named = Boolean(t.receiverId);
  const editing = onWay && (!named || t.receiverId === user?.id);
  const lines = editing ? t.lines.filter((l) => l.inTransit > 0) : t.lines.filter((l) => l.qtyDispatched > 0);
  const row = (l: (typeof lines)[number]): Row => rows[l.id] ?? { good: String(l.inTransit), broken: '', remark: '' };
  const change = (lineId: string, patch: CountPatch) => setRows((r) => ({ ...r, [lineId]: { ...row(t.lines.find((l) => l.id === lineId)!), ...patch } }));
  const save = () => {
    const wrong = lines.find((l) => parseNumber(row(l).good) === null || num(row(l).good) + num(row(l).broken) > l.inTransit);
    if (wrong) return setProblem(`${wrong.name}: write what came, up to ${formatNumber(wrong.inTransit)} ${wrong.unit}`);
    const text = [note.trim(), ...lines.filter((l) => row(l).remark.trim()).map((l) => `${l.name}: ${row(l).remark.trim()}`)].filter(Boolean).join('. ').slice(0, 300);
    return run('save', () => (named
      ? inventoryApi.confirm(t.id, { note: text, lines: lines.map((l) => ({ lineId: l.id, accepted: num(row(l).good), damaged: num(row(l).broken), short: Number((l.inTransit - num(row(l).good) - num(row(l).broken)).toFixed(3)) })) })
      : inventoryApi.receive(t.id, lines.map((l) => ({ lineId: l.id, qty: num(row(l).good) })).filter((l) => l.qty > 0))));
  };
  const actions: Act[] = editing ? [
    { title: 'All Came', onPress: () => setRows({}), testID: 'trf-all' },
    { title: 'Save', icon: 'check', primary: true, onPress: () => void save(), loading: busy === 'save', testID: 'trf-save' },
  ] : [];
  return (
    <CountPage
      title={`${editing ? 'Receive ' : ''}Challan ${t.challanNo || t.number}`} onBack={onBack} testID="receive-transfer" actions={actions} from="Main Store" to={`${project} Project Store`}
      text={editing ? 'Count each item and write what came. When you save, it is added to this project store.' : onWay ? 'Waiting for the person it was sent to.' : 'This challan was counted at site.'}
      words={{ sent: 'On Challan', good: 'Came' }} withBroken={named} ids={IDS} editing={editing} onChange={change} problem={problem} problemID="trf-problem"
      rows={lines.map((l) => ({ id: l.id, code: l.name, name: l.name, unit: l.unit, sent: editing ? l.inTransit : l.qtyDispatched, ...(editing ? row(l) : { good: onWay ? '' : String(l.qtyReceived), broken: String(l.qtyDamaged || ''), remark: '' }) }))}
      side={(
        <Panel title={project}>
          <Steps items={[
            { state: 'done', label: 'Left Main Store', sub: t.vehicleNo ? `Vehicle ${t.vehicleNo}` : undefined, right: formatDate(t.dispatchedAt) },
            { state: onWay ? 'now' : 'done', label: 'At Site', sub: editing ? 'You are counting' : undefined, right: onWay ? 'Now' : undefined },
            { state: onWay ? 'later' : 'done', label: 'In Project Store', sub: onWay ? 'Added when you save' : 'Added' },
          ]} />
          {editing ? <TextField label="Received By" value={user?.name ?? ''} editable={false} /> : null}
          {editing && named ? <TextField label="Note" value={note} onChangeText={setNote} placeholder="Optional" maxLength={300} testID="trf-note" /> : null}
          {t.gatePassNo ? <Text style={b.small}>Gate pass {t.gatePassNo}</Text> : null}
        </Panel>
      )}
    >
      {!onWay ? <HandoverActions t={t} onDone={() => void reload()} /> : null}
    </CountPage>
  );
}
