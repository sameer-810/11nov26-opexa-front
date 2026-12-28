import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius } from '../../../shared/designSystem';
import { formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Icon } from '../../../shared/ui/Icon';
import { FormGrid, List, WideField } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { UnitField } from '../../../shared/ui/UnitField';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { PickBox } from '../../procurement/components/PickBox';
import { styles } from '../../procurement/ui';
import type { BoqItem } from '../../project/types';
import { rupees } from '../../purchaseOrder/where';
import { pickAttachment } from '../../requisition/components/Attachments';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { localPurchaseApi } from '../localPurchaseApi';
import { DOC_KIND, PAYMENT_METHOD, PAYMENT_STATUS, type LocalPurchase, type LpDocKind, type PaymentMethod, type PaymentStatus } from '../types';

type Props = { projectId: string; items: BoqItem[]; onSaved: (lp: LocalPurchase, failedUploads: number) => void };
const options = <T extends string>(m: Record<T, string>) => (Object.keys(m) as T[]).map((value) => ({ value, label: m[value] }));
const REASONS = { urgent: 'Urgent', late: 'Late', other: 'Other' };
const REASON_TEXT = { urgent: 'Urgent, the work could not wait.', late: 'The supplier was late.' };
type Reason = keyof typeof REASONS;

function Boxes<T extends string>({ label, map, value, onChange, error, testID }: { label: string; map: Record<T, string>; value: T | ''; onChange: (v: T) => void; error?: string; testID: string }) {
  return (
    <View style={st.group} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={st.label}>{label}</Text>
      <View style={st.boxes}>{options(map).map((o) => <View key={o.value} style={st.box}><PickBox one short title={o.label} on={o.value === value} onPress={() => onChange(o.value)} testID={`${testID}-${o.value}`} /></View>)}</View>
      {error ? <Text style={styles.danger} testID={`${testID}-error`}>{error}</Text> : null}
    </View>
  );
}

