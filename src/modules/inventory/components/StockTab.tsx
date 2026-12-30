import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatMoney, formatMoneyOpt, formatNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Bar, FormGrid, Lines, Panel, SearchBox, Tabs, Two } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { SelectField } from '../../../shared/ui/SelectField';
import { inventoryApi } from '../api/inventoryApi';
import type { StockRow } from '../types';
import { noCode } from '../blocks';
import { s, useData, type RowPage } from '../ui';
import { Button } from '../../../shared/ui/Button';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { DamagedStockActions } from './DamagedStockActions';
import { StockLevelForm } from './StockLevelForm';

type StoreKind = 'site' | 'warehouse';
const KINDS = [{ value: 'warehouse', label: 'Main Store' }, { value: 'site', label: 'Project Stores' }];
const n = (v?: number) => formatNumber(v ?? 0);
const keyOf = (r: StockRow) => `${r.materialId}-${r.location.kind}-${r.location.id}-${r.location.siteId ?? ''}`;
const MAIN_VIEWS = [{ value: '', label: 'All Stock' }, { value: 'low', label: 'Low Stock' }, { value: 'transit', label: 'On The Way' }];

// Stock of the project stores (per project and site) or of the main stores (Bhiwandi, Thane, ...), one row per
// material and location. Quantities come from the stock ledger; received / issued / returned are ledger totals.
// A row opens its own page (`row.open`), with the same store and view it was found in.
export function StockTab({ row }: { row: RowPage }) {
  const open = row.open;
  const [kind, setKind] = useState<StoreKind>(open.includes('-site-') ? 'site' : 'warehouse');
  return <>{open ? null : <Tabs label="Which store" options={KINDS} value={kind} onChange={(v) => setKind(v as StoreKind)} testID="store-kind" />}<StockTable key={kind} kind={kind} row={row} /></>;
}

