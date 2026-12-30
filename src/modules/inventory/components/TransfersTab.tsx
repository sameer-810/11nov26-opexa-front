import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useMorePages } from '../../../shared/api/pages';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { FormGrid, SearchBox, Two } from '../../../shared/ui/page';
import { OlderRows } from '../../../shared/ui/OlderRows';
import { SelectField } from '../../../shared/ui/SelectField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { projectApi } from '../../project/api/projectApi';
import { inventoryApi } from '../api/inventoryApi';
import type { Transfer } from '../types';
import { HandoverActions } from './HandoverActions';
import { b, noCode } from '../blocks';
import { s, useAction, useData, type RowPage } from '../ui';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Skeleton } from '../../../shared/ui/Skeleton';

const STATUS: Record<string, string> = { pending_approval: 'Waiting For Approval', approved: 'To Send', dispatched: 'On The Way', partially_received: 'Partly Received', received: 'Received', discrepancy: 'Does Not Match', closed: 'Closed', cancelled: 'Cancelled', rejected: 'Rejected' };
const TONE: Record<string, 'success' | 'warning' | 'info' | 'neutral' | 'danger'> = { pending_approval: 'warning', approved: 'info', dispatched: 'info', partially_received: 'warning', received: 'success', discrepancy: 'danger', closed: 'neutral', cancelled: 'neutral', rejected: 'danger' };

