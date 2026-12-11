import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatMoney, formatMoneyOpt, formatNumber } from '../../../shared/format';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../api/inventoryApi';
import type { StockRow } from '../types';
import { s, useData } from '../ui';
import { Button } from '../../../shared/ui/Button';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { DamagedStockActions } from './DamagedStockActions';
import { ReceiptSettings } from './ReceiptSettings';
import { StockLevelForm } from './StockLevelForm';

export type StoreKind = 'site' | 'warehouse';
const n = (v?: number) => formatNumber(v ?? 0);
const keyOf = (r: StockRow) => `${r.materialId}-${r.location.kind}-${r.location.id}-${r.location.siteId ?? ''}`;
const last = (r: StockRow) => (r.lastMovementAt ? formatDate(r.lastMovementAt) : '—');
const MAIN_VIEWS = [{ value: '', label: 'All stock' }, { value: 'low', label: 'Low stock' }, { value: 'transit', label: 'In transit' }];

// Stock of the project stores (per project and site) or of the main stores (Bhiwandi, Thane, ...), one row per
// material and location. Quantities come from the stock ledger; received / issued / returned are ledger totals.
export function StockTab({ kind }: { kind: StoreKind }) {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { user } = useAuth();
  const storeStaff = can(user, PERMS.STORE_MANAGE) || can(user, PERMS.SETTINGS_MANAGE);
  const [view, setView] = useState('');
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

  const places = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of data?.rows ?? []) if (!m.has(r.location.id)) m.set(r.location.id, kind === 'site' ? r.location.name.split(' - ')[0] : r.location.name);
    return [...m].map(([value, label]) => ({ value, label }));
  }, [data, kind]);
  const sites = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of data?.rows ?? []) if (r.location.id === place && r.location.siteId) m.set(r.location.siteId, r.location.name.split(' - ').slice(1).join(' - ') || 'Site');
    return [...m].map(([value, label]) => ({ value, label }));
  }, [data, place]);
  const rows = (data?.rows ?? []).filter((r) => (!place || r.location.id === place) && (!site || r.location.siteId === site));

  const actions = (r: StockRow) => {
    const key = keyOf(r);
    return (
      <View style={s.row}>
        <Button title="History" variant="ghost" onPress={() => navigation.navigate('MaterialHistory', { id: r.materialId })} testID={`history-${r.code}-${r.location.kind}`} />
        {storeStaff && r.location.kind === 'warehouse' ? <Button title="Damaged" variant="ghost" onPress={() => setActing(acting === key ? '' : key)} testID={`damaged-open-${r.code}`} /> : null}
        {(storeStaff || (r.location.kind === 'site' && can(user, PERMS.PROJECT_MANAGE))) && ['warehouse', 'site'].includes(r.location.kind) ? (
          <Button title={`Minimum${r.minStock ? ` ${formatNumber(r.minStock)}` : ''}`} variant="ghost" onPress={() => setActing(acting === `min-${key}` ? '' : `min-${key}`)} testID={`level-open-${r.code}`} />
        ) : null}
      </View>
    );
  };
  const material: Column<StockRow>[] = [
    { key: 'name', label: 'Material', width: 200, render: (r) => r.name, sort: (r) => r.name, search: (r) => r.name },
    { key: 'code', label: 'Code', width: 110, render: (r) => r.code, sort: (r) => r.code, search: (r) => r.code },
    { key: 'unit', label: 'Unit', width: 70, render: (r) => r.unit },
  ];
  const flag: Column<StockRow> = { key: 'low', label: 'Alert', width: 170, csv: (r) => (r.low ? `Below minimum ${r.minStock}` : ''), render: (r) => (r.low ? <StatusChip label={`Below minimum ${formatNumber(r.minStock)}${r.reorderQty ? ` · reorder ${formatNumber(r.reorderQty)}` : ''}`} tone="danger" /> : '') };
  const value: Column<StockRow> = { key: 'value', label: 'Value', width: 120, align: 'right', render: (r) => formatMoneyOpt(r.value), sort: (r) => r.value, total: (rs) => (rs.some((r) => r.value === undefined) ? '' : formatMoney(rs.reduce((a, r) => a + (r.value ?? 0), 0))) };
  const act: Column<StockRow> = { key: 'actions', label: 'Actions', width: 260, noExport: true, render: actions };
  const cols: Column<StockRow>[] = kind === 'site'
    ? [
      { key: 'location', label: 'Project / site', width: 200, render: (r) => r.location.name, sort: (r) => r.location.name, search: (r) => r.location.name },
      ...material,
      { key: 'received', label: 'Received', width: 90, align: 'right', render: (r) => n(r.received), sort: (r) => r.received },
      { key: 'issued', label: 'Issued', width: 80, align: 'right', render: (r) => n(r.issued), sort: (r) => r.issued },
      { key: 'consumed', label: 'Consumed', width: 90, align: 'right', render: (r) => n(r.consumed), sort: (r) => r.consumed },
      { key: 'returned', label: 'Returned', width: 90, align: 'right', render: (r) => n(r.returned), sort: (r) => r.returned },
      { key: 'onHand', label: 'Available', width: 90, align: 'right', render: (r) => n(r.onHand), sort: (r) => r.onHand },
      value, { key: 'last', label: 'Last movement', width: 110, render: last, sort: (r) => r.lastMovementAt }, flag, act,
    ]
    : [
      { key: 'location', label: 'Main store', width: 170, render: (r) => r.location.name, sort: (r) => r.location.name, search: (r) => r.location.name },
      ...material,
      { key: 'available', label: 'Available', width: 90, align: 'right', render: (r) => n(r.available), sort: (r) => r.available },
      { key: 'reserved', label: 'Reserved', width: 90, align: 'right', render: (r) => n(r.reserved), sort: (r) => r.reserved },
      { key: 'onHand', label: 'On hand', width: 90, align: 'right', render: (r) => n(r.onHand), sort: (r) => r.onHand },
      { key: 'received', label: 'Received', width: 90, align: 'right', render: (r) => n(r.received), sort: (r) => r.received },
      { key: 'issued', label: 'Dispatched', width: 95, align: 'right', render: (r) => n(r.issued), sort: (r) => r.issued },
      { key: 'returned', label: 'Returned', width: 90, align: 'right', render: (r) => n(r.returned), sort: (r) => r.returned },
      { key: 'damaged', label: 'Damaged', width: 85, align: 'right', render: (r) => n(r.damaged), sort: (r) => r.damaged },
      value, { key: 'last', label: 'Last movement', width: 110, render: last, sort: (r) => r.lastMovementAt },
      { key: 'manager', label: 'Stock manager', width: 150, render: (r) => data?.managers.get(r.location.id) || '—' }, flag, act,
    ];
  const open = rows.find((r) => acting === keyOf(r) || acting === `min-${keyOf(r)}`);
  const label = kind === 'site' ? 'Project store' : 'Main store';

  return (
    <View style={s.list} testID="stock-tab">
      {kind === 'warehouse' ? <ChoiceChips label="Show" options={MAIN_VIEWS} value={view} onChange={(v) => { setView(v); setPlace(''); }} testID="stock-view" /> : null}
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {kind === 'warehouse' && can(user, PERMS.SETTINGS_MANAGE) ? <ReceiptSettings /> : null}
      {data ? (
        <>
          {places.length > 1 || place ? (
            <ChoiceChips label={kind === 'site' ? 'Project' : 'Store'} value={place} onChange={(v) => { setPlace(v); setSite(''); }} options={[{ value: '', label: kind === 'site' ? 'All projects' : 'All stores' }, ...places]} testID="stock-store" />
          ) : null}
          {kind === 'site' && sites.length > 1 ? <ChoiceChips label="Site" value={site} onChange={setSite} options={[{ value: '', label: 'All sites' }, ...sites]} testID="stock-site" /> : null}
          <View style={s.row}>
            <Text style={s.title} testID="stock-total">{rows.some((r) => r.value === undefined) ? '' : `${label} value ${formatMoney(rows.reduce((a, r) => a + (r.value ?? 0), 0))} · `}Company stock value {formatMoney(data.val.total)}</Text>
            {data.rec ? <StatusChip label={data.rec.ok ? 'Ledger reconciled' : `${data.rec.mismatches.length} ledger mismatch(es)`} tone={data.rec.ok ? 'success' : 'danger'} /> : null}
          </View>
          <DataTable
            testID={kind === 'site' ? 'project-stock' : 'main-stock'}
            columns={cols}
            rows={rows}
            keyOf={keyOf}
            serial
            search={q}
            empty="Nothing in stock here."
            exportName={`${label} stock`}
            toolbar={<TextField label="Search material, code, location" value={q} onChangeText={setQ} testID="stock-search" />}
            rowTestID={(r) => `stock-${r.code}-${r.location.kind}${r.location.siteId ? `-${r.location.siteId}` : ''}`}
          />
          {open && acting === keyOf(open) ? <DamagedStockActions row={open} onDone={reload} /> : null}
          {open && acting === `min-${keyOf(open)}` ? <StockLevelForm row={open} onDone={() => { setActing(''); void reload(); }} /> : null}
        </>
      ) : null}
    </View>
  );
}
