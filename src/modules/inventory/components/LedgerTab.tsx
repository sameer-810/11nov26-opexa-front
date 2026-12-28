import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDate, formatMoneyOpt, formatNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Bar, Tabs, Two } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { inventoryApi } from '../api/inventoryApi';
import type { AgeingRow, LedgerRow } from '../types';
import { b, Fit, noCode, plain } from '../blocks';
import { s, useData } from '../ui';

const DIRECTION = [{ value: '', label: 'In And Out' }, { value: 'in', label: 'In' }, { value: 'out', label: 'Out' }];
const LEDGER: Column<LedgerRow>[] = [
  { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.date) },
  { key: 'type', label: 'What Happened', width: 150, render: (r) => <Fit><Two title={plain(r.type)} sub={[r.txnNo, r.refNo, r.note].filter(Boolean).join(', ')} /></Fit>, csv: (r) => `${plain(r.type)}, ${r.txnNo}` },
  { key: 'material', label: 'Material', width: 160, render: (r) => r.material ?? '' },
  { key: 'where', label: 'Store', width: 130, render: (r) => noCode(r.location.name) },
  { key: 'in', label: 'In', width: 90, align: 'right', render: (r) => (r.qty > 0 ? `${formatNumber(r.qty)} ${r.unit}` : '') },
  { key: 'out', label: 'Out', width: 90, align: 'right', render: (r) => (r.qty < 0 ? `${formatNumber(-r.qty)} ${r.unit}` : '') },
  { key: 'rate', label: 'Rate', width: 90, align: 'right', render: (r) => formatMoneyOpt(r.rate) },
  { key: 'value', label: 'Value', width: 100, align: 'right', render: (r) => formatMoneyOpt(r.value), total: (rows) => (rows.every((r) => typeof r.value === 'number') ? formatMoneyOpt(rows.reduce((a, r) => a + (r.value ?? 0), 0)) : '') },
];
const AGEING: Column<AgeingRow>[] = [
  { key: 'material', label: 'Material', width: 240, render: (r) => r.material ?? '' },
  { key: 'qty', label: 'In Store', width: 100, align: 'right', render: (r) => `${formatNumber(r.qty)} ${r.unit ?? ''}` },
  { key: 'a', label: '0 To 30 Days', width: 100, align: 'right', render: (r) => formatNumber(r.d0_30) },
  { key: 'b', label: '31 To 90 Days', width: 100, align: 'right', render: (r) => formatNumber(r.d31_90) },
  { key: 'c', label: '91 To 180 Days', width: 100, align: 'right', render: (r) => formatNumber(r.d91_180) },
  { key: 'd', label: 'Over 180 Days', width: 110, align: 'right', render: (r) => formatNumber(r.d180plus) },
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
      <Bar>
        <Tabs label="In or out" options={DIRECTION} value={direction} onChange={setDirection} testID="ledger-direction" />
        <View style={st.store}><SelectField compact label="Store" options={[{ value: '', label: 'All Stores' }, ...(stores.data ?? []).map((w) => ({ value: w.id, label: w.name }))]} value={store} onChange={setStore} testID="ledger-store" /></View>
      </Bar>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {data ? (
        <>
          <Text style={s.title} testID="ledger-count">{data.rows.length === 1 ? '1 Movement' : `${data.rows.length} Movements`}</Text>
          <DataTable exportName="Stock ledger" columns={LEDGER} rows={data.rows} keyOf={(r) => r.id} phoneRow={(r) => ({ title: r.material ?? '', sub: [plain(r.type), noCode(r.location.name), formatDate(r.date), r.txnNo, r.refNo, r.note].filter(Boolean).join(', '), right: <Text style={r.qty < 0 ? b.bold : b.good}>{r.qty > 0 ? '+' : ''}{formatNumber(r.qty)} {r.unit}</Text>, extra: <Text style={b.small}>{formatMoneyOpt(r.value)}</Text> })} testID="ledger" empty="No stock movements here yet." />
          <Text style={s.title}>How Long It Has Been In The Store</Text>
          <DataTable exportName="Stock ageing" columns={AGEING} rows={data.ageing} keyOf={(r) => `${r.materialId}-${r.warehouseId}`} testID="ageing" empty="Nothing on the shelves." />
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({ store: { minWidth: 240 } });
