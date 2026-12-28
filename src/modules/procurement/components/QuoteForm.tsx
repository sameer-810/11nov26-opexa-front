import { useState } from 'react';
import { View } from 'react-native';
import { formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { FormGrid, List } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { procurementApi } from '../api/procurementApi';
import type { Rfq } from '../types';
import { errorText, styles } from '../ui';
import { DateBox, isDate } from './DateBox';

type LineInput = { qty: string; rate: string; tax: string; disc: string };

// Buyer keys in a quotation received by email/phone. Same validation as the supplier portal.
export function QuoteForm({ rfq, onSaved, onCancel }: { rfq: Rfq; onSaved: () => void; onCancel: () => void }) {
  const [vendorId, setVendorId] = useState(rfq.suppliers[0]?.vendorId ?? '');
  const [number, setNumber] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [deliveryDays, setDeliveryDays] = useState('');
  const [freight, setFreight] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [lines, setLines] = useState<Record<string, LineInput>>(Object.fromEntries(rfq.lines.map((l) => [l.requisitionLineId, { qty: String(l.qty), rate: '', tax: '18', disc: '' }])));
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const setLine = (id: string, k: keyof LineInput) => (v: string) => setLines((s) => ({ ...s, [id]: { ...s[id], [k]: v } }));

  const save = async () => {
    setProblem('');
    const priced = rfq.lines.filter((l) => parseNumber(lines[l.requisitionLineId].rate) !== null).map((l) => {
      const x = lines[l.requisitionLineId];
      return { requisitionLineId: l.requisitionLineId, qty: parseNumber(x.qty) ?? 0, rate: parseNumber(x.rate) ?? 0, taxPercent: parseNumber(x.tax) ?? 0, discount: parseNumber(x.disc) ?? 0 };
    });
    if (!number.trim()) return setProblem('Enter the quote number');
    if (!priced.length) return setProblem('Enter a rate for at least one item');
    setBusy(true);
    try {
      await procurementApi.addQuote(rfq.id, { vendorId, number: number.trim(), lines: priced, freight: parseNumber(freight) ?? 0, deliveryDays: parseNumber(deliveryDays) ?? undefined, paymentTerms, validUntil: isDate(validUntil) ? validUntil : undefined });
      onSaved();
    } catch (e) { setProblem(errorText(e)); setBusy(false); }
  };

  return (
    <View style={styles.list} testID="quote-form">
      {problem ? <ErrorBanner message={problem} /> : null}
      <FormGrid>
        <SelectField label="Supplier" options={rfq.suppliers.map((s) => ({ value: s.vendorId, label: s.vendorName ?? '' }))} value={vendorId} onChange={setVendorId} testID="qf-vendor" />
        <TextField label="Quote Number" value={number} onChangeText={setNumber} testID="qf-number" />
        <DateBox label="Price Is Good Till" value={validUntil} onChange={setValidUntil} testID="qf-valid" />
        <TextField label="Delivery (Days)" value={deliveryDays} onChangeText={setDeliveryDays} keyboardType="number-pad" />
        <TextField label="Transport ₹" value={freight} onChangeText={setFreight} keyboardType="decimal-pad" />
        <TextField label="Payment" value={paymentTerms} onChangeText={setPaymentTerms} placeholder="30 days" />
      </FormGrid>
      <List items={rfq.lines.map((l) => {
        const box = (k: keyof LineInput, name: string, testID?: string) => <TextField label={name} value={lines[l.requisitionLineId][k]} onChangeText={setLine(l.requisitionLineId, k)} keyboardType="decimal-pad" testID={testID} />;
        return {
          key: l.requisitionLineId, title: l.description, sub: `${formatNumber(l.qty)} ${l.unit}`,
          extra: <FormGrid columns={4}>{box('qty', 'Quantity')}{box('rate', 'Rate ₹', `qf-rate-${l.serialNo}`)}{box('disc', 'Discount ₹')}{box('tax', 'GST %')}</FormGrid>,
        };
      })} />
      <View style={styles.end}><Button title="Cancel" variant="outline" onPress={onCancel} /><Button title="Save Quote" onPress={save} loading={busy} testID="qf-save" /></View>
    </View>
  );
}