// Store -> site and store -> store transfers: raise, dispatch with gate pass, receive (partly), close short.
export function TransfersTab({ row }: { row: RowPage }) {
  const [pages, more] = useMorePages();
  const fetcher = useCallback(async () => {
    const [transfers, warehouses, projects, stock] = await Promise.all([inventoryApi.transferPages(undefined, pages), inventoryApi.warehouses(), projectApi.list().catch(() => []), inventoryApi.stock({ kind: 'warehouse' })]);
    return { transfers, warehouses, projects, stock };
  }, [pages]);
  const { data, error, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  const { busy, problem, run } = useAction(() => void reload());
  const [creating, setCreating] = useState(false);
  const [from, setFrom] = useState('');
  const [toKind, setToKind] = useState<'site' | 'warehouse'>('site');
  const [toId, setToId] = useState('');
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [receiving, setReceiving] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [q, setQ] = useState('');
  // A row of an older page: read on until its transfer is here.
  const missing = Boolean(row.open && data && data.transfers.more && !data.transfers.items.some((t) => t.id === row.open));
  useEffect(() => { if (missing) more(); }, [missing, data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton />;
  const name = (t: Transfer) => (t.to.kind === 'warehouse' ? data.warehouses.find((w) => w.id === t.to.id)?.label : noCode(data.projects.find((p) => p.id === t.to.id)?.name)) || '';
  const available = data.stock.filter((r) => r.location.id === from && r.available > 0);
  const fromName = (t: Transfer) => data.warehouses.find((w) => w.id === t.fromWarehouseId)?.label ?? '';
  const sum = (t: Transfer, k: 'qtyDispatched' | 'qtyReceived' | 'inTransit') => t.lines.reduce((n, l) => n + (l[k] ?? 0), 0);
  const cols: Column<Transfer>[] = [
    { key: 'no', label: 'Transfer', width: 140, render: (t) => <Two title={t.number} sub={formatDate(t.createdAt)} />, csv: (t) => t.number, sort: (t) => t.createdAt, search: (t) => [t.number, t.gatePassNo, t.vehicleNo].join(' ') },
    { key: 'to', label: 'Sent To', width: 190, render: (t) => <Two title={name(t)} sub={`From ${fromName(t)}`} />, csv: (t) => `${name(t)}, from ${fromName(t)}`, sort: name, search: (t) => `${name(t)} ${fromName(t)}` },
    { key: 'lines', label: 'Material', width: 200, render: (t) => t.lines.map((l) => `${l.name}, ${formatNumber(l.qty)} ${l.unit}`).join('; '), search: (t) => t.lines.map((l) => l.name).join(' ') },
    { key: 'sent', label: 'Sent', width: 100, align: 'right', render: (t) => formatNumber(sum(t, 'qtyDispatched')), csv: (t) => sum(t, 'qtyDispatched'), sort: (t) => sum(t, 'qtyDispatched') },
    { key: 'rcv', label: 'Received', width: 100, align: 'right', render: (t) => formatNumber(sum(t, 'qtyReceived')), csv: (t) => sum(t, 'qtyReceived'), sort: (t) => sum(t, 'qtyReceived') },
    { key: 'transit', label: 'On The Way', width: 100, align: 'right', render: (t) => formatNumber(sum(t, 'inTransit')), csv: (t) => sum(t, 'inTransit'), sort: (t) => sum(t, 'inTransit') },
    { key: 'status', label: 'Status', width: 150, render: (t) => <StatusChip label={STATUS[t.status] ?? t.status} tone={TONE[t.status] ?? 'neutral'} />, csv: (t) => STATUS[t.status] ?? t.status, sort: (t) => t.status, search: (t) => STATUS[t.status] ?? t.status },
  ];
  const sel = data.transfers.items.find((t) => t.id === row.open);

  const create = () => run('create', async () => {
    const lines = available.map((r) => ({ materialId: r.materialId, qty: parseNumber(qtys[r.materialId] ?? '') ?? 0 })).filter((l) => l.qty > 0);
    if (!from || !toId || !lines.length) throw new Error('Choose from, to and at least one quantity');
    // Site transfers need the BOQ line; the store picks material lines and the server maps them to the project's BOQ.
    await inventoryApi.createTransfer({ fromWarehouseId: from, to: { kind: toKind, id: toId }, reason, lines });
    setCreating(false); setQtys({});
  });

  if (sel) {
    const t = sel;
    return (
      <View style={s.list} testID="transfers-tab">
        {problem ? <ErrorBanner message={problem} testID="transfer-problem" /> : null}
        <View key={t.id} style={s.card} testID="transfer-detail">
          <View style={s.row}><Text style={[s.title, s.cell]}>{t.number}</Text></View>
          <View style={s.row}><StatusChip label={STATUS[t.status] ?? t.status} tone={TONE[t.status] ?? 'neutral'} /><Text style={s.title}>From {fromName(t)} to {name(t)}</Text></View>
          <Text style={s.muted}>{[formatDate(t.createdAt), t.issueNo, t.gatePassNo && `gate pass ${t.gatePassNo}`, t.vehicleNo && `vehicle ${t.vehicleNo}`].filter(Boolean).join(', ')}</Text>
          {t.lines.map((l) => (
            <View key={l.id} style={s.row}>
              <Text style={[s.muted, s.cell]}>{l.name}: {formatNumber(l.qty)} {l.unit}, sent {formatNumber(l.qtyDispatched)}, received {formatNumber(l.qtyReceived)}{l.qtyShort ? `, short ${formatNumber(l.qtyShort)}` : ''}{l.inTransit ? `, on the way ${formatNumber(l.inTransit)}` : ''}</Text>
              {!t.receiverId && ['dispatched', 'partially_received'].includes(t.status) && l.inTransit > 0 ? <TextField label="Received Now" value={receiving[l.id] ?? ''} onChangeText={(v) => setReceiving((r) => ({ ...r, [l.id]: v }))} keyboardType="decimal-pad" testID={`tr-rcv-${t.number}-${l.name}`} /> : null}
            </View>
          ))}
          <View style={s.row}>
            {t.status === 'approved' ? <Button title="Send With Gate Pass" onPress={() => run(`d-${t.id}`, () => inventoryApi.dispatch(t.id))} loading={busy === `d-${t.id}`} testID={`tr-dispatch-${t.number}`} /> : null}
            {!t.receiverId && ['dispatched', 'partially_received'].includes(t.status) ? <Button title="Save What Came" onPress={() => run(`r-${t.id}`, () => inventoryApi.receive(t.id, t.lines.map((l) => ({ lineId: l.id, qty: parseNumber(receiving[l.id] ?? '') ?? 0 })).filter((x) => x.qty > 0)))} loading={busy === `r-${t.id}`} testID={`tr-receive-${t.number}`} /> : null}
            {['approved', 'pending_approval'].includes(t.status) || (!t.receiverId && ['dispatched', 'partially_received'].includes(t.status)) ? <Button title={t.status === 'approved' || t.status === 'pending_approval' ? 'Cancel' : 'Close As Short'} variant="ghost" onPress={() => run(`c-${t.id}`, () => inventoryApi.closeTransfer(t.id, 'Closed from the store screen'))} /> : null}
          </View>
          <HandoverActions t={t} onDone={() => void reload()} />
        </View>
      </View>
    );
  }
  return (
    <View style={s.list} testID="transfers-tab">
      {problem ? <ErrorBanner message={problem} testID="transfer-problem" /> : null}
      {creating ? (
        <View style={s.form}>
          <Text style={s.title}>New Transfer</Text>
          <FormGrid>
          <SelectField label="From" options={data.warehouses.filter((w) => w.isActive).map((w) => ({ value: w.id, label: w.label }))} value={from} onChange={setFrom} testID="tr-from" />
          <ChoiceChips label="To" options={[{ value: 'site', label: 'Project Store' }, { value: 'warehouse', label: 'Another Main Store' }]} value={toKind} onChange={(v) => { setToKind(v as 'site' | 'warehouse'); setToId(''); }} />
          <SelectField label={toKind === 'site' ? 'Project' : 'Main Store'} options={toKind === 'site' ? data.projects.map((p) => ({ value: p.id, label: noCode(p.name) })) : data.warehouses.filter((w) => w.isActive && w.id !== from).map((w) => ({ value: w.id, label: w.label }))} value={toId} onChange={setToId} testID="tr-to" />
          <TextField label="Note (If Any)" value={reason} onChangeText={setReason} />
          </FormGrid>
          {available.map((r) => (
            <View key={r.materialId} style={s.row}>
              <Text style={[s.title, s.cell]}>{r.name}, {formatNumber(r.available)} {r.unit} free</Text>
              <TextField label="Send" value={qtys[r.materialId] ?? ''} onChangeText={(v) => setQtys((q) => ({ ...q, [r.materialId]: v }))} keyboardType="decimal-pad" testID={`tr-qty-${r.code}`} />
            </View>
          ))}
          {from && !available.length ? <Text style={s.muted}>Nothing is free in this store.</Text> : null}
          <View style={s.row}><Button title="Save Transfer" onPress={create} loading={busy === 'create'} testID="tr-create" /><Button title="Cancel" variant="ghost" onPress={() => setCreating(false)} /></View>
        </View>
      ) : <Button title="New Transfer" icon="plus" onPress={() => setCreating(true)} testID="tr-new" style={b.self} />}
      <DataTable
        columns={cols}
        rows={data.transfers.items}
        keyOf={(t) => t.id}
        testID="transfers"
        rowTestID={(t) => `transfer-${t.number}`}
        onRowPress={(t) => row.show(t.id)}
        search={q}
        toolbar={data.transfers.items.length > 8 ? <SearchBox label="Find A Transfer" value={q} onChange={setQ} placeholder="Transfer, store or material" testID="transfers-search" /> : undefined}
        exportName="Store transfers"
        empty="No transfers yet."
      />
      <OlderRows of={data.transfers} pages={pages} onMore={more} testID="transfers-older" />
    </View>
  );
}
