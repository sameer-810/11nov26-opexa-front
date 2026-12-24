import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate, formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { Button } from '../../../shared/ui/Button';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { Material } from '../../inventory/types';
import { errorText } from '../../procurement/ui';
import { KIND_LABEL, selectionTotals, supplierPriceApi, type CompareCell, type CompareRow, type Comparison } from '../supplierPriceApi';

type Props = { requisitionId?: string; onSaved: (planId: string) => void };
const W = { product: 240, qty: 90, vendor: 170, info: 150 };

// Suppliers side by side for each product. One supplier is chosen per product; the plan is saved from the choices.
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
    } catch (e) { setError(errorText(e, 'Could not load the comparison')); }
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
    } catch (e) { setError(errorText(e, 'Could not save the plan')); } finally { setBusy(false); }
  };

  const cellText = (r: CompareRow, c: CompareCell) => {
    const tags = [r.cheapest?.vendorId === c.vendorId && r.cells.filter((x) => x.comparable).length > 1 ? 'Lowest' : '', r.highest?.vendorId === c.vendorId && r.difference ? 'Highest' : '', c.outdated ? 'Old price' : ''].filter(Boolean);
    return { price: c.comparable && c.price != null ? formatMoney(c.price) : 'Not comparable', sub: `${KIND_LABEL[c.kind]} · ${formatDate(c.date)}`, tags, note: c.notes.join(' · ') };
  };

  return (
    <View style={styles.gap} testID="compare-tab">
      {requisitionId ? (data?.requisition ? <Text style={styles.muted}>Material request {data.requisition.number}</Text> : null) : (
        <SelectField label="Add a product to compare" placeholder="Choose a material" value="" onChange={(v) => v && setIds((x) => (x.includes(v) ? x : [...x, v]))} testID="compare-add"
          options={materials.filter((m) => m.isActive && !ids.includes(m.id)).map((m) => ({ value: m.id, label: m.name, hint: `${m.code} · ${m.unit}` }))} />
      )}
      {error ? <ErrorBanner message={error} testID="compare-error" /> : null}
      {data?.unmapped.map((u) => <Text key={u.requisitionLineId} style={styles.warn} testID="compare-unmapped">{u.description}: {u.reason}. It is left out of the comparison.</Text>)}
      {rows.length ? (
        <>
          <Text style={styles.muted}>Prices are {data?.basis}. Tap a price to choose that supplier for the product; tap the product for its price history.</Text>
          <ScrollView horizontal>
            <View style={styles.table}>
              <View style={[styles.tr, styles.head]}>
                <Text style={[styles.th, { width: W.product }]}>Product</Text>
                <Text style={[styles.th, { width: W.qty }]}>Qty</Text>
                {data?.vendors.map((v) => <Text key={v.id} style={[styles.th, { width: W.vendor }]} numberOfLines={2}>{v.name}</Text>)}
                <Text style={[styles.th, { width: W.info }]}>Difference</Text>
                <Text style={[styles.th, { width: W.info }]}>Last purchase</Text>
              </View>
              {rows.map((r, i) => (
                <View key={r.material.id}>
                  <View style={styles.tr} testID={`cmp-row-${r.material.id}`}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Price history of ${r.material.name}`} onPress={() => setOpen(open === r.material.id ? null : r.material.id)} style={[styles.cell, { width: W.product }]} testID={`cmp-product-${r.material.id}`}>
                      <Text style={styles.name}>{r.material.name}</Text>
                      <Text style={styles.muted}>{r.material.code} · {r.material.unit}{r.material.specifications ? ` · ${r.material.specifications}` : ''}</Text>
                      {!requisitionId ? <Text style={styles.link} onPress={() => setIds((x) => x.filter((i) => i !== r.material.id))}>Remove</Text> : null}
                    </Pressable>
                    <View style={[styles.cell, { width: W.qty }]}>
                      <TextInput {...nav.cell(i, 0)} value={qty[r.material.id] ?? ''} onChangeText={(t) => setQty((q) => ({ ...q, [r.material.id]: t }))} keyboardType="decimal-pad" style={styles.input} accessibilityLabel={`Quantity of ${r.material.name}`} testID={`cmp-qty-${r.material.id}`} />
                    </View>
                    {data?.vendors.map((v) => {
                      const c = r.cells.find((x) => x.vendorId === v.id);
                      if (!c) return <View key={v.id} style={[styles.cell, { width: W.vendor }]}><Text style={styles.muted}>No price</Text></View>;
                      const t = cellText(r, c);
                      const on = chosen[r.material.id] === v.id;
                      return (
                        <Pressable key={v.id} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !c.comparable }} accessibilityLabel={`${v.name} for ${r.material.name}: ${t.price}`} disabled={!c.comparable}
                          onPress={() => setChosen((x) => ({ ...x, [r.material.id]: on ? '' : v.id }))} style={[styles.cell, { width: W.vendor }, on && styles.on]} testID={`cmp-cell-${r.material.id}-${v.id}`}>
                          <Text style={[styles.price, !c.comparable && styles.off]}>{on ? '● ' : ''}{t.price}</Text>
                          <Text style={styles.muted}>{t.sub}</Text>
                          {t.tags.length ? <Text style={t.tags.includes('Lowest') ? styles.good : styles.warn}>{t.tags.join(' · ')}</Text> : null}
                          {t.note ? <Text style={styles.note}>{t.note}</Text> : null}
                        </Pressable>
                      );
                    })}
                    <View style={[styles.cell, { width: W.info }]}>
                      <Text style={styles.td} testID={`cmp-diff-${r.material.id}`}>{r.difference == null ? '—' : `${formatMoney(r.difference)} (${r.differencePct}%)`}</Text>
                      {r.message ? <Text style={styles.muted}>{r.message}</Text> : null}
                    </View>
                    <View style={[styles.cell, { width: W.info }]}>
                      {r.lastPurchase ? <Text style={styles.td}>{vendorName(r.lastPurchase.vendorId)}{'\n'}{formatDate(r.lastPurchase.date)}{r.lastPurchase.quantity != null ? ` · ${formatNumber(r.lastPurchase.quantity)}` : ''}</Text> : <Text style={styles.muted}>Never bought</Text>}
                    </View>
                  </View>
                  {open === r.material.id ? (
                    <View style={styles.history} testID={`cmp-history-${r.material.id}`}>
                      {r.cells.flatMap((c) => c.history.map((h, i) => (
                        <Text key={`${c.vendorId}-${i}`} style={styles.muted}>{formatDate(h.date)} · {vendorName(c.vendorId)} · {KIND_LABEL[h.kind]} · {formatMoney(h.unitPrice)}/{h.unit}{h.qty != null ? ` · qty ${formatNumber(h.qty)}` : ''}{h.reference ? ` · ${h.reference}` : ''}{h.notes.length ? ` · ${h.notes.join(', ')}` : ''}</Text>
                      )))}
                      {r.cells.length === 0 ? <Text style={styles.muted}>No prices on record.</Text> : null}
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          </ScrollView>
          <View style={styles.box} testID="compare-totals">
            {Object.entries(totals.bySupplier).map(([id, amount]) => <Text key={id} style={styles.td}>{vendorName(id)}: {formatMoney(amount)}</Text>)}
            <Text style={styles.total} testID="compare-selected">Selected total: {formatMoney(totals.selected)}</Text>
            <Text style={styles.td} testID="compare-lowest">Lowest possible total: {formatMoney(totals.lowest)} · Difference: {formatMoney(totals.difference)}</Text>
            {totals.unselected ? <Text style={styles.warn}>{totals.unselected} product(s) have no supplier chosen.</Text> : null}
            <TextField label="Plan title (optional)" value={title} onChangeText={setTitle} maxLength={120} testID="compare-title" />
            <Button title="Save as purchase plan" onPress={save} loading={busy} testID="compare-save" style={styles.self} />
            <Text style={styles.muted}>Saving records the decision. Orders are placed with the suppliers by you, outside the system.</Text>
          </View>
        </>
      ) : <Text style={styles.muted} testID="compare-empty">{requisitionId ? (data ? 'No line of this request is linked to a material.' : 'Loading…') : "Add one or more products to see every supplier's price side by side."}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  head: { backgroundColor: colors.surfaceAlt },
  th: { padding: spacing.sm, fontSize: 12, fontWeight: '700', color: colors.textMuted },
  cell: { padding: spacing.sm, gap: 2, borderRightWidth: 1, borderRightColor: colors.border },
  on: { backgroundColor: colors.surfaceAlt, borderWidth: 2, borderColor: colors.primary },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  price: { fontSize: 15, fontWeight: '800', color: colors.text },
  off: { color: colors.textMuted, fontWeight: '600', fontSize: 13 },
  td: { fontSize: 13, color: colors.text },
  muted: { fontSize: 12, color: colors.textMuted },
  note: { fontSize: 12, color: '#B45309' },
  good: { fontSize: 12, fontWeight: '700', color: '#15803D' },
  warn: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  link: { fontSize: 12, color: colors.primary, textDecorationLine: 'underline' },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: 6, fontSize: 14, color: colors.text, minHeight: 40 },
  history: { padding: spacing.sm, gap: 2, backgroundColor: colors.surfaceAlt, borderBottomWidth: 1, borderBottomColor: colors.border },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  total: { fontSize: 16, fontWeight: '800', color: colors.text },
  self: { alignSelf: 'flex-start' },
});
