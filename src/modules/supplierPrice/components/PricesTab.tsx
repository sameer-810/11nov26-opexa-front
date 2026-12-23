import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { formatDate, formatMoney, formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { Material } from '../../inventory/types';
import { errorText, Loading, Section, styles, useLoad } from '../../procurement/ui';
import { vendorApi } from '../../vendor/api/vendorApi';
import type { Vendor } from '../../vendor/types';
import { KIND_LABEL, KIND_OPTIONS, supplierPriceApi, type PriceKind, type SupplierPrice } from '../supplierPriceApi';

export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
// Active suppliers and materials as dropdown options.
export function useMasters() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  useEffect(() => {
    vendorApi.list().then(setVendors).catch(() => undefined);
    inventoryApi.materials().then(setMaterials).catch(() => undefined);
  }, []);
  return { vendorOptions: vendors.filter((v) => v.isActive).map((v) => ({ value: v.id, label: v.name })), materialOptions: materials.filter((m) => m.isActive).map((m) => ({ value: m.id, label: m.name, hint: `${m.code} · ${m.unit}` })) };
}

const COLS: Column<SupplierPrice>[] = [
  { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.priceDate), sort: (r) => r.priceDate },
  { key: 'vendor', label: 'Supplier', width: 180, render: (r) => r.vendorName ?? '—', sort: (r) => r.vendorName ?? '', search: (r) => r.vendorName },
  { key: 'material', label: 'Material', width: 220, render: (r) => r.materialName ?? '—', sort: (r) => r.materialName ?? '', search: (r) => `${r.materialName} ${r.specification}` },
  { key: 'qty', label: 'Qty', width: 90, align: 'right', render: (r) => (r.quantity == null ? '—' : `${formatNumber(r.quantity)} ${r.unit}`) },
  { key: 'price', label: 'Unit price', width: 110, align: 'right', render: (r) => `${formatMoney(r.unitPrice)}/${r.unit}`, sort: (r) => r.unitPrice, csv: (r) => r.unitPrice },
  { key: 'tax', label: 'Tax %', width: 100, align: 'right', render: (r) => (r.taxPercent == null ? 'Not recorded' : `${r.taxPercent}%`) },
  { key: 'kind', label: 'Type', width: 130, render: (r) => KIND_LABEL[r.kind], sort: (r) => r.kind },
  { key: 'ref', label: 'PO / invoice', width: 120, render: (r) => r.reference || '—', search: (r) => r.reference },
  { key: 'source', label: 'Entered', width: 90, render: (r) => (r.source === 'import' ? 'Excel' : 'By hand') },
];
const EMPTY = { vendorId: '', materialId: '', unitPrice: '', quantity: '', taxPercent: '', reference: '', priceDate: todayLocal(), kind: 'purchase' };

// Every recorded price, a form to add one, and a way to cancel a wrong one (a price is never edited or deleted).
export function PricesTab() {
  const fetcher = useCallback(() => supplierPriceApi.list(), []);
  const { data, error, reload } = useLoad(fetcher);
  const { vendorOptions, materialOptions } = useMasters();
  const [f, setF] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [voiding, setVoiding] = useState<SupplierPrice | null>(null);
  const [reason, setReason] = useState('');
  const [q, setQ] = useState('');
  const set = (k: keyof typeof EMPTY) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const add = async () => {
    const price = parseNumber(f.unitPrice);
    if (!f.vendorId || !f.materialId) { setFormError('Choose the supplier and the material'); return; }
    if (!price || price <= 0) { setFormError('Enter the unit price'); return; }
    if (!isDate(f.priceDate)) { setFormError('Enter the date as YYYY-MM-DD'); return; }
    setFormError('');
    setBusy(true);
    try {
      await supplierPriceApi.add({ vendorId: f.vendorId, materialId: f.materialId, unitPrice: price, priceDate: f.priceDate, kind: f.kind as PriceKind, quantity: parseNumber(f.quantity) ?? undefined, taxPercent: parseNumber(f.taxPercent) ?? undefined, reference: f.reference.trim() || undefined });
      setF((x) => ({ ...x, unitPrice: '', quantity: '', reference: '' }));
      await reload();
    } catch (e) { setFormError(errorText(e, 'Could not save the price')); } finally { setBusy(false); }
  };
  const cancelPrice = async () => {
    if (!voiding) return;
    try {
      await supplierPriceApi.void(voiding.id, reason.trim());
      setVoiding(null);
      setReason('');
      await reload();
    } catch (e) { setFormError(errorText(e, 'Could not cancel the price')); }
  };

  return (
    <View style={styles.list} testID="prices-tab">
      <Section title="Record a price">
        <View style={styles.grid}>
          <View style={styles.cell}><SelectField label="Supplier" options={vendorOptions} value={f.vendorId} onChange={set('vendorId')} testID="price-vendor" /></View>
          <View style={styles.cell}><SelectField label="Material" options={materialOptions} value={f.materialId} onChange={set('materialId')} testID="price-material" /></View>
          <View style={styles.cell}><TextField label="Unit price (before tax)" value={f.unitPrice} onChangeText={set('unitPrice')} keyboardType="decimal-pad" testID="price-rate" /></View>
          <View style={styles.cell}><TextField label="Quantity" value={f.quantity} onChangeText={set('quantity')} keyboardType="decimal-pad" testID="price-qty" /></View>
          <View style={styles.cell}><TextField label="Tax %" value={f.taxPercent} onChangeText={set('taxPercent')} keyboardType="decimal-pad" testID="price-tax" /></View>
          <View style={styles.cell}><TextField label="PO / invoice no." value={f.reference} onChangeText={set('reference')} maxLength={80} testID="price-ref" /></View>
          <View style={styles.cell}><TextField label="Date (YYYY-MM-DD)" value={f.priceDate} onChangeText={set('priceDate')} maxLength={10} testID="price-date" /></View>
        </View>
        <ChoiceChips label="This price is a" options={KIND_OPTIONS} value={f.kind} onChange={set('kind')} testID="price-kind" />
        {formError ? <ErrorBanner message={formError} testID="price-error" /> : null}
        <Button title="Save price" onPress={add} loading={busy} testID="price-save" style={{ alignSelf: 'flex-start' }} />
      </Section>
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {voiding ? (
        <Section title={`Cancel the price of ${voiding.materialName ?? ''} from ${voiding.vendorName ?? ''}`} testID="price-void">
          <TextField label="Reason" value={reason} onChangeText={setReason} maxLength={300} testID="price-void-reason" />
          <View style={styles.row}>
            <Button title="Cancel this price" onPress={cancelPrice} disabled={reason.trim().length < 3} testID="price-void-confirm" />
            <Button title="Keep it" variant="ghost" onPress={() => setVoiding(null)} />
          </View>
        </Section>
      ) : null}
      {data ? <DataTable exportName="Supplier prices" columns={COLS} rows={data} keyOf={(r) => r.id} serial search={q} toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="Supplier, material or PO / invoice no." testID="price-search" />} testID="price-list" empty="No prices recorded yet. Import your purchase register from Excel or record a price above." onRowPress={setVoiding} /> : null}
      {data?.length ? <Text style={styles.muted}>A recorded price is never changed. Tap a row to cancel a wrong one; a newer price is recorded as a new row.</Text> : null}
    </View>
  );
}