function StockTable({ kind, row }: { row: RowPage; kind: StoreKind }) {
  const openKey = row.open;
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { user } = useAuth();
  const storeStaff = can(user, PERMS.STORE_MANAGE) || can(user, PERMS.SETTINGS_MANAGE);
  const [view, setView] = useState(openKey.includes('-transit-') ? 'transit' : '');
  const [place, setPlace] = useState('');
  const [site, setSite] = useState('');
  const [q, setQ] = useState('');
  const [acting, setActing] = useState('');
  const fetcher = useCallback(async () => {
    const query = kind === 'site' ? { kind: 'site' } : view === 'transit' ? { kind: 'transit' } : view === 'low' ? { low: 'true' } : { kind: 'warehouse' };
    const [rows, val, rec, stores] = await Promise.all([inventoryApi.stock(query), inventoryApi.valuation(), inventoryApi.reconciliation().catch(() => null), kind === 'warehouse' ? inventoryApi.warehouses().catch(() => []) : Promise.resolve([])]);
    const managers = new Map(stores.map((w) => [w.id, (w.managers ?? []).map((m) => m.name).join(', ')]));
    return { rows: view === 'low' ? rows.filter((r) => r.location.kind === kind) : rows, val, rec, managers };
  }, [kind, view]);
  const { data, error, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload])); // a change made on a row's page shows on the way back

  const places = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of data?.rows ?? []) if (!m.has(r.location.id)) m.set(r.location.id, kind === 'site' ? noCode(r.location.name.split(' - ')[0]) : r.location.name);
    return [...m].map(([value, label]) => ({ value, label }));
  }, [data, kind]);
  const sites = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of data?.rows ?? []) if (r.location.id === place && r.location.siteId) m.set(r.location.siteId, r.location.name.split(' - ').slice(1).join(' - ') || 'Site');
    return [...m].map(([value, label]) => ({ value, label }));
  }, [data, place]);
  const rows = (data?.rows ?? []).filter((r) => (!place || r.location.id === place) && (!site || r.location.siteId === site));

  const flag = (r: StockRow) => (r.low ? <StatusChip label={`Below ${formatNumber(r.minStock)}${r.reorderQty ? `, Buy ${formatNumber(r.reorderQty)}` : ''}`} tone="danger" /> : null);
  const cols: Column<StockRow>[] = [
    { key: 'name', label: 'Material', width: 220, render: (r) => <Two title={r.name} sub={`${r.code}, ${r.unit}`} />, csv: (r) => `${r.name}, ${r.code}, ${r.unit}`, sort: (r) => r.name, search: (r) => `${r.name} ${r.code}` },
    { key: 'location', label: kind === 'site' ? 'Project' : 'Main Store', width: 170, render: (r) => noCode(r.location.name), sort: (r) => r.location.name, search: (r) => r.location.name },
    ...(kind === 'site' ? [
      { key: 'received', label: 'Came', width: 80, align: 'right' as const, render: (r: StockRow) => n(r.received), sort: (r: StockRow) => r.received },
      { key: 'consumed', label: 'Used', width: 80, align: 'right' as const, render: (r: StockRow) => n((r.consumed ?? 0) + (r.issued ?? 0)), sort: (r: StockRow) => (r.consumed ?? 0) + (r.issued ?? 0) },
    ] : [
      { key: 'available', label: 'Free', width: 80, align: 'right' as const, render: (r: StockRow) => n(r.available), sort: (r: StockRow) => r.available },
      { key: 'reserved', label: 'Kept', width: 80, align: 'right' as const, render: (r: StockRow) => n(r.reserved), sort: (r: StockRow) => r.reserved },
    ]),
    { key: 'onHand', label: 'In Store', width: 90, align: 'right', render: (r) => n(r.onHand), sort: (r) => r.onHand },
    { key: 'value', label: 'Value', width: 120, align: 'right', render: (r) => formatMoneyOpt(r.value), sort: (r) => r.value, total: (rs) => (rs.some((r) => r.value === undefined) ? '' : formatMoney(rs.reduce((a, r) => a + (r.value ?? 0), 0))) },
    { key: 'low', label: 'Status', width: 150, csv: (r) => (r.low ? `Below ${r.minStock}` : ''), render: flag },
  ];
  const label = kind === 'site' ? 'Project stores' : 'Main store';
  const open = rows.find((r) => keyOf(r) === openKey);
  const mayMark = storeStaff && open?.location.kind === 'warehouse';
  const mayLevel = open && ['warehouse', 'site'].includes(open.location.kind) && (storeStaff || (open.location.kind === 'site' && can(user, PERMS.PROJECT_MANAGE)));
  const manager = open ? data?.managers.get(open.location.id) : '';
  const side = open ? (
    <>
      <Panel title={open.name} testID="stock-detail">
        {flag(open)}
        <Lines items={[
          { label: 'Came in', value: n(open.received) },
          { label: open.location.kind === 'site' ? 'Given out' : 'Sent out', value: n(open.issued) },
          ...(open.location.kind === 'site' ? [{ label: 'Fixed at site', value: n(open.consumed) }] : []),
          { label: 'Returned', value: n(open.returned) },
          ...(open.damaged ? [{ label: 'Broken', value: n(open.damaged), bad: true }] : []),
          { label: 'Last movement', value: open.lastMovementAt ? formatDate(open.lastMovementAt) : 'None' },
          ...(manager ? [{ label: 'Looked after by', value: manager }] : []),
        ]} />
        <Button title="Product History" variant="outline" onPress={() => navigation.navigate('MaterialHistory', { id: open.materialId })} testID={`history-${open.code}-${open.location.kind}`} />
        {mayMark ? <Button title="Broken Material" variant="outline" onPress={() => setActing(acting === 'broken' ? '' : 'broken')} testID={`damaged-open-${open.code}`} /> : null}
        {mayLevel ? <Button title={open.minStock ? `Keep At Least ${formatNumber(open.minStock)}` : 'Keep At Least'} variant="outline" onPress={() => setActing(acting === 'level' ? '' : 'level')} testID={`level-open-${open.code}`} /> : null}
      </Panel>
      {acting === 'broken' && mayMark ? <DamagedStockActions key={openKey} row={open} onDone={reload} /> : null}
      {acting === 'level' && mayLevel ? <StockLevelForm key={openKey} row={open} onDone={() => { setActing(''); void reload(); }} /> : null}
    </>
  ) : null;

  if (side) return <View style={s.list} testID="stock-tab">{side}</View>;
  return (
    <View style={s.list} testID="stock-tab">
      <Bar>
        {kind === 'warehouse' ? <Tabs label="Show" options={MAIN_VIEWS} value={view} onChange={(v) => { setView(v); setPlace(''); }} testID="stock-view" /> : null}
        {(data?.rows.length ?? 0) > 8 || q ? <SearchBox label="Find A Material" value={q} onChange={setQ} testID="stock-search" /> : null}
      </Bar>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {data ? (
        <>
          {places.length > 1 || place ? (
            <FormGrid>
              <SelectField label={kind === 'site' ? 'Project' : 'Main Store'} value={place} onChange={(v) => { setPlace(v); setSite(''); }} options={[{ value: '', label: kind === 'site' ? 'All Projects' : 'All Main Stores' }, ...places]} testID="stock-store" />
              {kind === 'site' && sites.length > 1 ? <SelectField label="Site" value={site} onChange={setSite} options={[{ value: '', label: 'All Sites' }, ...sites]} testID="stock-site" /> : null}
            </FormGrid>
          ) : null}
          <DataTable testID={kind === 'site' ? 'project-stock' : 'main-stock'} columns={cols} rows={rows} keyOf={keyOf} search={q} empty="Nothing in stock here." exportName={`${label} stock`} onRowPress={(r) => { setActing(''); row.show(keyOf(r)); }} rowTestID={(r) => `stock-${r.code}-${r.location.kind}${r.location.siteId ? `-${r.location.siteId}` : ''}`} />
          <View style={s.row}>
            <Text style={s.muted} testID="stock-total">All material of the company is worth {formatMoney(data.val.total)}</Text>
            {data.rec && !data.rec.ok ? <StatusChip label={data.rec.mismatches.length === 1 ? '1 Number Does Not Match' : `${data.rec.mismatches.length} Numbers Do Not Match`} tone="danger" /> : null}
          </View>
        </>
      ) : null}
    </View>
  );
}
