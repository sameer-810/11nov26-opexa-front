import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { formatMoney, formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { FormGrid, Lines, List } from '../../../shared/ui/page';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { procurementApi } from '../api/procurementApi';
import type { ProcurementPo, SupplierInvoice } from '../types';
import { errorText, styles } from '../ui';
import { DateBox, isDate } from './DateBox';
import { PickBox } from './PickBox';

const r2 = (n: number) => Math.round(n * 100) / 100;

// Books a supplier invoice against this PO and its checked-in lots; the server runs the three-way match.
export function SupplierInvoiceForm({ po, onSaved, onCancel }: { po: ProcurementPo; onSaved: (inv: SupplierInvoice) => void; onCancel: () => void }) {
  const received = po.lots.filter((l) => l.receivedAt);
  const [lotIds, setLotIds] = useState<string[]>(received.map((l) => l.id));
  const [number, setNumber] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [gstin, setGstin] = useState('');
  const [other, setOther] = useState('');
  const [total, setTotal] = useState('');
  const [lines, setLines] = useState<Record<string, { qty: string; rate: string; tax: string }>>(Object.fromEntries(po.lines.map((l) => [l.id, { qty: String(l.delivery.accepted), rate: String(l.rate), tax: String(l.taxPercent) }])));
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (id: string, k: 'qty' | 'rate' | 'tax') => (v: string) => setLines((s) => ({ ...s, [id]: { ...s[id], [k]: v } }));

  const priced = useMemo(() => po.lines.map((l) => ({ poLineId: l.id, qty: parseNumber(lines[l.id].qty) ?? 0, rate: parseNumber(lines[l.id].rate) ?? 0, taxPercent: parseNumber(lines[l.id].tax) ?? 0 })).filter((l) => l.qty > 0), [lines, po.lines]);
  const taxable = r2(priced.reduce((s, l) => s + l.qty * l.rate, 0));
  const gst = r2(priced.reduce((s, l) => s + (l.qty * l.rate * l.taxPercent) / 100, 0));
  const igstMode = po.igst > 0;
  const computedTotal = r2(taxable + gst + (parseNumber(other) ?? 0));

  const save = async () => {
    if (!number.trim()) return setProblem('Enter the number on the bill');
    if (!isDate(date)) return setProblem('Choose the date on the bill');
    if (!priced.length) return setProblem('Enter the quantity billed for at least one item');
    setBusy(true); setProblem('');
    try {
      const half = r2(gst / 2);
      const inv = await procurementApi.createInvoice({
        purchaseOrderId: po.id, lotIds, number: number.trim(), invoiceDate: date, supplierGstin: gstin.trim() || undefined, lines: priced, taxable,
        ...(igstMode ? { igst: gst } : { cgst: half, sgst: r2(gst - half) }), other: parseNumber(other) ?? 0, total: parseNumber(total) ?? computedTotal,
      });
      onSaved(inv);
    } catch (e) { setProblem(errorText(e)); setBusy(false); }
  };

  return (
    <View style={styles.list} testID="sinv-form">
      {problem ? <ErrorBanner message={problem} testID="sinv-form-problem" /> : null}
      <FormGrid columns={3}>
        <TextField label="Bill Number" value={number} onChangeText={setNumber} testID="sinv-number" />
        <DateBox label="Bill Date" value={date} onChange={setDate} testID="sinv-date" />
        <TextField label="GST Number On The Bill" value={gstin} onChangeText={setGstin} autoCapitalize="characters" />
      </FormGrid>
      <Text style={styles.title}>This bill is for</Text>
      {received.length === 0 ? <Text style={styles.warn}>Nothing from this order is counted at site yet, so the bill will not match.</Text> : null}
      <View style={styles.row}>
        {received.map((l) => {
          const on = lotIds.includes(l.id);
          return <PickBox key={l.id} title={`Lot ${l.lotNo}, Challan ${l.challanNo}`} on={on} onPress={() => setLotIds((s) => (on ? s.filter((x) => x !== l.id) : [...s, l.id]))} />;
        })}
      </View>
      <List items={po.lines.map((l) => ({
        key: l.id, title: l.description, sub: `${formatNumber(l.delivery.accepted)} ${l.unit} came`,
        extra: (
          <FormGrid columns={3}>
            <TextField label={`Quantity Billed (${l.unit})`} value={lines[l.id].qty} onChangeText={set(l.id, 'qty')} keyboardType="decimal-pad" testID={`sinv-qty-${l.serialNo}`} />
            <TextField label="Rate ₹" value={lines[l.id].rate} onChangeText={set(l.id, 'rate')} keyboardType="decimal-pad" testID={`sinv-rate-${l.serialNo}`} />
            <TextField label="GST %" value={lines[l.id].tax} onChangeText={set(l.id, 'tax')} keyboardType="decimal-pad" />
          </FormGrid>
        ),
      }))} />
      <FormGrid>
        <TextField label="Other Charges ₹" value={other} onChangeText={setOther} keyboardType="decimal-pad" />
        <TextField label="Total On The Bill ₹" value={total} onChangeText={setTotal} placeholder={String(computedTotal)} keyboardType="decimal-pad" testID="sinv-total" />
      </FormGrid>
      <Lines items={[{ label: 'Before GST', value: formatMoney(taxable) }, { label: igstMode ? 'IGST' : 'CGST and SGST', value: formatMoney(gst) }, { label: 'Total from these figures', value: formatMoney(computedTotal) }]} />
      <View style={styles.end}><Button title="Cancel" variant="outline" onPress={onCancel} /><Button title="Save Bill" onPress={save} loading={busy} testID="sinv-save" /></View>
    </View>
  );
}
