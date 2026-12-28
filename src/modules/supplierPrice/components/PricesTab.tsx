import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { formatDate, formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { Bar, FormGrid, SearchBox, Tabs, Two } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { Material } from '../../inventory/types';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { errorText, Loading, styles, TwoLines, useLoad } from '../../procurement/ui';
import { rupees } from '../../purchaseOrder/where';
import { vendorApi } from '../../vendor/api/vendorApi';
import type { Vendor } from '../../vendor/types';
import { KIND_LABEL, KIND_OPTIONS, supplierPriceApi, type PriceKind, type SupplierPrice } from '../supplierPriceApi';

// Active suppliers and materials as dropdown options.
export function useMasters() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  useEffect(() => {
    vendorApi.list().then(setVendors).catch(() => undefined);
    inventoryApi.materials().then(setMaterials).catch(() => undefined);
  }, []);
  return { vendorOptions: vendors.filter((v) => v.isActive).map((v) => ({ value: v.id, label: v.name })), materialOptions: materials.filter((m) => m.isActive).map((m) => ({ value: m.id, label: m.name, hint: m.unit })) };
}

const COLS: Column<SupplierPrice>[] = [
  { key: 'date', label: 'Date', width: 110, render: (r) => formatDate(r.priceDate), sort: (r) => r.priceDate },
  { key: 'material', label: 'Item', width: 240, render: (r) => r.materialName ?? '', sort: (r) => r.materialName ?? '', search: (r) => `${r.materialName} ${r.specification}` },
  { key: 'vendor', label: 'Supplier', width: 180, render: (r) => r.vendorName ?? '', sort: (r) => r.vendorName ?? '', search: (r) => r.vendorName },
  { key: 'qty', label: 'Quantity', width: 100, align: 'right', render: (r) => (r.quantity == null ? 'Not written' : `${formatNumber(r.quantity)} ${r.unit}`) },
  { key: 'price', label: 'Price', width: 120, align: 'right', render: (r) => <TwoLines title={`${rupees(r.unitPrice)} / ${r.unit}`} sub={r.taxPercent == null ? 'GST not written' : `GST ${r.taxPercent}%`} right />, sort: (r) => r.unitPrice, csv: (r) => r.unitPrice },
  { key: 'kind', label: 'Type', width: 150, render: (r) => <Two title={KIND_LABEL[r.kind]} sub={r.source === 'import' ? 'From Excel' : 'Typed in'} />, csv: (r) => KIND_LABEL[r.kind], sort: (r) => r.kind },
  { key: 'ref', label: 'Order Or Bill', width: 130, render: (r) => r.reference || 'None', search: (r) => r.reference },
];
const EMPTY = { vendorId: '', materialId: '', unitPrice: '', quantity: '', taxPercent: '', reference: '', priceDate: todayLocal(), kind: 'purchase' };

// Every recorded price, a form to add one, and a way to cancel a wrong one (a price is never edited or deleted).
export function PricesTab({ canManage }: { canManage: boolean }) {
  const fetcher = useCallback(() => supplierPriceApi.list(), []);
  const { data, error, reload } = useLoad(fetcher);
  const { vendorOptions, materialOptions } = useMasters();
  const [f, setF] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [voiding, setVoiding] = useState<SupplierPrice | null>(null);
  const [reason, setReason] = useState('');
  const [q, setQ] = useState('');
  const set = (k: keyof typeof EMPTY) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const add = async () => {
    const price = parseNumber(f.unitPrice);
    if (!f.vendorId || !f.materialId) { setFormError('Choose the supplier and the item'); return; }
    if (!price || price <= 0) { setFormError('Enter the price'); return; }
    if (!isDate(f.priceDate)) { setFormError('Choose the date'); return; }
    setFormError('');
    setBusy(true);
    try {
      await supplierPriceApi.add({ vendorId: f.vendorId, materialId: f.materialId, unitPrice: price, priceDate: f.priceDate, kind: f.kind as PriceKind, quantity: parseNumber(f.quantity) ?? undefined, taxPercent: parseNumber(f.taxPercent) ?? undefined, reference: f.reference.trim() || undefined });
      setF((x) => ({ ...x, unitPrice: '', quantity: '', reference: '' }));
      setAdding(false);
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

  const close = () => { setAdding(false); setFormError(''); };
  return (
    <View style={styles.list} testID="prices-tab">
      <Bar>
        {(data?.length ?? 0) > 8 ? <SearchBox label="Search prices" value={q} onChange={setQ} placeholder="Supplier, item or bill number" testID="price-search" /> : null}
        {canManage ? <Button title="Add Price" icon="plus" variant="outline" onPress={() => setAdding(true)} testID="price-add" /> : null}
      </Bar>
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {data ? (
        <DataTable exportName="Price records" columns={COLS} rows={data} keyOf={(r) => r.id} search={q} testID="price-list" empty="No prices yet. Upload a price list, or add a price." onRowPress={canManage ? setVoiding : undefined}
          phoneRow={(r) => ({ title: r.materialName ?? '', sub: `${r.vendorName ?? ''}, ${KIND_LABEL[r.kind].toLowerCase()}, ${formatDate(r.priceDate)}`, right: `${rupees(r.unitPrice)} / ${r.unit}` })} />
      ) : null}
      {data?.length && canManage ? <Text style={styles.muted}>Prices are never changed. Press a wrong one to cancel it, then add the right one.</Text> : null}

      {adding ? (
        <Dialog title="Add Price" width={760} onClose={close} footer={<><Button title="Cancel" variant="outline" onPress={close} /><Button title="Save Price" onPress={add} loading={busy} testID="price-save" /></>}>
          {formError ? <ErrorBanner message={formError} testID="price-error" /> : null}
          <FormGrid>
            <SelectField label="Supplier" options={vendorOptions} value={f.vendorId} onChange={set('vendorId')} testID="price-vendor" />
            <SelectField label="Item" options={materialOptions} value={f.materialId} onChange={set('materialId')} testID="price-material" />
            <TextField label="Price For One, Before GST ₹" value={f.unitPrice} onChangeText={set('unitPrice')} keyboardType="decimal-pad" testID="price-rate" />
            <TextField label="Quantity" value={f.quantity} onChangeText={set('quantity')} keyboardType="decimal-pad" testID="price-qty" />
            <TextField label="GST %" value={f.taxPercent} onChangeText={set('taxPercent')} keyboardType="decimal-pad" testID="price-tax" />
            <TextField label="Order Or Bill Number" value={f.reference} onChangeText={set('reference')} maxLength={80} testID="price-ref" />
            <DateBox label="Date" value={f.priceDate} onChange={set('priceDate')} testID="price-date" />
          </FormGrid>
          <Tabs label="This price is" options={KIND_OPTIONS} value={f.kind} onChange={set('kind')} testID="price-kind" />
        </Dialog>
      ) : null}
      {voiding ? (
        <Dialog title="Cancel This Price?" help={`${voiding.materialName ?? ''} from ${voiding.vendorName ?? ''}, ${rupees(voiding.unitPrice)}`} onClose={() => setVoiding(null)} testID="price-void"
          footer={<><Button title="Keep It" variant="outline" onPress={() => setVoiding(null)} /><Button title="Cancel Price" onPress={cancelPrice} disabled={reason.trim().length < 3} testID="price-void-confirm" /></>}>
          {formError ? <ErrorBanner message={formError} /> : null}
          <TextField label="Why?" value={reason} onChangeText={setReason} maxLength={300} testID="price-void-reason" />
        </Dialog>
      ) : null}
    </View>
  );
}
