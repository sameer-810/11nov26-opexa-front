import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatMoney, formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { TextField } from '../../../shared/ui/TextField';
import { SitePicker } from '../../project/components/SitePicker';
import type { BoqItem } from '../../project/types';
import { pickAttachment } from '../../requisition/components/Attachments';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { localPurchaseApi } from '../localPurchaseApi';
import { DOC_KIND, PAYMENT_METHOD, PAYMENT_STATUS, type LocalPurchase, type LpDocKind, type PaymentMethod, type PaymentStatus } from '../types';

type Props = { projectId: string; items: BoqItem[]; onSaved: (lp: LocalPurchase, failedUploads: number) => void; onCancel: () => void };
type Doc = { picked: PickedFile; kind: LpDocKind };

const options = <T extends string>(m: Record<T, string>) => (Object.keys(m) as T[]).map((value) => ({ value, label: m[value] }));

// New local purchase: site, what (BOQ line or a material outside the BOQ), quantity and rate, the shop and its bill,
// payment, and the bill / receipt files. It goes for approval; stock is booked once approved and received.
export function LocalPurchaseForm({ projectId, items, onSaved, onCancel }: Props) {
  const [siteId, setSiteId] = useState('');
  const [kind, setKind] = useState<'boq' | 'other'>('boq');
  const [search, setSearch] = useState('');
  const [itemId, setItemId] = useState('');
  const [material, setMaterial] = useState({ name: '', unit: '' });
  const [f, setF] = useState({ itemDescription: '', qty: '', rate: '', vendorName: '', supplierContact: '', purchaseDate: todayLocal(), billNo: '', reason: '' });
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [paid, setPaid] = useState<PaymentStatus>('paid');
  const [receivedNow, setReceivedNow] = useState('yes');
  const [docs, setDocs] = useState<Doc[]>([]);
  const [docKind, setDocKind] = useState<LpDocKind>('bill');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };
  const q = search.trim().toLowerCase();
  const matches = q ? items.filter((i) => i.serialNo.toLowerCase() === q || i.description.toLowerCase().includes(q)).slice(0, 8) : [];
  const item = items.find((i) => i.id === itemId);
  const unit = kind === 'boq' ? item?.unit : material.unit.trim();
  const qty = parseNumber(f.qty);
  const rate = parseNumber(f.rate);

  const addDoc = async () => {
    const p = await pickAttachment();
    if (p) setDocs((d) => [...d, { picked: p, kind: docKind }]);
  };

  const save = async () => {
    setError('');
    const e: Record<string, string> = {};
    if (kind === 'boq' && !item) e.item = 'Choose the BOQ item';
    if (kind === 'other' && material.name.trim().length < 2) e.material = 'Enter the material name';
    if (kind === 'other' && !material.unit.trim()) e.unit = 'Enter the unit';
    if (!qty || qty <= 0) e.qty = 'Enter the quantity';
    if (rate === null || rate < 0) e.rate = 'Enter the rate';
    if (f.vendorName.trim().length < 2) e.vendorName = 'Enter the supplier / shop name';
    if (!f.billNo.trim()) e.billNo = 'Enter the bill / reference number';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.purchaseDate)) e.purchaseDate = 'Use YYYY-MM-DD';
    if (f.reason.trim().length < 3) e.reason = 'Say why it was bought locally';
    setErrors(e);
    if (Object.keys(e).length) return setError('Please fix the highlighted fields');
    setBusy(true);
    try {
      const lp = await localPurchaseApi.create(projectId, {
        ...(siteId ? { siteId } : {}), ...(kind === 'boq' ? { workOrderItemId: item!.id } : { newMaterial: { name: material.name.trim(), unit: material.unit.trim() } }),
        itemDescription: f.itemDescription.trim() || undefined, qty: qty!, rate: rate!, vendorName: f.vendorName.trim(), supplierContact: f.supplierContact.trim() || undefined,
        purchaseDate: f.purchaseDate, billNo: f.billNo.trim(), paymentMethod: method, paymentStatus: paid, reason: f.reason.trim(), receivedNow: receivedNow === 'yes',
      });
      let failed = 0;
      for (const d of docs) await localPurchaseApi.addDocument(lp.id, d.picked, d.kind).catch(() => { failed += 1; });
      onSaved(lp, failed);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(Object.fromEntries(err.details.map((d) => [d.field === 'workOrderItemId' ? 'item' : d.field, d.message])));
        setError(err.message);
      } else setError('Something went wrong');
      setBusy(false);
    }
  };

  return (
    <View style={styles.box} testID="lp-form">
      <SitePicker projectId={projectId} value={siteId} onChange={setSiteId} label="Bought for site" testID="lp-site" />
      <ChoiceChips label="What was bought?" value={kind} onChange={(v) => setKind(v as 'boq' | 'other')} options={[{ value: 'boq', label: 'A BOQ item' }, { value: 'other', label: 'Material outside the BOQ' }]} testID="lp-kind" />
      {kind === 'boq' ? (item ? (
        <View style={styles.row}>
          <Text style={styles.strong} testID="lp-item">{item.serialNo}. {item.description} ({item.unit})</Text>
          <Button title="Change" variant="ghost" onPress={() => setItemId('')} testID="lp-change-item" />
        </View>
      ) : (
        <>
          <TextField label="BOQ item (search by S.No or name)" value={search} onChangeText={setSearch} error={errors.item} testID="lp-search" />
          {matches.map((i) => (
            <Pressable key={i.id} onPress={() => { setItemId(i.id); setErrors((x) => ({ ...x, item: '' })); }} style={styles.match} testID={`lp-pick-${i.serialNo}`}>
              <Text>{i.serialNo}. {i.description} · BOQ {formatNumber(i.quantity)} {i.unit}</Text>
            </Pressable>
          ))}
        </>
      )) : (
        <View style={styles.two}>
          <View style={styles.wide}><TextField label="Material name" value={material.name} onChangeText={(v) => setMaterial((m) => ({ ...m, name: v }))} error={errors.material} placeholder="e.g. Brazing rod" testID="lp-material" /></View>
          <View style={styles.half}><TextField label="Unit" value={material.unit} onChangeText={(v) => setMaterial((m) => ({ ...m, unit: v }))} error={errors.unit} placeholder="Kg, Nos, Rmt" testID="lp-unit" /></View>
        </View>
      )}
      <TextField label="Item description (optional)" value={f.itemDescription} onChangeText={set('itemDescription')} placeholder="Size, make, grade as on the bill" testID="lp-desc" />
      <View style={styles.two}>
        <View style={styles.half}><TextField label={`Quantity${unit ? ` (${unit})` : ''}`} value={f.qty} onChangeText={set('qty')} keyboardType="decimal-pad" inputMode="decimal" error={errors.qty} testID="lp-qty" /></View>
        <View style={styles.half}><TextField label="Unit purchase rate ₹" value={f.rate} onChangeText={set('rate')} keyboardType="decimal-pad" inputMode="decimal" error={errors.rate} testID="lp-rate" /></View>
        <View style={styles.half}><Text style={styles.label}>Total</Text><Text style={styles.total} testID="lp-total">{qty && rate !== null ? formatMoney(qty * rate) : '—'}</Text></View>
      </View>
      <View style={styles.two}>
        <View style={styles.wide}><TextField label="Supplier / shop name" value={f.vendorName} onChangeText={set('vendorName')} error={errors.vendorName} testID="lp-vendor" /></View>
        <View style={styles.wide}><TextField label="Supplier contact (optional)" value={f.supplierContact} onChangeText={set('supplierContact')} placeholder="Phone, address" testID="lp-contact" /></View>
      </View>
      <View style={styles.two}>
        <View style={styles.half}><TextField label="Bill / reference no." value={f.billNo} onChangeText={set('billNo')} error={errors.billNo} testID="lp-bill" /></View>
        <View style={styles.half}><TextField label="Purchase date (YYYY-MM-DD)" value={f.purchaseDate} onChangeText={set('purchaseDate')} error={errors.purchaseDate} testID="lp-date" /></View>
      </View>
      <ChoiceChips label="Payment method" value={method} onChange={(v) => setMethod(v as PaymentMethod)} options={options(PAYMENT_METHOD)} testID="lp-method" />
      <ChoiceChips label="Payment status" value={paid} onChange={(v) => setPaid(v as PaymentStatus)} options={options(PAYMENT_STATUS)} testID="lp-paid" />
      <TextField label="Why was it bought locally?" value={f.reason} onChangeText={set('reason')} error={errors.reason} placeholder="e.g. urgent, supplier delivery late" testID="lp-reason" />
      <ChoiceChips label="Is the material at site now?" value={receivedNow} onChange={setReceivedNow} options={[{ value: 'yes', label: 'Yes, received' }, { value: 'no', label: 'Not yet' }]} testID="lp-received" />

      <View style={styles.docs} testID="lp-docs">
        <Text style={styles.strong}>Bill and receipts (PDF, JPG or PNG, up to 5 MB each)</Text>
        {docs.map((d, i) => (
          <View key={`${d.picked.name}-${i}`} style={styles.row}>
            <Text style={styles.text}>{DOC_KIND[d.kind]}: {d.picked.name}</Text>
            <Button title="Remove" variant="ghost" onPress={() => setDocs((x) => x.filter((_, j) => j !== i))} />
          </View>
        ))}
        <ChoiceChips label="Document type" value={docKind} onChange={(v) => setDocKind(v as LpDocKind)} options={options(DOC_KIND)} testID="lp-doc-kind" />
        <Button title="Attach file" variant="outline" onPress={addDoc} testID="lp-attach" style={styles.self} />
      </View>

      <Text style={styles.muted}>It goes to the project manager for approval. Stock is added to the site once it is approved and received.</Text>
      {error ? <ErrorBanner message={error} testID="lp-error" /> : null}
      <View style={styles.row}>
        <Button title="Submit for approval" onPress={save} loading={busy} testID="lp-save" />
        <Button title="Cancel" variant="ghost" onPress={onCancel} testID="lp-cancel" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
  two: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'flex-end' },
  half: { flex: 1, minWidth: 140 },
  wide: { flex: 2, minWidth: 200 },
  match: { padding: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm },
  strong: { fontSize: 15, fontWeight: '700', color: colors.text, flexShrink: 1 },
  text: { fontSize: 14, color: colors.text, flexShrink: 1 },
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted, marginBottom: 6 },
  total: { fontSize: 18, fontWeight: '800', color: colors.text, paddingVertical: 10 },
  docs: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  muted: { fontSize: 13, color: colors.textMuted },
  self: { alignSelf: 'flex-start' },
});
