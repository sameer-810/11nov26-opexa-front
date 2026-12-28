import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { Button } from '../../../shared/ui/Button';
import { Lines, Panel, Split } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { Material } from '../../inventory/types';
import { NumberBox } from '../../procurement/components/NumberBox';
import { PickBox } from '../../procurement/components/PickBox';
import { errorText, styles } from '../../procurement/ui';
import { rupees } from '../../purchaseOrder/where';
import { KIND_LABEL, selectionTotals, supplierPriceApi, type CompareCell, type CompareRow, type Comparison } from '../supplierPriceApi';

type Props = { requisitionId?: string; onSaved: (planId: string) => void };

// The suppliers of each item with their prices. One is chosen per item, and the choices are saved together.
export function CompareTab({ requisitionId, onSaved }: Props) {
  // Enter moves through the quantity boxes, row after row (it only moves the cursor).
  const nav = useEnterNav();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [ids, setIds] = useState<string[]>([]);
  const [data, setData] = useState<Comparison | null>(null);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [qty, setQty] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!requisitionId) inventoryApi.materials().then(setMaterials).catch(() => undefined); }, [requisitionId]);
  const load = useCallback(async () => {
    if (!requisitionId && !ids.length) { setData(null); return; }
    setError('');
    try {
      const res = await supplierPriceApi.compare(requisitionId ? { requisitionId } : { materialIds: ids });
      setData(res);
      // Start from the lowest comparable price; the purchaser changes it product by product.
      setChosen((c) => Object.fromEntries(res.materials.map((r) => [r.material.id, c[r.material.id] ?? r.cheapest?.vendorId ?? r.cells.find((x) => x.comparable)?.vendorId ?? ''])));
      setQty((q) => Object.fromEntries(res.materials.map((r) => [r.material.id, q[r.material.id] ?? String(r.requiredQty ?? 1)])));
    } catch (e) { setError(errorText(e, 'Could not load the prices')); }
  }, [requisitionId, ids]);
  useEffect(() => { void load(); }, [load]);

  const rows = useMemo(() => data?.materials ?? [], [data]);
  const numbers = useMemo(() => Object.fromEntries(Object.entries(qty).map(([k, v]) => [k, parseNumber(v) ?? 0])), [qty]);
  const totals = useMemo(() => selectionTotals(rows, chosen, numbers), [rows, chosen, numbers]);
  const vendorName = (id: string) => data?.vendors.find((v) => v.id === id)?.name ?? '';

  const save = async () => {
    setError('');
    const bad = rows.find((r) => !(numbers[r.material.id] > 0));
    if (bad) { setError(`Enter a quantity for ${bad.material.name}`); return; }
    setBusy(true);
    try {
      const plan = await supplierPriceApi.createPlan({
        requisitionId, title: title.trim() || undefined,
        lines: rows.map((r) => ({ materialId: r.material.id, vendorId: chosen[r.material.id] || null, qty: numbers[r.material.id], requisitionLineId: r.requisitionLineId ?? undefined })),
      });
      onSaved(plan.id);
    } catch (e) { setError(errorText(e, 'Could not save the choice')); } finally { setBusy(false); }
  };

  const box = (r: CompareRow, c: CompareCell) => {
    const tags = [r.cheapest?.vendorId === c.vendorId && r.cells.filter((x) => x.comparable).length > 1 ? 'Lowest' : '', r.highest?.vendorId === c.vendorId && r.difference ? 'Highest' : '', c.outdated ? 'Old price' : ''].filter(Boolean);
    const on = chosen[r.material.id] === c.vendorId;
    return (
      <View key={c.vendorId} style={st.box}>
        <PickBox one title={vendorName(c.vendorId)} on={on} disabled={!c.comparable} right={c.comparable && c.price != null ? rupees(c.price) : 'Not comparable'} sub={[...tags, KIND_LABEL[c.kind], formatDate(c.date), ...c.notes].join(', ')}
          onPress={() => setChosen((x) => ({ ...x, [r.material.id]: on ? '' : c.vendorId }))} testID={`cmp-cell-${r.material.id}-${c.vendorId}`} />
      </View>
    );
  };
  const last = (r: CompareRow) => (r.lastPurchase ? `Last bought from ${vendorName(r.lastPurchase.vendorId)}, ${formatDate(r.lastPurchase.date)}${r.lastPurchase.quantity != null ? `, ${formatNumber(r.lastPurchase.quantity)} ${r.material.unit}` : ''}` : 'Never bought before');

  const items = rows.map((r, i) => (
    <Panel key={r.material.id} title={r.material.name} testID={`cmp-row-${r.material.id}`}
      right={(
        <View style={styles.row}>
          <Text style={styles.muted}>{r.material.unit}</Text>
          <NumberBox {...nav.cell(i, 0)} value={qty[r.material.id] ?? ''} onChangeText={(t) => setQty((q) => ({ ...q, [r.material.id]: t }))} style={st.qty} accessibilityLabel={`Quantity of ${r.material.name}`} testID={`cmp-qty-${r.material.id}`} />
        </View>
      )}>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={`Supplier of ${r.material.name}`}>{r.cells.map((c) => box(r, c))}</View>
      {r.cells.length ? null : <Text style={styles.muted}>No supplier has a price for this item.</Text>}
      <Text style={styles.muted} testID={`cmp-diff-${r.material.id}`}>{[last(r), r.difference == null ? '' : `${rupees(r.difference)} (${r.differencePct}%) between lowest and highest`, r.message].filter(Boolean).join('. ')}</Text>
      {open === r.material.id ? <Lines testID={`cmp-history-${r.material.id}`} items={r.cells.flatMap((c) => c.history.map((h) => ({ label: vendorName(c.vendorId), sub: [KIND_LABEL[h.kind], formatDate(h.date), h.qty != null ? `quantity ${formatNumber(h.qty)}` : '', h.reference, ...h.notes].filter(Boolean).join(', '), value: `${rupees(h.unitPrice)} / ${h.unit}` })))} /> : null}
      <View style={styles.row}>
        <Button title={open === r.material.id ? 'Hide Old Prices' : 'See Old Prices'} variant="outline" onPress={() => setOpen(open === r.material.id ? null : r.material.id)} testID={`cmp-product-${r.material.id}`} />
        {!requisitionId ? <Button title="Remove" variant="ghost" onPress={() => setIds((x) => x.filter((id) => id !== r.material.id))} testID={`cmp-remove-${r.material.id}`} /> : null}
      </View>
    </Panel>
  ));

  return (
    <View style={styles.list} testID="compare-tab">
      {requisitionId ? (data?.requisition ? <Text style={styles.muted}>Material request {data.requisition.number}</Text> : null) : (
        <SelectField label="Add An Item" placeholder="Choose an item" value="" onChange={(v) => v && setIds((x) => (x.includes(v) ? x : [...x, v]))} testID="compare-add"
          options={materials.filter((m) => m.isActive && !ids.includes(m.id)).map((m) => ({ value: m.id, label: m.name, hint: m.unit }))} />
      )}
      {error ? <ErrorBanner message={error} testID="compare-error" /> : null}
      {data?.unmapped.map((u) => <Text key={u.requisitionLineId} style={styles.warn} testID="compare-unmapped">{u.description}: {u.reason}. It is left out here.</Text>)}
      {rows.length ? (
        <Split
          main={items}
          side={(
            <Panel title="Your Choice" note="Prices are before GST. You order from the suppliers yourself." testID="compare-totals" footer={<Button title="Save Choice" onPress={save} loading={busy} testID="compare-save" />}>
              <Lines items={[
                ...Object.entries(totals.bySupplier).map(([id, amount]) => ({ label: vendorName(id), value: rupees(amount) })),
                { label: 'Total', value: rupees(totals.selected), testID: 'compare-selected' },
                { label: 'Lowest possible', value: rupees(totals.lowest), sub: totals.difference > 0 ? `Your choice is ${rupees(totals.difference)} more` : undefined, testID: 'compare-lowest' },
              ]} />
              {totals.unselected ? <Text style={styles.warn}>{totals.unselected} items have no supplier yet.</Text> : null}
              <TextField label="Name (Optional)" value={title} onChangeText={setTitle} maxLength={120} testID="compare-title" />
            </Panel>
          )}
        />
      ) : <Text style={styles.muted} testID="compare-empty">{requisitionId ? (data ? 'The items of this request are not in the item list yet.' : 'Loading') : 'Add items to see the price of every supplier.'}</Text>}
    </View>
  );
}

const st = StyleSheet.create({ box: { flexGrow: 1, flexBasis: 240 }, qty: { width: 110, minWidth: 0 } });
