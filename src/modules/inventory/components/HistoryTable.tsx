import { useState } from 'react';
import { Text } from 'react-native';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { FormGrid, List, Panel, QuickLinks, Row, Tabs, Two, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { b, noCode, plain } from '../blocks';
import type { MaterialHistory } from '../types';

type Entry = MaterialHistory['ledger'][number];
export type Move = Entry & { place: string; why: string; left: number | null };

const WHY: Record<string, string> = {
  lot: 'Received after order', local_purchase: 'Bought at a shop', delivery_challan: 'Received on a challan', material_return: 'Returned by the project store', transfer: 'Sent to the project store',
  issue: 'Given out', usage: 'Fixed at site', physical_count: 'Stock count', adjustment: 'Number corrected', stock_damage: 'Broken',
};

// Each movement with the place on the other side of it, and what was left in the main store after it.
export function moves(ledger: Entry[]): Move[] {
  const names = new Map(ledger.filter((e) => e.location.kind === 'site').map((e) => [e.location.id, noCode(e.location.name)]));
  let left = ledger.filter((e) => e.location.kind === 'warehouse').reduce((n, e) => n + e.qty, 0);
  return ledger.map((e) => {
    const main = e.location.kind === 'warehouse';
    const other = main ? ledger.find((x) => x.refId === e.refId && x.refId && x.location.kind === 'site') : undefined;
    const place = main ? (other && noCode(other.location.name)) || (e.projectId && names.get(e.projectId)) || e.location.name : noCode(e.location.name);
    const row = { ...e, place, why: [WHY[e.refType] ?? plain(e.type), e.note].filter(Boolean).join(', '), left: main ? left : null };
    if (main) left -= e.qty;
    return row;
  });
}

// The dated movements of one product: in, out, and what was left. "Find" opens the filters.
export function HistoryTable({ rows, unit, name }: { rows: Move[]; unit: string; name: string }) {
  const table = useWide(700);
  const main = rows.filter((r) => r.location.kind === 'warehouse');
  const [view, setView] = useState(main.length || !rows.length ? 'main' : 'all');
  const [finding, setFinding] = useState(false);
  const [type, setType] = useState('');
  const [where, setWhere] = useState('');
  const [q, setQ] = useState('');
  const from = view === 'main' ? main : rows;
  const needle = q.trim().toLowerCase();
  const shown = from.filter((r) => (!type || r.type === type) && (!where || r.location.name === where) && (!needle || `${r.txnNo} ${r.refNo} ${r.note}`.toLowerCase().includes(needle)));
  const pick = (values: string[]) => [{ value: '', label: 'All' }, ...[...new Set(values)].map((v) => ({ value: v, label: plain(noCode(v)) }))];
  const qty = (n: number) => `${formatNumber(n)} ${unit}`;
  const columns: Column<Move>[] = [
    { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.date), sort: (r) => r.date },
    { key: 'where', label: 'Where From Or To', width: 200, render: (r) => <Two title={r.place} sub={r.why} />, csv: (r) => `${r.place}, ${r.why}` },
    { key: 'challan', label: 'Challan', width: 90, render: (r) => r.refNo || '-' },
    { key: 'in', label: 'In', width: 75, align: 'right', render: (r) => (r.qty > 0 ? qty(r.qty) : '-') },
    { key: 'out', label: 'Out', width: 75, align: 'right', render: (r) => (r.qty < 0 ? qty(-r.qty) : '-') },
    view === 'main' ? { key: 'left', label: 'Left', width: 75, align: 'right', render: (r) => qty(r.left ?? 0), textStyle: () => ({ fontWeight: '600' }) }
      : { key: 'value', label: 'Value', width: 95, align: 'right', render: (r) => (typeof r.value === 'number' ? formatMoney(r.value) : '-') },
  ];
  const group = (title: string, list: Move[]) => (list.length ? <List title={title} items={list.map((r) => ({ key: r.id, title: r.place, sub: [formatDate(r.date), r.refNo || r.why].join(', '), right: <Text style={b.bold}>{r.qty > 0 ? '+' : ''}{qty(r.qty)}</Text>, testID: `mh-entry-${r.id}` }))} /> : null);
  const isBack = (r: Move) => r.refType === 'material_return';
  const isBought = (r: Move) => ['lot', 'local_purchase', 'delivery_challan'].includes(r.refType);

  return (
    <>
      {table || view === 'all' ? (
        <DataTable testID="mh-table" columns={columns} rows={shown} keyOf={(r) => r.id} rowTestID={(r) => `mh-entry-${r.id}`} exportName={name} empty="No movement yet."
          phoneRow={(r) => ({ title: r.place, sub: `${formatDate(r.date)}, ${r.why}`, right: `${r.qty > 0 ? '+' : ''}${qty(r.qty)}` })} />
      ) : (
        <>
          {group('Came From Project Stores', shown.filter((r) => isBack(r) && r.qty > 0))}
          {group('Bought', shown.filter((r) => isBought(r) && r.qty > 0))}
          {group('Went To Project Stores', shown.filter((r) => r.refType === 'transfer'))}
          {group('Counted Or Corrected', shown.filter((r) => !(isBack(r) && r.qty > 0) && !(isBought(r) && r.qty > 0) && r.refType !== 'transfer'))}
        </>
      )}
      <Row>
        <Tabs label="Which place" options={[{ value: 'main', label: 'Main Store' }, { value: 'all', label: 'All Places' }]} value={view} onChange={(v) => { setView(v); setWhere(''); }} testID="mh-view" />
        <QuickLinks items={[{ label: finding ? 'Hide Search' : 'Find A Movement', onPress: () => setFinding(!finding), testID: 'mh-find' }]} label="Find" />
      </Row>
      {finding ? (
        <Panel testID="mh-finder">
          <FormGrid columns={3}>
            <SelectField label="Movement" options={pick(from.map((r) => r.type))} value={type} onChange={setType} testID="mh-ledger-type" />
            <SelectField label="Place" options={pick(from.map((r) => r.location.name))} value={where} onChange={setWhere} testID="mh-ledger-where" />
            <TextField label="Number" value={q} onChangeText={setQ} placeholder="Order, lot or challan" testID="mh-ledger-search" />
          </FormGrid>
          <Text style={b.small} testID="mh-ledger">{shown.length} of {from.length} movements</Text>
        </Panel>
      ) : null}
    </>
  );
}
