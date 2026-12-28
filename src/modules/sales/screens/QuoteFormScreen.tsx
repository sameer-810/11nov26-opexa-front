import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { brandFile } from '../../../shared/brand';
import { colors } from '../../../shared/designSystem';
import { parseNumber, todayLocal } from '../../../shared/format';
import { downloadCsv } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Lines, Panel, Row, Split, Steps, useWide, WideField } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { errText } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { openPrint } from '../../invoice/invoiceApi';
import { rupees } from '../../invoice/money';
import { dateIn } from '../../requisition/simple/simpleLines';
import { leadSteps } from '../components/leadSteps';
import { amountOf, blankRow, QuoteLines, type QuoteRow } from '../components/QuoteLines';
import { quoteTotals, salesApi, type Lead } from '../salesApi';

type Props = NativeStackScreenProps<RootStackParamList, 'QuoteForm'>;
const used = (r: QuoteRow) => r.description.trim() || r.qty.trim() || r.rate.trim();

// The price list for a client. A new one starts from the last quotation, and one saved for later is opened again.
export function QuoteFormScreen({ navigation, route }: Props) {
  const { leadId, quoteId } = route.params;
  const phone = !useWide(600);
  const [lead, setLead] = useState<Lead | null>(null);
  const [id, setId] = useState(quoteId); // the draft this page writes to, once there is one
  const [rows, setRows] = useState<QuoteRow[]>([blankRow()]);
  const [f, setF] = useState({ subject: '', quoteDate: todayLocal(), validTill: dateIn(30), gstRate: '18', discount: '', terms: '' });
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const l = await salesApi.lead(leadId);
      const draft = l.quotes?.find((q) => (quoteId ? q.id === quoteId : q.status === 'draft'));
      const from = draft ?? l.quotes?.[0];
      if (from) {
        setRows(from.lines.map((x) => ({ description: x.description, unit: x.unit, qty: String(x.qty), rate: String(x.rate) })));
        setF((x) => ({ ...x, subject: from.subject, gstRate: String(from.gstRate), discount: from.discount ? String(from.discount) : '', terms: from.terms, ...(draft ? { quoteDate: from.quoteDate, validTill: from.validTill ?? '' } : {}) }));
      }
      setId(draft?.id);
      setLead(l);
    } catch (e) { setLoadError(errText(e)); }
  }, [leadId, quoteId]);
  useEffect(() => { void load(); }, [load]);

  const discount = parseNumber(f.discount || '0');
  const t = quoteTotals(rows.map((r) => ({ description: '', unit: '', qty: parseNumber(r.qty) ?? 0, rate: parseNumber(r.rate) ?? 0 })), discount ?? 0, Number(f.gstRate));

  // Saves the draft, then does what the button says.
  const save = async (key: string, after: (savedId: string) => unknown) => {
    setError('');
    const filled = rows.filter(used);
    const bad = filled.find((r) => parseNumber(r.qty) === null || parseNumber(r.rate || '0') === null);
    if (bad) return setError(`Check the quantity and rate of ${bad.description || 'an item'}`);
    if (discount === null) return setError('The discount must be a number');
    setBusy(key);
    try {
      const body = { quoteDate: f.quoteDate, validTill: f.validTill.trim() || undefined, subject: f.subject.trim() || undefined, lines: filled.map((r) => ({ description: r.description.trim(), unit: r.unit.trim(), qty: parseNumber(r.qty) ?? 0, rate: parseNumber(r.rate) ?? 0 })), gstRate: Number(f.gstRate), discount, terms: f.terms.trim() || undefined };
      const q = id ? await salesApi.updateQuote(id, body) : await salesApi.createQuote(leadId, body);
      setId(q.id);
      await after(q.id);
    } catch (e) {
      setError(e instanceof ApiError ? [e.message, ...e.details.map((d) => d.message)].join('. ') : errText(e));
    } finally { setBusy(''); }
  };
  const back = () => navigation.navigate('LeadDetail', { id: leadId });
  if (!lead) return <AppScreen title="Quotation" onBack={back}>{loadError ? <ErrorState message={loadError} onRetry={load} /> : <ActivityIndicator />}</AppScreen>;

  const excel = () => {
    if (!downloadCsv(brandFile(`quotation-${lead.number}.csv`), { title: `Quotation For ${lead.clientName}`, head: ['Item', 'Unit', 'Qty', 'Rate', 'Amount'], rows: [...rows.filter(used).map((r) => [r.description, r.unit, parseNumber(r.qty) ?? '', parseNumber(r.rate) ?? '', amountOf(r)]), ['Before GST', '', '', '', t.taxable], [`GST ${f.gstRate}%`, '', '', '', t.gst], ['Total', '', '', '', t.total]] })) setError('Open this on the web to download the Excel file.');
  };
  const flex = phone ? styles.flex : undefined;
  const files = <><Button title="Excel" icon="download" variant="outline" onPress={excel} testID="qf-excel" /><Button title="PDF" icon="download" variant="outline" onPress={() => void save('pdf', async (x) => openPrint((await salesApi.printLink(x)).url))} loading={busy === 'pdf'} disabled={Boolean(busy)} testID="qf-pdf" /></>;
  const later = <Button title="Save For Later" variant="outline" onPress={() => void save('save', back)} loading={busy === 'save'} disabled={Boolean(busy)} testID="qf-save" style={flex} />;
  const send = <Button title="Send To Client" onPress={() => void save('send', async (x) => { await salesApi.send(x); back(); })} loading={busy === 'send'} disabled={Boolean(busy)} testID="qf-send" style={flex} />;

  return (
    <AppScreen title={`Quotation For ${lead.clientName}`} onBack={back} right={phone ? undefined : <>{files}{later}{send}</>} footer={phone ? <>{later}{send}</> : undefined} testID="quote-form-screen">
      {error ? <ErrorBanner message={error} testID="qf-error" /> : null}
      <Split width={300} main={(
        <>
          <QuoteLines rows={rows} onChange={setRows} foot={<View style={styles.between}><Text style={styles.b}>{discount ? 'All items' : 'Before GST'}</Text><Text style={styles.b}>{rupees(t.gross)}</Text></View>} />
          <Panel>
            <FormGrid>
              <WideField><TextField label="Work" value={f.subject} onChangeText={set('subject')} placeholder="Supply and fixing of VRF system" testID="qf-subject" /></WideField>
              <DateField label="Date" value={f.quoteDate} onChange={set('quoteDate')} testID="qf-date" />
              <DateField label="Price good till" value={f.validTill} onChange={set('validTill')} testID="qf-valid" />
              <SelectField label="GST" options={['0', '5', '12', '18', '28'].map((v) => ({ value: v, label: `${v}%` }))} value={f.gstRate} onChange={set('gstRate')} testID="qf-gst" />
              <TextField label="Discount" value={f.discount} onChangeText={set('discount')} keyboardType="decimal-pad" testID="qf-discount" />
              <WideField><TextField label="Terms, empty for the company's own terms" value={f.terms} onChangeText={set('terms')} multiline testID="qf-terms" /></WideField>
            </FormGrid>
          </Panel>
        </>
      )} side={(
        <Panel title={lead.number} testID="qf-totals">
          <Lines items={[...(discount ? [{ label: 'Discount', value: `− ${rupees(discount)}` }] : []), { label: 'Before GST', value: rupees(t.taxable) }, { label: `GST ${f.gstRate}%`, value: rupees(t.gst) }, { label: 'Total', value: rupees(t.total), testID: 'qf-total' }]} />
          <Steps items={leadSteps(lead, true)} testID="qf-steps" />
          <Text style={styles.muted}>Send To Client marks this list as sent and locks it. Give the client the PDF yourself.</Text>
        </Panel>
      )} />
      {phone ? <Panel title="More"><Row>{files}</Row></Panel> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
