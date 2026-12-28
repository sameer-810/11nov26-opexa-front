import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { kvStore } from '../../../shared/offline/kvStore';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { Panel, Split, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors } from '../../../shared/designSystem';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { NumberBox } from '../../procurement/components/NumberBox';
import { Done } from '../../procurement/ui';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import type { Requisition, RequisitionLine } from '../../requisition/types';
import { supplierPriceApi } from '../../supplierPrice/supplierPriceApi';
import { vendorApi } from '../../vendor/api/vendorApi';
import { VendorForm } from '../../vendor/VendorForm';
import type { Vendor } from '../../vendor/types';
import { purchaseOrderApi } from '../api/purchaseOrderApi';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { Warehouse } from '../../inventory/types';
import { plural, rupees } from '../where';

type Props = NativeStackScreenProps<RootStackParamList, 'NewPurchaseOrder'>;
const EMPTY = { vendorId: '', custodyId: '', expectedDate: '', paymentTerms: '', deliveryAddress: '', notes: '' };
type Draft = { form: typeof EMPTY; qtys: Record<string, string>; rates: Record<string, string> };

export function NewPurchaseOrderScreen({ navigation, route }: Props) {
  const { requisitionId } = route.params;
  const { user } = useAuth();
  const draftKey = `opexa:order-draft:${user?.id ?? ''}:${requisitionId}`;
  const wide = useWide(1000);
  // Enter moves through the quantity boxes, row after row (it only moves the cursor).
  const nav = useEnterNav();
  const [req, setReq] = useState<Requisition | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [addingVendor, setAddingVendor] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [rates, setRates] = useState<Record<string, string>>({});
  const [lowest, setLowest] = useState<Record<string, number>>({});
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    Promise.all([requisitionApi.get(requisitionId), vendorApi.list(), kvStore.get(draftKey)])
      .then(([r, v, saved]) => {
        setReq(r);
        setVendors(v.filter((x) => x.isActive));
        // Start with everything still to order.
        setQtys(Object.fromEntries(r.lines.filter((l) => (l.toOrder ?? 0) > 0).map((l) => [l.id, String(l.toOrder)])));
        setForm((f) => ({ ...f, expectedDate: r.neededBy?.slice(0, 10) ?? '', deliveryAddress: r.deliveryAddress ?? '' }));
        if (!saved) return;
        const d = JSON.parse(saved) as Draft;
        setForm({ ...EMPTY, ...d.form }); setQtys((q) => ({ ...q, ...d.qtys })); setRates(d.rates);
        setMessage('This is the order you saved for later.');
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load'));
    // The lowest known price of each item is a help only; the page works without it.
    supplierPriceApi.compare({ requisitionId }).then((c) => setLowest(Object.fromEntries(c.materials.flatMap((m) => (m.requisitionLineId && m.cheapest ? [[m.requisitionLineId, m.cheapest.price]] : []))))).catch(() => undefined);
    // Store that keeps direct-to-site deliveries on its books (Q14); without store access the order keeps the Central Store.
    inventoryApi.warehouses().then((w) => setWarehouses(w.filter((x) => x.isActive))).catch(() => setWarehouses([]));
  }, [requisitionId, draftKey]);

  const back = () => navigation.navigate('RequisitionDetail', { id: requisitionId });
  if (!req) return <AppScreen title="New Order" onBack={back}>{error ? <ErrorBanner message={error} /> : <ActivityIndicator />}</AppScreen>;

  const open = req.lines.filter((l) => (l.toOrder ?? 0) > 0);
  const inStore = req.lines.filter((l) => !(l.toOrder ?? 0) && ((l as { fromStock?: number }).fromStock ?? 0) > 0).length;
  const chosen = open.map((l) => ({ l, qty: parseNumber(qtys[l.id] ?? '') ?? 0, rate: parseNumber(rates[l.id] ?? '') })).filter((x) => x.qty > 0);
  const amountOf = (l: RequisitionLine) => (parseNumber(qtys[l.id] ?? '') ?? 0) * (parseNumber(rates[l.id] ?? '') ?? 0);
  const total = open.reduce((s, l) => s + amountOf(l), 0);

  const submit = async () => {
    setError('');
    setLineErrors({});
    if (!form.vendorId) return setError('Choose a supplier');
    if (!chosen.length) return setError('Enter a quantity for at least one item');
    if (form.expectedDate && !isDate(form.expectedDate)) return setError('Choose the date the material is needed by');
    const tooMuch = chosen.filter((x) => x.qty > (x.l.toOrder ?? 0));
    if (tooMuch.length) {
      setLineErrors(Object.fromEntries(tooMuch.map((x) => [x.l.id, `Only ${formatNumber(x.l.toOrder ?? 0)} left to order`])));
      return setError('Some quantities are more than what is left to order');
    }
    setBusy(true);
    try {
      const po = await purchaseOrderApi.create({
        requisitionId,
        vendorId: form.vendorId,
        lines: chosen.map((x) => ({ requisitionLineId: x.l.id, qty: x.qty, ...(x.rate !== null ? { rate: x.rate } : {}) })),
        notes: form.notes.trim() || undefined,
        expectedDate: form.expectedDate || undefined,
        paymentTerms: form.paymentTerms.trim() || undefined,
        deliveryAddress: form.deliveryAddress.trim() || undefined,
        ...(form.custodyId ? { custodyWarehouseId: form.custodyId } : {}),
      });
      void kvStore.remove(draftKey);
      navigation.replace('PurchaseOrderDetail', { id: po.id });
    } catch (e) {
      if (e instanceof ApiError) {
        setLineErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
        setError(e.message);
      } else setError('Something went wrong');
      setBusy(false);
    }
  };
  const saveForLater = async () => {
    await kvStore.set(draftKey, JSON.stringify({ form, qtys, rates } satisfies Draft));
    setMessage('Saved on this device. Open New Order for this request again to go on.');
  };

  const at = (l: RequisitionLine) => open.indexOf(l);
  const qtyBox = (l: RequisitionLine) => <NumberBox {...nav.cell(at(l), 0)} value={qtys[l.id] ?? ''} onChangeText={(v) => setQtys((q) => ({ ...q, [l.id]: v }))} accessibilityLabel={`Quantity to order for ${l.serialNo}. ${l.description}, in ${l.unit}`} testID={`po-qty-${l.serialNo}`} />;
  const rateBox = (l: RequisitionLine) => <NumberBox {...nav.cell(at(l), 1)} value={rates[l.id] ?? ''} onChangeText={(v) => setRates((r) => ({ ...r, [l.id]: v }))} placeholder="Rate" accessibilityLabel={`Rate in rupees for ${l.serialNo}. ${l.description}`} testID={`po-rate-${l.serialNo}`} />;
  const problem = (l: RequisitionLine) => (lineErrors[l.id] ? <Text style={st.bad}>{lineErrors[l.id]}</Text> : null);
  const cols: Column<RequisitionLine>[] = [
    { key: 'item', label: 'Item', width: 220, render: (l) => <View testID={`po-item-${l.serialNo}`}><Text style={st.b}>{l.description}</Text><Text style={st.small}>{formatNumber(l.toOrder ?? 0)} {l.unit} left to order</Text>{problem(l)}</View> },
    { key: 'qty', label: 'Qty', width: 110, align: 'right', render: qtyBox },
    { key: 'low', label: 'Lowest Price', width: 118, align: 'right', render: (l) => (lowest[l.id] === undefined ? '' : rupees(lowest[l.id])) },
    { key: 'rate', label: 'Rate', width: 112, align: 'right', render: rateBox },
    { key: 'amount', label: 'Amount', width: 112, align: 'right', render: (l) => (amountOf(l) ? rupees(amountOf(l)) : ''), total: () => rupees(total) },
  ];
  const buttons = (
    <>
      <Button title="Save For Later" variant="outline" onPress={() => void saveForLater()} style={wide ? undefined : st.grow} testID="po-later" />
      <Button title="Send Order" onPress={submit} loading={busy} style={wide ? undefined : st.grow} testID="po-submit" />
    </>
  );

  return (
    <AppScreen title={`New Order For ${req.number}`} onBack={back} right={wide ? buttons : null} footer={wide ? null : buttons} testID="new-po-screen">
      {error ? <ErrorBanner message={error} testID="po-error" /> : null}
      {message ? <Done message={message} testID="po-message" /> : null}
      <Split
        main={(
          <>
            <DataTable columns={cols} rows={open} keyOf={(l) => l.id} testID="po-lines" empty="Everything on this request is already ordered." footLabel="Total Before GST"
              phoneRow={(l) => ({
                title: l.description, sub: [`${formatNumber(l.toOrder ?? 0)} ${l.unit} left to order`, lowest[l.id] === undefined ? '' : `lowest ${rupees(lowest[l.id])}`].filter(Boolean).join(', '), right: amountOf(l) ? rupees(amountOf(l)) : undefined,
                extra: <View testID={`po-item-${l.serialNo}`}><View style={st.boxes}><View style={st.grow}><Text style={st.small}>Qty ({l.unit})</Text>{qtyBox(l)}</View><View style={st.grow}><Text style={st.small}>Rate ₹</Text>{rateBox(l)}</View></View>{problem(l)}</View>,
              })} />
            {inStore ? <Text style={st.small}>{plural(inStore, 'item comes', 'items come')} from the main store, so {inStore === 1 ? 'it is' : 'they are'} not in this order.</Text> : null}
          </>
        )}
        side={(
          <Panel title={req.projectName ?? 'This Order'}>
            <SelectField label="Supplier" testID="po-vendor" value={form.vendorId} onChange={set('vendorId')} placeholder={vendors.length ? 'Choose a supplier' : 'No suppliers yet'} options={vendors.map((v) => ({ value: v.id, label: v.name, hint: v.phone ?? undefined }))} />
            <Button title="+ Add Supplier" variant="ghost" onPress={() => setAddingVendor(true)} testID="po-add-vendor" style={st.left} />
            <TextField label="Deliver To" value={form.deliveryAddress} onChangeText={set('deliveryAddress')} placeholder={req.projectName ?? 'Site address'} maxLength={300} testID="po-deliver" />
            {warehouses.length > 1 ? (
              <SelectField label="Store That Keeps The Record" testID="po-custody" value={form.custodyId || warehouses.find((w) => w.isCentral)?.id || ''} onChange={(v) => set('custodyId')(warehouses.find((w) => w.id === v)?.isCentral ? '' : v)}
                options={warehouses.map((w) => ({ value: w.id, label: w.label }))} />
            ) : null}
            <DateBox label="Needed By" value={form.expectedDate} onChange={set('expectedDate')} minDate={todayLocal()} testID="po-needed" />
            <TextField label="Payment" value={form.paymentTerms} onChangeText={set('paymentTerms')} placeholder={vendors.find((v) => v.id === form.vendorId)?.paymentTerms ?? '30 days after delivery'} maxLength={300} testID="po-payment" />
            <TextField label="Note (Optional)" value={form.notes} onChangeText={set('notes')} multiline maxLength={500} testID="po-notes" />
          </Panel>
        )}
      />
      {addingVendor ? (
        <Dialog title="Add Supplier" width={860} onClose={() => setAddingVendor(false)}>
          <VendorForm onCancel={() => setAddingVendor(false)} onSaved={(v) => { setVendors((x) => [...x, v]); set('vendorId')(v.id); setAddingVendor(false); }} />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const st = StyleSheet.create({
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  bad: { color: colors.danger, fontSize: 14, fontWeight: '600' },
  boxes: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  left: { alignSelf: 'flex-start' },
});
