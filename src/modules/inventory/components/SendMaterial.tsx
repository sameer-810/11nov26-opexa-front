import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { printGrid } from '../../../shared/tableExport';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { Panel, Split, Steps } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { projectApi } from '../../project/api/projectApi';
import { inventoryApi } from '../api/inventoryApi';
import { ActionPage, QtyBox } from '../blocks';
import type { TransferLine } from '../types';
import { useAction, useData } from '../ui';

const HELP = 'Send material from the main store to a project. A challan is made when you press Send.';

// One approved request to the main store: how much leaves now, on which vehicle, and who receives it.
export function SendMaterial({ id, onBack }: { id: string; onBack: () => void }) {
  const fetcher = useCallback(async () => {
    const [t, stock, stores, projects, receivers] = await Promise.all([inventoryApi.transfer(id), inventoryApi.stock({ kind: 'warehouse' }), inventoryApi.warehouses(), projectApi.list().catch(() => []), inventoryApi.receivers(id).catch(() => [])]);
    const to = t.to.kind === 'site' ? projects.find((p) => p.id === t.to.id)?.name : stores.find((w) => w.id === t.to.id)?.label;
    return { t, stock, to: to ?? 'Project', receivers };
  }, [id]);
  const { data, error, reload } = useData(fetcher);
  const [send, setSend] = useState<Record<string, string>>({});
  const [vehicle, setVehicle] = useState('');
  const [receiver, setReceiver] = useState('');
  const { busy, problem, run, setProblem } = useAction(onBack);
  const nav = useEnterNav();
  if (!data) return <ActionPage title="Send Material" help={HELP} onBack={onBack} testID="store-screen" actions={[]}>{error ? <ErrorState message={error} onRetry={reload} /> : <ActivityIndicator />}</ActionPage>;

  const { t, to } = data;
  const open = t.status === 'approved';
  const now = (l: TransferLine) => send[l.id] ?? String(l.qty);
  const inStore = (l: TransferLine) => data.stock.find((r) => r.materialId === l.materialId && r.location.id === t.fromWarehouseId)?.onHand ?? 0;
  const go = () => {
    const lines = t.lines.map((l) => ({ lineId: l.id, qty: parseNumber(now(l)) ?? -1 }));
    const wrong = t.lines.find((l, n) => lines[n].qty < 0 || lines[n].qty > l.qty);
    if (wrong) return setProblem(`${wrong.name}: write a quantity up to ${formatNumber(wrong.qty)} ${wrong.unit}`);
    return run('send', () => inventoryApi.dispatch(t.id, { vehicleNo: vehicle.trim() || undefined, receiverId: receiver || undefined, lines }));
  };
  const print = () => { printGrid({ title: `Challan ${t.number}, Main Store to ${to}`, head: ['Item', 'Unit', 'Quantity'], rows: t.lines.map((l) => [l.name, l.unit, open ? now(l) : l.qtyDispatched]) }); };
  const columns: Column<TransferLine>[] = [
    { key: 'item', label: 'Item', width: 300, render: (l) => l.name },
    { key: 'asked', label: 'Asked', width: 110, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
    { key: 'in', label: 'In Store', width: 110, align: 'right', render: (l) => `${formatNumber(inStore(l))} ${l.unit}` },
    { key: 'send', label: 'Send Now', width: 110, align: 'right', render: (l) => (open ? box(l) : formatNumber(l.qtyDispatched)) },
  ];
  const box = (l: TransferLine) => <QtyBox {...nav.cell(t.lines.indexOf(l), 0)} label={`Send now, ${l.name}`} value={now(l)} onChangeText={(v) => setSend((x) => ({ ...x, [l.id]: v }))} bad={(parseNumber(now(l)) ?? -1) < l.qty} testID={`send-qty-${l.name}`} />;

  return (
    <ActionPage title={`Send To ${to}`} help={HELP} onBack={onBack} testID="store-screen" actions={[
      { title: 'Print Challan', onPress: print, testID: 'send-print' },
      ...(open ? [{ title: 'Send', primary: true, onPress: () => void go(), loading: busy === 'send', testID: 'send-save' }] : []),
    ]}>
      {problem ? <ErrorBanner message={problem} testID="send-problem" /> : null}
      <Split
        main={<DataTable columns={columns} rows={t.lines} keyOf={(l) => l.id} testID="send-lines" phoneRow={(l) => ({ title: l.name, sub: `${formatNumber(l.qty)} ${l.unit} asked, ${formatNumber(inStore(l))} in store`, right: open ? box(l) : formatNumber(l.qtyDispatched) })} />}
        side={(
          <Panel title={`Challan ${t.challanNo || t.number}`}>
            <Steps items={[
              { state: 'done', label: 'Asked', sub: t.reason, right: formatDate(t.createdAt) },
              { state: open ? 'now' : 'done', label: 'Main Store Sends', right: open ? 'Now' : formatDate(t.dispatchedAt) },
              { state: open ? 'later' : t.status === 'dispatched' ? 'now' : 'done', label: 'On The Way' },
              { state: ['received', 'closed'].includes(t.status) ? 'done' : 'later', label: 'At Site', sub: data.receivers.find((r) => r.id === (receiver || t.receiverId))?.name },
            ]} />
            {open ? <TextField label="Vehicle Number" value={vehicle} onChangeText={setVehicle} placeholder="Optional" autoCapitalize="characters" testID="send-vehicle" /> : null}
            {open && data.receivers.length ? <SelectField label="Who Receives At Site" value={receiver} onChange={setReceiver} placeholder="Anyone at the site" options={[{ value: '', label: 'Anyone at the site' }, ...data.receivers.map((r) => ({ value: r.id, label: r.name, hint: r.siteEngineer ? 'Site engineer' : undefined }))]} testID="send-receiver" /> : null}
          </Panel>
        )}
      />
    </ActionPage>
  );
}