// Something bought from a nearby shop: the bill photo, what, how much, what was paid and why.
// It goes for approval; the stock is added once it is approved and at site.
export function useLpForm({ projectId, items, onSaved }: Props) {
  const [f, setF] = useState({ what: '', itemId: '', unit: '', itemDescription: '', qty: '', total: '', vendorName: '', supplierContact: '', purchaseDate: todayLocal(), billNo: '', reason: '' });
  const [why, setWhy] = useState<Reason | ''>('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [paid, setPaid] = useState<PaymentStatus>('paid');
  const [atSite, setAtSite] = useState<'yes' | 'no'>('yes');
  const [docs, setDocs] = useState<{ picked: PickedFile; kind: LpDocKind }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };

  const q = f.what.trim().toLowerCase();
  const item = items.find((i) => i.id === f.itemId);
  const matches = q && !item ? items.filter((i) => i.serialNo.toLowerCase() === q || i.description.toLowerCase().includes(q)).slice(0, 6) : [];
  const unit = item?.unit ?? f.unit.trim();
  const qty = parseNumber(f.qty);
  const total = parseNumber(f.total);
  const rate = qty && total !== null ? total / qty : null;
  const reason = why === 'other' ? f.reason.trim() : why ? REASON_TEXT[why] : '';

  const addPhoto = async () => {
    const picked = await pickAttachment();
    if (picked) setDocs((d) => [...d, { picked, kind: 'bill' }]);
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!item && f.what.trim().length < 2) e.what = 'Write what you bought';
    if (!item && !f.unit.trim()) e.unit = 'Choose the unit';
    if (!qty || qty <= 0) e.qty = 'Enter the quantity';
    if (total === null || total < 0) e.total = 'Enter the total paid';
    if (f.vendorName.trim().length < 2) e.vendorName = 'Enter the name of the shop';
    if (!f.billNo.trim()) e.billNo = 'Enter the bill number';
    if (!isDate(f.purchaseDate)) e.purchaseDate = 'Choose the date';
    if (reason.length < 3) e.reason = 'Say why it was bought from a shop';
    setErrors(e);
    if (Object.keys(e).length) return setError('Please fill the boxes marked in red');
    setBusy(true); setError('');
    try {
      const lp = await localPurchaseApi.create(projectId, {
        ...(item ? { workOrderItemId: item.id } : { newMaterial: { name: f.what.trim(), unit: f.unit.trim() } }),
        itemDescription: f.itemDescription.trim() || undefined, qty: qty as number, rate: rate as number, vendorName: f.vendorName.trim(), supplierContact: f.supplierContact.trim() || undefined,
        purchaseDate: f.purchaseDate, billNo: f.billNo.trim(), paymentMethod: method, paymentStatus: paid, reason, receivedNow: atSite === 'yes',
      });
      let failed = 0;
      for (const d of docs) await localPurchaseApi.addDocument(lp.id, d.picked, d.kind).catch(() => { failed += 1; });
      onSaved(lp, failed);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(Object.fromEntries(err.details.map((d) => [({ workOrderItemId: 'what', 'newMaterial.name': 'what', 'newMaterial.unit': 'unit', rate: 'total' } as Record<string, string>)[d.field] ?? d.field, d.message])));
        setError(err.message);
      } else setError('Something went wrong');
      setBusy(false);
    }
  };

  const fields = (
    <View style={styles.list} testID="lp-form">
      <Pressable onPress={() => void addPhoto()} accessibilityRole="button" accessibilityLabel="Photo of the bill" style={st.photo} testID="lp-attach">
        <Icon name="camera" size={30} color={colors.text} /><Text style={styles.title}>{docs.length ? 'Add One More' : 'Photo Of The Bill'}</Text>
      </Pressable>
      {docs.length ? (
        <List testID="lp-docs" items={docs.map((d, i) => ({
          key: `${d.picked.name}-${i}`, title: d.picked.name, right: <Button title="Remove" variant="ghost" onPress={() => setDocs((x) => x.filter((_, j) => j !== i))} />,
          extra: <SelectField label="What Is It" value={d.kind} options={options(DOC_KIND)} onChange={(v) => setDocs((x) => x.map((y, j) => (j === i ? { ...y, kind: v as LpDocKind } : y)))} testID={`lp-doc-kind-${i}`} />,
        }))} />
      ) : null}
      <FormGrid>
        <WideField>
          <View style={styles.list}>
            <TextField label="What Did You Buy" value={item ? item.description : f.what} onChangeText={(v) => { set('what')(v); set('itemId')(''); }} error={errors.what} placeholder="Name of the item" testID="lp-search" />
            {matches.length ? <List items={matches.map((i) => ({ key: i.id, title: i.description, sub: `S.No ${i.serialNo}, BOQ ${formatNumber(i.quantity)} ${i.unit}`, onPress: () => { set('itemId')(i.id); setErrors((e) => ({ ...e, what: '' })); }, testID: `lp-pick-${i.serialNo}` }))} /> : null}
            {item ? <Text style={styles.muted} testID="lp-item">From the BOQ, S.No {item.serialNo}</Text> : q ? <Text style={styles.muted}>{matches.length ? 'Press it if it is one of these BOQ items.' : 'This is not in the BOQ. It will be added as an extra item.'}</Text> : null}
          </View>
        </WideField>
        <TextField label={`Quantity${item ? ` (${item.unit})` : ''}`} value={f.qty} onChangeText={set('qty')} keyboardType="decimal-pad" inputMode="decimal" error={errors.qty} testID="lp-qty" />
        {item ? null : <UnitField label="Unit" value={f.unit} onChangeText={set('unit')} error={errors.unit} placeholder="Kg, Nos, Rmt" testID="lp-unit" />}
        <View>
          <TextField label="Total Paid ₹" value={f.total} onChangeText={set('total')} keyboardType="decimal-pad" inputMode="decimal" error={errors.total} testID="lp-total" />
          {rate !== null ? <Text style={styles.muted} testID="lp-rate">{rupees(rate)} for one {unit || 'piece'}</Text> : null}
        </View>
        <TextField label="Shop" value={f.vendorName} onChangeText={set('vendorName')} error={errors.vendorName} testID="lp-vendor" />
        <WideField>
          <View style={styles.list}>
            <Boxes label="Why Not From Purchase" map={REASONS} value={why} onChange={(v) => { setWhy(v); setErrors((e) => ({ ...e, reason: '' })); }} error={errors.reason} testID="lp-reason" />
            {why === 'other' ? <TextField label="Write Why" value={f.reason} onChangeText={set('reason')} maxLength={300} testID="lp-reason" /> : null}
          </View>
        </WideField>
        <TextField label="Bill Number" value={f.billNo} onChangeText={set('billNo')} error={errors.billNo} testID="lp-bill" />
        <DateBox label="Date" value={f.purchaseDate} onChange={set('purchaseDate')} error={errors.purchaseDate} testID="lp-date" />
        <SelectField label="Paid By" value={method} onChange={(v) => setMethod(v as PaymentMethod)} options={options(PAYMENT_METHOD)} testID="lp-method" />
        <SelectField label="Is It Paid" value={paid} onChange={(v) => setPaid(v as PaymentStatus)} options={options(PAYMENT_STATUS)} testID="lp-paid" />
        <TextField label="Shop Phone (Optional)" value={f.supplierContact} onChangeText={set('supplierContact')} testID="lp-contact" />
        <TextField label="Size Or Make (Optional)" value={f.itemDescription} onChangeText={set('itemDescription')} placeholder="As written on the bill" testID="lp-desc" />
        <WideField><Boxes label="Is It At Site Now" map={{ yes: 'Yes', no: 'Not Yet' }} value={atSite} onChange={setAtSite} testID="lp-received" /></WideField>
      </FormGrid>
      {error ? <ErrorBanner message={error} testID="lp-error" /> : null}
    </View>
  );
  return { fields, save, busy };
}

const st = StyleSheet.create({
  photo: { alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 112, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong, borderRadius: radius.lg, backgroundColor: colors.surface },
  group: { gap: 6 },
  label: { fontSize: 15, fontWeight: '500', color: colors.textMuted },
  boxes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  box: { flexGrow: 1, flexBasis: 90 },
});
