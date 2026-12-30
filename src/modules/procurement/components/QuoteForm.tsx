import { useState } from 'react';
import { View } from 'react-native';
import { formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { FormGrid, Lines } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { rupees } from '../../purchaseOrder/where';
import { procurementApi } from '../api/procurementApi';
import type { Quotation, Rfq, RfqLine } from '../types';
import { errorText, styles } from '../ui';
import { DateBox, isDate } from './DateBox';
import { NumberBox } from './NumberBox';

type LineInput = { qty: string; rate: string; tax: string; disc: string };

const r2 = (n: number) => Math.round(n * 100) / 100;
// Same sum as the server: discount is an amount off the line, GST is on what is left.
const amount = (x: LineInput) => {
  const rate = parseNumber(x.rate);
  if (rate === null) return 0;
  const taxable = r2(Math.max(0, r2((parseNumber(x.qty) ?? 0) * rate) - (parseNumber(x.disc) ?? 0)));
  return r2(taxable + r2((taxable * (parseNumber(x.tax) ?? 0)) / 100));
};

// Buyer keys in a quotation received by email/phone. Same validation as the supplier portal.
// `from` prefills a revision: it is saved as a new quote, the old one is kept.
export function QuoteForm({ rfq, from, onSaved, onCancel }: { rfq: Rfq; from?: Quotation; onSaved: () => void; onCancel: () => void }) {
  const [vendorId, setVendorId] = useState(from?.vendorId ?? rfq.suppliers[0]?.vendorId ?? '');
  const [number, setNumber] = useState(from?.number ?? '');
  const [validUntil, setValidUntil] = useState(from?.validUntil?.slice(0, 10) ?? '');
  const [deliveryDays, setDeliveryDays] = useState(String(from?.deliveryDays ?? ''));
  const [freight, setFreight] = useState(from?.freight ? String(from.freight) : '');
  const [paymentTerms, setPaymentTerms] = useState(from?.paymentTerms ?? '');
  const old = (id: string) => from?.lines.find((x) => x.requisitionLineId === id);
  const [lines, setLines] = useState<Record<string, LineInput>>(() => Object.fromEntries(rfq.lines.map((l) => {
    const q = old(l.requisitionLineId);
    return [l.requisitionLineId, q ? { qty: String(q.qty), rate: String(q.rate), tax: String(q.taxPercent), disc: q.discount ? String(q.discount) : '' } : { qty: String(l.qty), rate: '', tax: '18', disc: '' }];
  })));
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const setLine = (id: string, k: keyof LineInput) => (v: string) => setLines((s) => ({ ...s, [id]: { ...s[id], [k]: v } }));

  const save = async () => {
    setProblem('');
    const priced = rfq.lines.filter((l) => parseNumber(lines[l.requisitionLineId].rate) !== null).map((l) => {
      const x = lines[l.requisitionLineId];
      const q = old(l.requisitionLineId);
      return { requisitionLineId: l.requisitionLineId, qty: parseNumber(x.qty) ?? 0, rate: parseNumber(x.rate) ?? 0, taxPercent: parseNumber(x.tax) ?? 0, discount: parseNumber(x.disc) ?? 0, ...(q ? { specification: q.specification, make: q.make, model: q.model } : {}) };
    });
    if (!number.trim()) return setProblem('Enter the quote number');
    if (!priced.length) return setProblem('Enter a rate for at least one item');
    setBusy(true);
    try {
      // Other charges and remarks have no box here, so a revision keeps them.
      await procurementApi.addQuote(rfq.id, { vendorId, number: number.trim(), lines: priced, freight: parseNumber(freight) ?? 0, deliveryDays: parseNumber(deliveryDays) ?? undefined, paymentTerms, validUntil: isDate(validUntil) ? validUntil : undefined, ...(from ? { other: from.other, remarks: from.remarks } : {}) });
      onSaved();
    } catch (e) { setProblem(errorText(e)); setBusy(false); }
  };

  const box = (l: RfqLine, k: keyof LineInput, name: string, testID?: string) => <NumberBox value={lines[l.requisitionLineId][k]} onChangeText={setLine(l.requisitionLineId, k)} accessibilityLabel={`${name} of ${l.description}`} testID={testID} />;
  const cols: Column<RfqLine>[] = [
    { key: 'item', label: 'Material / Item', width: 220, render: (l) => l.description },
    { key: 'asked', label: 'Requested Qty', width: 120, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
    { key: 'qty', label: 'Quoted Qty', width: 110, render: (l) => box(l, 'qty', 'Quoted quantity', `qf-qty-${l.serialNo}`) },
    { key: 'rate', label: 'Rate ₹', width: 120, render: (l) => box(l, 'rate', 'Rate', `qf-rate-${l.serialNo}`) },
    { key: 'disc', label: 'Discount ₹', width: 120, render: (l) => box(l, 'disc', 'Discount', `qf-disc-${l.serialNo}`) },
    { key: 'tax', label: 'GST %', width: 90, render: (l) => box(l, 'tax', 'GST percent', `qf-tax-${l.serialNo}`) },
    { key: 'amount', label: 'Amount', width: 130, align: 'right', render: (l) => rupees(amount(lines[l.requisitionLineId])), total: (rs) => rupees(r2(rs.reduce((t, l) => t + amount(lines[l.requisitionLineId]), 0))) },
  ];
  const total = r2(rfq.lines.reduce((t, l) => t + amount(lines[l.requisitionLineId]), 0) + (parseNumber(freight) ?? 0) + (from?.other ?? 0));

  return (
    <View style={styles.list} testID="quote-form">
      {problem ? <ErrorBanner message={problem} /> : null}
      <FormGrid>
        <SelectField label="Supplier" options={rfq.suppliers.filter((s) => !from || s.vendorId === from.vendorId).map((s) => ({ value: s.vendorId, label: s.vendorName ?? '' }))} value={vendorId} onChange={setVendorId} testID="qf-vendor" />
        <TextField label="Quote Number" value={number} onChangeText={setNumber} testID="qf-number" />
        <DateBox label="Price Is Good Till" value={validUntil} onChange={setValidUntil} testID="qf-valid" />
        <TextField label="Delivery (Days)" value={deliveryDays} onChangeText={setDeliveryDays} keyboardType="number-pad" />
        <TextField label="Transport ₹" value={freight} onChangeText={setFreight} keyboardType="decimal-pad" />
        <TextField label="Payment" value={paymentTerms} onChangeText={setPaymentTerms} placeholder="30 days" />
      </FormGrid>
      <DataTable columns={cols} rows={rfq.lines} keyOf={(l) => l.requisitionLineId} testID="qf-lines" serial compactBelow={0} footLabel="Total" />
      <Lines items={[{ label: from?.other ? 'Total with GST, transport and other charges' : 'Total with GST and transport', value: rupees(total), testID: 'qf-total-all' }]} />
      <View style={styles.end}><Button title="Cancel" variant="outline" onPress={onCancel} /><Button title="Save Quote" onPress={save} loading={busy} testID="qf-save" /></View>
    </View>
  );
}
