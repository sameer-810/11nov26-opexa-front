import { useState } from 'react';
import { Text } from 'react-native';
import { formatDate } from '../../../shared/format';
import { colors } from '../../../shared/designSystem';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { Bar, Lines, SearchBox } from '../../../shared/ui/page';
import { Loading, styles, useLoad } from '../../procurement/ui';
import { rupees } from '../../purchaseOrder/where';
import { KIND_LABEL, supplierPriceApi, type CompareRow, type Comparison } from '../supplierPriceApi';

const MOST = 100; // items the server compares at once
const SHOWN = 4; // supplier columns; the others are in the window of the item

type Prices = Pick<Comparison, 'vendors' | 'materials'> & { more: boolean };
async function loadPrices(): Promise<Prices> {
  const ids = [...new Set((await supplierPriceApi.list()).map((p) => p.materialId))];
  if (!ids.length) return { vendors: [], materials: [], more: false };
  const res = await supplierPriceApi.compare({ materialIds: ids.slice(0, MOST) });
  const count = (id: string) => res.materials.filter((m) => m.cells.some((c) => c.vendorId === id)).length;
  return { vendors: [...res.vendors].sort((a, b) => count(b.id) - count(a.id)), materials: [...res.materials].sort((a, b) => a.material.name.localeCompare(b.material.name)), more: ids.length > MOST };
}
const priceOf = (r: CompareRow, vendorId: string) => { const c = r.cells.find((x) => x.vendorId === vendorId); return c?.comparable ? c.price : null; };
const lowest = (r: CompareRow) => r.cheapest?.price ?? null;
const lastPaid = (r: CompareRow) => r.lastPurchase?.price ?? null;
// The lowest price of today against what was last paid.
const change = (r: CompareRow) => { const [now, last] = [lowest(r), lastPaid(r)]; return now === null || !last ? null : Math.round(((now - last) / last) * 1000) / 10; };
const changeText = (n: number | null) => (n === null ? 'None' : n > 0 ? `+${n}%` : n < 0 ? `\u2212${-n}%` : '0%');
const money = (n: number | null) => (n === null ? 'None' : rupees(n));

export function PriceTable() {
  const { data, error, reload } = useLoad(loadPrices);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<CompareRow | null>(null);
  const vendorName = (id: string) => data?.vendors.find((v) => v.id === id)?.name ?? '';
  const cols: Column<CompareRow>[] = [
    { key: 'item', label: 'Item', width: 260, render: (r) => r.material.name, sort: (r) => r.material.name, search: (r) => `${r.material.name} ${r.material.code}` },
    { key: 'unit', label: 'Unit', width: 70, render: (r) => r.material.unit },
    { key: 'last', label: 'Last Paid', width: 110, align: 'right', render: (r) => money(lastPaid(r)), csv: lastPaid, sort: lastPaid },
    ...(data?.vendors.slice(0, SHOWN) ?? []).map((v): Column<CompareRow> => ({ key: v.id, label: v.name, width: 130, align: 'right', render: (r) => money(priceOf(r, v.id)), csv: (r) => priceOf(r, v.id), sort: (r) => priceOf(r, v.id), textStyle: (r) => (r.cheapest?.vendorId === v.id ? { fontWeight: '700' } : undefined) })),
    { key: 'change', label: 'Change', width: 100, align: 'right', render: (r) => changeText(change(r)), sort: change, textStyle: (r) => ((change(r) ?? 0) > 0 ? { color: colors.danger, fontWeight: '700' } : undefined) },
  ];
  return (
    <>
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {data ? (
        <>
          {data.materials.length > 8 ? <Bar><SearchBox label="Search items" value={q} onChange={setQ} placeholder="Item" testID="prices-search" /></Bar> : null}
          <DataTable columns={cols} rows={data.materials} keyOf={(r) => r.material.id} testID="price-table" rowTestID={(r) => `price-item-${r.material.name}`} onRowPress={setOpen} search={q} exportName="Prices" empty="No prices yet. Upload a price list to start."
            phoneRow={(r) => ({ title: r.material.name, sub: [r.cheapest ? vendorName(r.cheapest.vendorId) : '', lastPaid(r) === null ? 'never bought' : `last paid ${money(lastPaid(r))}, ${changeText(change(r))}`].filter(Boolean).join(', '), right: money(lowest(r)) })} />
          {data.vendors.length > SHOWN ? <Text style={styles.muted}>{SHOWN} suppliers are shown. Press an item to see the price of every supplier.</Text> : null}
          {data.more ? <Text style={styles.muted}>The {MOST} items with the newest prices are shown.</Text> : null}
        </>
      ) : null}
      {open ? (
        <Dialog title={open.material.name} width={620} onClose={() => setOpen(null)} testID="price-item">
          <Lines items={open.cells.flatMap((c) => c.history.map((h) => ({ label: vendorName(c.vendorId), sub: [KIND_LABEL[h.kind], formatDate(h.date), h.reference, ...h.notes].filter(Boolean).join(', '), value: `${rupees(h.unitPrice)} for one ${h.unit}` })))} />
        </Dialog>
      ) : null}
    </>
  );
}
