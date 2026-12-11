import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { formatDate, formatMoneyOpt, formatNumber } from '../../../shared/format';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { inventoryApi } from '../api/inventoryApi';
import type { AgeingRow, LedgerRow } from '../types';
import { s, useData } from '../ui';

const DIRECTION = [{ value: '', label: 'In and out' }, { value: 'in', label: 'Inward' }, { value: 'out', label: 'Outward' }];
const label = (t: string) => t.replace(/_/g, ' ');
const LEDGER: Column<LedgerRow>[] = [
  { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.date) },
  { key: 'txn', label: 'Txn no.', width: 120, render: (r) => r.txnNo },
  { key: 'type', label: 'Transaction', width: 130, render: (r) => label(r.type) },
  { key: 'material', label: 'Material', width: 220, render: (r) => r.material ?? '—' },
  { key: 'where', label: 'Location', width: 160, render: (r) => r.location.name },
  { key: 'in', label: 'In', width: 90, align: 'right', render: (r) => (r.qty > 0 ? `${formatNumber(r.qty)} ${r.unit}` : '') },
  { key: 'out', label: 'Out', width: 90, align: 'right', render: (r) => (r.qty < 0 ? `${formatNumber(-r.qty)} ${r.unit}` : '') },
  { key: 'rate', label: 'Rate', width: 100, align: 'right', render: (r) => formatMoneyOpt(r.rate) },
  { key: 'value', label: 'Value', width: 110, align: 'right', render: (r) => formatMoneyOpt(r.value), total: (rows) => (rows.every((r) => typeof r.value === 'number') ? formatMoneyOpt(rows.reduce((a, r) => a + (r.value ?? 0), 0)) : '—') },
  { key: 'ref', label: 'Reference', width: 160, render: (r) => [r.refNo, r.note].filter(Boolean).join(' · ') },
];
const AGEING: Column<AgeingRow>[] = [
  { key: 'material', label: 'Material', width: 240, render: (r) => r.material ?? '—' },
  { key: 'qty', label: 'On hand', width: 100, align: 'right', render: (r) => `${formatNumber(r.qty)} ${r.unit ?? ''}` },
  { key: 'a', label: '0-30 days', width: 100, align: 'right', render: (r) => formatNumber(r.d0_30) },
  { key: 'b', label: '31-90 days', width: 100, align: 'right', render: (r) => formatNumber(r.d31_90) },
  { key: 'c', label: '91-180 days', width: 100, align: 'right', render: (r) => formatNumber(r.d91_180) },
  { key: 'd', label: 'Over 180 days', width: 110, align: 'right', render: (r) => formatNumber(r.d180plus) },
];

// P2: every stock movement of one store (or all), newest first, and how long the stock on its shelves has been there.
export function LedgerTab() {
  const [store, setStore] = useState('');
  const [direction, setDirection] = useState('');
  const stores = useData(useCallback(() => inventoryApi.warehouses(true), []));
  const fetcher = useCallback(async () => {
    const q = store ? { kind: 'warehouse', locationId: store } : {};
    const [rows, ageing] = await Promise.all([inventoryApi.movements({ ...q, direction: direction || undefined }), inventoryApi.ageing(store || undefined)]);
    return { rows, ageing };
  }, [store, direction]);
  const { data, error, reload } = useData(fetcher);
  return (
    <View style={s.list} testID="ledger-tab">
      <ChoiceChips label="Store" options={[{ value: '', label: 'All locations' }, ...(stores.data ?? []).map((w) => ({ value: w.id, label: w.name }))]} value={store} onChange={setStore} testID="ledger-store" />
      <ChoiceChips label="Direction" options={DIRECTION} value={direction} onChange={setDirection} testID="ledger-direction" />
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {data ? (
        <>
          <Text style={s.title} testID="ledger-count">Movements ({data.rows.length})</Text>
          <DataTable exportName="Stock ledger" columns={LEDGER} rows={data.rows} keyOf={(r) => r.id} testID="ledger" empty="No stock movements here yet." />
          <Text style={s.title}>Stock ageing{store ? '' : ' (all stores)'}</Text>
          <DataTable exportName="Stock ageing" columns={AGEING} rows={data.ageing} keyOf={(r) => `${r.materialId}-${r.warehouseId}`} testID="ageing" empty="Nothing on the shelves." />
        </>
      ) : null}
    </View>
  );
}
