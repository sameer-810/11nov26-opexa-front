import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { formatMoney, parseNumber, todayLocal } from '../../../shared/format';
import { colors } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Lines, List, Steps } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { PickBox } from '../../procurement/components/PickBox';
import { errorText, styles } from '../../procurement/ui';
import { dayMonth, rupees } from '../../purchaseOrder/where';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { AttachmentPicker } from '../../requisition/components/Attachments';
import { supplierPaymentApi, type OpenInvoice, type PaymentInput, type SupplierPaymentMode } from '../supplierPaymentApi';
import { useIsOwner } from '../../../shared/useIsOwner';

export const MODES: { value: SupplierPaymentMode; label: string }[] = [{ value: 'bank', label: 'Bank' }, { value: 'cheque', label: 'Cheque' }, { value: 'upi', label: 'UPI' }, { value: 'cash', label: 'Cash' }];
const round = (n: number) => Math.round(n * 100) / 100;

export function PayBy({ value, onChange, testID }: { value: SupplierPaymentMode; onChange: (m: SupplierPaymentMode) => void; testID: string }) {
  return (
    <View style={st.group} accessibilityRole="radiogroup" accessibilityLabel="Pay By">
      <Text style={st.label}>Pay By</Text>
      <View style={st.modes}>{MODES.map((m) => <View key={m.value} style={st.mode}><PickBox one short title={m.label} on={m.value === value} onPress={() => onChange(m.value)} testID={`${testID}-${m.value}`} /></View>)}</View>
    </View>
  );
}

type Input = { vendorId?: string; billId?: string; editId?: string; onSaved: (paymentId: string) => void };

// Paying a supplier: the approved bills with what each may be paid now (never more than what came and was accepted),
// the amount and how it is paid. What is not set against a bill is kept as an advance.
export function usePaymentForm({ vendorId: startVendor = '', billId, editId, onSaved }: Input) {
  const owner = useIsOwner();
  const [vendors, setVendors] = useState<{ id: string; name: string }[] | null>(null);
  const [vendorId, setVendorId] = useState(startVendor);
  const [bills, setBills] = useState<OpenInvoice[] | null>(null);
  const [own, setOwn] = useState<Record<string, number>>({}); // what this payment itself holds, when changing one
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState<string | null>(null); // null: the amount follows the bills
  const [tds, setTds] = useState('');
  const [mode, setMode] = useState<SupplierPaymentMode>('bank');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [remarks, setRemarks] = useState('');
  const [problem, setProblem] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState('');

  useEffect(() => { supplierPaymentApi.vendorNames().then(setVendors).catch((e: unknown) => setProblem(errorText(e))); }, []);
  useEffect(() => {
    if (!editId) return;
    supplierPaymentApi.get(editId).then((p) => {
      setVendorId(p.vendor?.id ?? '');
      setOwn(Object.fromEntries(p.allocations.map((a) => [a.supplierInvoiceId, a.amount])));
      setAlloc(Object.fromEntries(p.allocations.map((a) => [a.supplierInvoiceId, String(a.amount)])));
      setTyped(String(p.amount)); setTds(p.tds ? String(p.tds) : ''); setMode(p.mode); setReference(p.reference); setDate(p.date.slice(0, 10)); setRemarks(p.remarks); setMore(Boolean(p.reference || p.remarks));
    }).catch((e: unknown) => setProblem(errorText(e)));
  }, [editId]);
  const loadBills = useCallback(async (id: string) => {
    setBills(null);
    if (!id) return;
    try {
      const rows = await supplierPaymentApi.openInvoices(id);
      setBills(rows);
      const bill = rows.find((b) => b.id === billId);
      if (bill && bill.payableNow > 0) setAlloc({ [bill.id]: String(bill.payableNow) });
    } catch (e) { setProblem(errorText(e)); }
  }, [billId]);
  useEffect(() => { void loadBills(vendorId); }, [vendorId, loadBills]);

  const canPayNow = (i: OpenInvoice) => round(i.payableNow + (own[i.id] ?? 0));
  const rows = (bills ?? []).filter((i) => canPayNow(i) > 0 || own[i.id]);
  const tdsValue = parseNumber(tds) ?? 0;
  const allocated = round(rows.reduce((t, i) => t + (parseNumber(alloc[i.id] ?? '') ?? 0), 0));
  const amount = typed ?? (allocated ? String(round(allocated - tdsValue)) : '');
  const paid = parseNumber(amount) ?? 0;
  const advance = round(paid + tdsValue - allocated);

  const validate = (): string => {
    if (!vendorId) return 'Choose the supplier';
    if (!(paid > 0)) return 'Enter the amount to pay';
    if (tdsValue < 0) return 'TDS cannot be less than zero';
    if (!isDate(date)) return 'Choose the date of the payment';
    for (const i of rows) {
      const v = parseNumber(alloc[i.id] ?? '');
      if (v !== null && (v < 0 || v > canPayNow(i) + 0.005)) return `Bill ${i.number}: at most ${formatMoney(canPayNow(i))} can be paid now`;
    }
    if (advance < -0.005) return 'The bills add up to more than the payment and TDS';
    return '';
  };

  const save = async (submit: boolean) => {
    const bad = validate();
    if (bad) return setProblem(bad);
    const body: PaymentInput = {
      vendorId, date, mode, reference: reference.trim() || undefined, amount: paid, tds: tdsValue || undefined, remarks: remarks.trim() || undefined,
      allocations: rows.map((i) => ({ supplierInvoiceId: i.id, amount: parseNumber(alloc[i.id] ?? '') ?? 0 })).filter((a) => a.amount > 0),
    };
    setBusy(submit ? 'submit' : 'save'); setProblem('');
    try {
      const p = editId ? await supplierPaymentApi.update(editId, body) : await supplierPaymentApi.create(body);
      // Files go up once the payment exists; one that fails can be added again from the payment page.
      for (const f of files) await supplierPaymentApi.addAttachment(p.id, f).catch(() => null);
      if (submit) await supplierPaymentApi.submit(p.id);
      onSaved(p.id);
    } catch (e) { setProblem(errorText(e)); } finally { setBusy(''); }
  };

  const name = vendors?.find((v) => v.id === vendorId)?.name;
  const billRow = (i: OpenInvoice) => {
    const elsewhere = i.inProcess - (own[i.id] ?? 0);
    return {
      key: i.id, title: i.number, testID: `spay-inv-${i.number}`, on: (parseNumber(alloc[i.id] ?? '') ?? 0) > 0, right: rupees(i.outstanding),
      sub: [i.daysOverdue > 0 ? `${i.daysOverdue} days late` : `Due ${dayMonth(i.dueDate)}`, `can pay now ${rupees(canPayNow(i))}`, elsewhere > 0 ? `${rupees(elsewhere)} in other payments` : ''].filter(Boolean).join(', '),
      extra: (
        <>
          {i.heldForShortDelivery > 0 ? <Text style={styles.warn} testID={`spay-held-${i.number}`}>{rupees(i.heldForShortDelivery)} held: billed for quantity not received or accepted</Text> : null}
          <View style={st.pay}>
            <View style={st.mode}><TextField label="Pay For This Bill ₹" value={alloc[i.id] ?? ''} onChangeText={(v) => setAlloc((a) => ({ ...a, [i.id]: v }))} keyboardType="decimal-pad" testID={`spay-alloc-${i.number}`} /></View>
            <Button title="Full" variant="outline" onPress={() => setAlloc((a) => ({ ...a, [i.id]: String(canPayNow(i)) }))} testID={`spay-full-${i.number}`} />
          </View>
        </>
      ),
    };
  };

  const fields = (
    <View style={styles.list}>
      {problem ? <ErrorBanner message={problem} testID="spay-problem" /> : null}
      {startVendor || editId ? null : vendors ? <SelectField label="Supplier" value={vendorId} onChange={(v) => { setVendorId(v); setAlloc({}); }} placeholder="Choose a supplier" options={vendors.map((v) => ({ value: v.id, label: v.name }))} testID="spay-vendor" /> : <ActivityIndicator />}
      {vendorId && !bills ? <ActivityIndicator /> : null}
      {bills ? <List items={rows.map(billRow)} empty="No approved bill to pay. The full amount will be kept as an advance." testID="spay-bills" /> : null}
      <TextField label="Amount ₹" value={amount} onChangeText={setTyped} keyboardType="decimal-pad" testID="spay-amount" />
      <TextField label="TDS To Cut ₹" value={tds} onChangeText={setTds} placeholder="0" keyboardType="decimal-pad" testID="spay-tds" />
      <PayBy value={mode} onChange={setMode} testID="spay-mode" />
      <DateBox label="Date" value={date} onChange={setDate} testID="spay-date" />
      {more ? (
        <>
          <TextField label={mode === 'cash' ? 'Number (Optional)' : mode === 'cheque' ? 'Cheque Number' : 'Payment Number'} value={reference} onChangeText={setReference} placeholder="Can be added when paid" maxLength={80} testID="spay-reference" />
          <TextField label="Note (Optional)" value={remarks} onChangeText={setRemarks} maxLength={1000} testID="spay-remarks" />
          <AttachmentPicker picked={files} onPick={setFiles} />
        </>
      ) : <Button title="Add Number, Note Or Photo" variant="outline" onPress={() => setMore(true)} testID="spay-more" />}
      {tdsValue || advance ? <Lines items={[{ label: 'Bills', value: rupees(allocated) }, { label: 'Pay now with TDS', value: rupees(round(paid + tdsValue)) }]} testID="spay-summary" /> : null}
      {advance > 0.005 ? <Text style={styles.warn} testID="spay-advance">{rupees(advance)} will be an advance, to set against bills later</Text> : null}
      <Steps items={owner ? [{ state: 'now', label: 'You Approve' }, { state: 'later', label: 'Paid' }] : [{ state: 'now', label: 'You Send' }, { state: 'later', label: 'Approval', sub: 'Goes to all levels above' }, { state: 'later', label: 'Paid' }]} />
      {/* Said again near the buttons: on a long form the line at the top is out of view. */}
      {problem ? <ErrorBanner message={problem} testID="spay-problem-bottom" /> : null}
    </View>
  );
  const buttons = (
    <>
      <Button title="Save For Later" variant="outline" onPress={() => void save(false)} loading={busy === 'save'} style={st.button} testID="spay-save" />
      <Button title={owner ? 'Approve' : 'Send For Approval'} onPress={() => void save(true)} loading={busy === 'submit'} style={st.button} testID="spay-submit" />
    </>
  );
  return { name, fields, buttons };
}

const st = StyleSheet.create({
  group: { gap: 6 },
  label: { fontSize: 15, fontWeight: '500', color: colors.textMuted },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  mode: { flexGrow: 1, flexBasis: 68 },
  pay: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  button: { flexGrow: 1 },
});
