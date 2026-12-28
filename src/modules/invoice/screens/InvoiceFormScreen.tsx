import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radius } from '../../../shared/designSystem';
import { formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { ApiError } from '../../../shared/api/apiClient';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, FormGrid, Lines, Panel, Row, Split, Tabs, Two, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { errText } from '../../inventory/ui';
import { billName } from '../bills';
import { DateField } from '../components/DateField';
import { Fill } from '../components/Fill';
import { invoiceApi, type Basis, type Invoice, type Preview, type PreviewLine } from '../invoiceApi';
import { rupees, shortRupees } from '../money';

type Props = NativeStackScreenProps<RootStackParamList, 'InvoiceForm'>;
// HSN/SAC and GST % can be given for each item (GST starts from the rate of the bill).
type Line = { qty: string; rate: string; hsn?: string; gst?: string; choice?: 'boq' | 'actual' };
type Question = { field: string; serialNo: string; boqQty: number; billedBefore: number; qty: number; boqLimitQty: number; message: string };

// The box typed in inside a table row.
const Cell = ({ locked, style, ...rest }: TextInputProps & { locked?: boolean }) => <TextInput {...rest} editable={!locked} keyboardType="decimal-pad" inputMode="decimal" placeholderTextColor={colors.textMuted} style={[styles.input, locked && styles.locked, style]} />;

// A new bill for a project, or a change to one already made (one already sent needs a reason).
export function InvoiceFormScreen({ navigation, route }: Props) {
  const { projectId, invoiceId } = route.params;
  const { user } = useAuth();
  const phone = !useWide(600);
  const mayRate = can(user, PERMS.INVOICE_EDIT);
  const [existing, setExisting] = useState<Invoice | null>(null);
  const [basis, setBasis] = useState<Basis>('installed');
  const [lotIds, setLotIds] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [rows, setRows] = useState<Record<string, Line>>({});
  const [date, setDate] = useState(todayLocal());
  const [gst, setGst] = useState('18');
  const [inter, setInter] = useState('same');
  const [client, setClient] = useState({ gstin: '', state: '', address: '' });
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [taxCodes, setTaxCodes] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!invoiceId) return;
    invoiceApi.get(invoiceId).then((inv) => {
      setExisting(inv);
      setBasis(inv.basis);
      setLotIds(inv.lotIds);
      setDate(inv.invoiceDate);
      setGst(String(inv.gstRate));
      setInter(inv.interState ? 'other' : 'same');
      setClient({ gstin: inv.client.gstin, state: inv.client.state, address: inv.client.address });
      setNotes(inv.notes);
      setRows(Object.fromEntries(inv.lines.map((l) => [l.workOrderItemId, { qty: String(l.qty), rate: String(l.rate), hsn: l.hsnSac ?? '', gst: inv.gstMode === 'line' ? String(l.gstRate ?? inv.gstRate) : '', choice: l.overBoqChoice ?? undefined }])));
    }).catch((e) => setError(errText(e)));
  }, [invoiceId]);

  const loadPreview = useCallback(async () => {
    try {
      const p = await invoiceApi.preview(projectId, basis, lotIds);
      setPreview(p);
      if (!invoiceId) {
        setRows(Object.fromEntries(p.lines.map((l) => [l.workOrderItemId, { qty: l.suggestedQty ? String(l.suggestedQty) : '', rate: String(l.rate), hsn: l.hsnSac ?? '', gst: '' }])));
        setClient((c) => ({ gstin: c.gstin || p.project.clientGstin, state: c.state || p.project.clientState, address: c.address || p.project.billingAddress }));
      }
    } catch (e) { setError(errText(e)); }
  }, [projectId, basis, lotIds, invoiceId]);
  useEffect(() => { void loadPreview(); }, [loadPreview]);

  const set = (id: string, patch: Partial<Line>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));
  const qtyOf = (id: string) => parseNumber(rows[id]?.qty ?? '') ?? 0;
  const lines = useMemo(() => (preview?.lines ?? []).filter((l) => (parseNumber(rows[l.workOrderItemId]?.qty ?? '') ?? 0) > 0), [preview, rows]);
  const amountOf = (l: PreviewLine) => qtyOf(l.workOrderItemId) * (parseNumber(rows[l.workOrderItemId]?.rate ?? '') ?? l.rate);
  const gstOf = (id: string) => parseNumber(rows[id]?.gst ?? '') ?? Number(gst);
  const work = lines.reduce((s, l) => s + amountOf(l), 0);
  const tax = lines.reduce((s, l) => s + (amountOf(l) * gstOf(l.workOrderItemId)) / 100, 0);
  // Over the BOQ with what was billed before.
  const over = (l: PreviewLine) => l.billedBefore + qtyOf(l.workOrderItemId) > l.boqQty + 0.0005;
  const overs = (preview?.lines ?? []).filter((l) => qtyOf(l.workOrderItemId) > 0 && over(l));

  const save = async () => {
    setError('');
    if (!lines.length) return setError('Enter a quantity for at least one item');
    if (basis === 'lots' && !lotIds.length) return setError('Choose the deliveries to bill');
    if (existing?.status === 'issued' && reason.trim().length < 3) return setError('Give a reason for changing a bill already sent');
    setBusy(true);
    const body = {
      projectId, basis, lotIds: basis === 'lots' ? lotIds : undefined, invoiceDate: date, gstRate: Number(gst), interState: inter === 'other', notes: notes.trim() || undefined,
      client: { gstin: client.gstin.trim(), state: client.state.trim(), address: client.address.trim() },
      lines: lines.map((l) => {
        const r = rows[l.workOrderItemId];
        const rate = parseNumber(r.rate);
        const lineGst = parseNumber(r.gst ?? '');
        return { workOrderItemId: l.workOrderItemId, qty: parseNumber(r.qty)!, ...(mayRate && rate !== null && rate !== l.rate ? { rate } : {}), hsnSac: (r.hsn ?? '').trim(), ...(lineGst !== null ? { gstRate: lineGst } : {}), ...(r.choice ? { overBoqChoice: r.choice } : {}) };
      }),
    };
    try {
      const inv = existing ? await invoiceApi.update(existing.id, { ...body, editReason: reason.trim() || undefined }) : await invoiceApi.create(body);
      return navigation.replace('InvoiceDetail', { id: inv.id });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'BILL_OVER_BOQ') setQuestions(e.details as unknown as Question[]);
      else setError(errText(e));
    }
    setBusy(false);
  };
  // Bill as per BOQ, or what was really fixed? Then the person saves again.
  const answer = (q: Question, choice: 'boq' | 'actual') => {
    set(q.field, { choice });
    setQuestions((qs) => qs.filter((x) => x.field !== q.field));
  };

  const title = existing ? `Change ${billName(existing)}` : 'Make A Bill';
  if (!preview) return <AppScreen title={title} onBack={() => navigation.goBack()}>{error ? <ErrorBanner message={error} /> : <ActivityIndicator />}</AppScreen>;

  const box = (l: PreviewLine, k: 'qty' | 'rate' | 'hsn' | 'gst', label: string, placeholder?: string) => (
    <Cell value={rows[l.workOrderItemId]?.[k] ?? ''} locked={k === 'rate' && !mayRate} placeholder={placeholder} onChangeText={(v) => set(l.workOrderItemId, k === 'qty' ? { qty: v, choice: undefined } : { [k]: v })} accessibilityLabel={`${label} for item ${l.serialNo}`} testID={`inv-${k === 'gst' ? 'line-gst' : k}-${l.serialNo}`} />
  );
  const cols: Column<PreviewLine>[] = [
    { key: 'item', label: 'Item', width: 170, render: (l) => <Fill><Two title={`${l.serialNo} ${l.description}`} sub={l.unit} /></Fill> },
    { key: 'boq', label: 'BOQ', width: 60, align: 'right', render: (l) => formatNumber(l.boqQty) },
    ...(basis === 'manual' ? [] : [{ key: 'fixed', label: basis === 'lots' ? 'Received' : 'Fixed', width: 60, align: 'right', render: (l) => formatNumber(basis === 'lots' ? l.suggestedQty : l.fixedQty ?? l.billedBefore + l.suggestedQty), textStyle: (l) => (l.overBoq ? { color: colors.danger, fontWeight: '600' } : undefined) } as Column<PreviewLine>]),
    { key: 'before', label: 'Billed', width: 60, align: 'right', render: (l) => formatNumber(l.billedBefore) },
    { key: 'qty', label: 'This Bill', width: 95, align: 'right', render: (l) => box(l, 'qty', 'Quantity in this bill') },
    { key: 'rate', label: 'Rate', width: 105, align: 'right', render: (l) => (mayRate ? box(l, 'rate', 'Rate') : rupees(l.rate)) },
    ...(taxCodes ? [
      { key: 'hsn', label: 'HSN / SAC', width: 110, align: 'right', render: (l) => box(l, 'hsn', 'HSN or SAC') } as Column<PreviewLine>,
      { key: 'gst', label: 'GST %', width: 90, align: 'right', render: (l) => box(l, 'gst', 'GST %', gst) } as Column<PreviewLine>,
    ] : []),
    { key: 'amount', label: 'Amount', width: 100, align: 'right', render: (l) => rupees(amountOf(l)), total: () => rupees(work) },
  ];
  const kept = existing?.retentionPct ? (work * existing.retentionPct) / 100 : 0;
  const saveButton = <Button title={existing ? 'Save Changes' : 'Send To Check'} onPress={() => void save()} loading={busy} testID="inv-save" style={phone ? styles.flex : undefined} />;

  return (
    <AppScreen title={title} subtitle={phone ? preview.project.name : undefined} onBack={() => navigation.goBack()} right={phone ? undefined : saveButton} footer={phone ? saveButton : undefined} testID="invoice-form-screen">
      <Split width={300} main={(
        <>
          {existing ? null : (
            <Bar>
              <Tabs label="Bill for" value={basis} onChange={(v) => { setBasis(v as Basis); setQuestions([]); }} testID="inv-basis"
                options={[{ value: 'installed', label: phone ? 'Fixed' : 'Work Fixed' }, { value: 'lots', label: phone ? 'Deliveries' : 'Material Delivered' }, { value: 'manual', label: phone ? 'By Hand' : 'Write By Hand' }]} />
              <Button title={taxCodes ? 'Hide HSN And GST' : 'HSN And GST For Each Item'} variant="ghost" onPress={() => setTaxCodes((x) => !x)} testID="inv-tax-codes" />
            </Bar>
          )}
          {basis === 'lots' ? (
            <Panel title="Deliveries To Bill" testID="inv-lots">
              {preview.lots.some((l) => l.received) ? null : <Text style={styles.note}>No delivery has been counted at site yet.</Text>}
              <Row style={styles.gap}>
                {preview.lots.map((l) => {
                  const on = lotIds.includes(l.id);
                  const billed = Boolean(l.billedOn) && !existing?.lotIds.includes(l.id);
                  const why = !l.received ? 'not counted yet' : billed ? `in ${l.billedOn}` : '';
                  return <Button key={l.id} title={`Challan ${l.challanNo}${why ? `, ${why}` : ''}`} icon={on ? 'check' : undefined} variant={on ? 'primary' : 'outline'} disabled={!l.received || billed || Boolean(existing)} onPress={() => setLotIds((ids) => (on ? ids.filter((x) => x !== l.id) : [...ids, l.id]))} testID={`inv-lot-${l.lotNo}`} />;
                })}
              </Row>
            </Panel>
          ) : null}
          {phone ? preview.lines.map((l) => (
            <Panel key={l.workOrderItemId} testID={`inv-line-${l.serialNo}`}>
              <Two title={`${l.serialNo} ${l.description}`} sub={`BOQ ${formatNumber(l.boqQty)} ${l.unit}, billed ${formatNumber(l.billedBefore)}${basis === 'manual' ? '' : `, ready ${formatNumber(l.suggestedQty)}`}`} />
              <View style={styles.pair}>
                <View style={styles.flex}><Text style={styles.note}>This Bill</Text>{box(l, 'qty', 'Quantity in this bill')}</View>
                <View style={styles.flex}><Text style={styles.note}>Rate</Text>{box(l, 'rate', 'Rate')}</View>
              </View>
              {taxCodes ? <View style={styles.pair}><View style={styles.flex}><Text style={styles.note}>HSN / SAC</Text>{box(l, 'hsn', 'HSN or SAC')}</View><View style={styles.flex}><Text style={styles.note}>GST %</Text>{box(l, 'gst', 'GST %', gst)}</View></View> : null}
              <Text style={styles.amount}>{rupees(amountOf(l))}</Text>
            </Panel>
          )) : <DataTable columns={cols} rows={preview.lines} keyOf={(l) => l.workOrderItemId} testID="inv-lines" rowTestID={(l) => `inv-line-${l.serialNo}`} empty="This project has no BOQ items." footLabel="Before GST" />}
          {questions.map((qn) => (
            <Panel key={qn.field} testID={`inv-ask-${qn.serialNo}`}>
              <Text style={styles.text}>{qn.message}</Text>
              <Row style={styles.gap}>
                <Button title={`Bill ${formatNumber(qn.boqLimitQty)} As Per BOQ`} variant="outline" onPress={() => answer(qn, 'boq')} testID={`inv-ask-boq-${qn.serialNo}`} />
                <Button title={`Bill ${formatNumber(qn.qty)} As Fixed`} variant="outline" onPress={() => answer(qn, 'actual')} testID={`inv-ask-actual-${qn.serialNo}`} />
              </Row>
            </Panel>
          ))}
          {overs.map((l) => (
            <Text key={l.workOrderItemId} style={styles.over} testID={`inv-choice-${l.serialNo}`}>
              {l.serialNo} {l.description} is over the BOQ of {formatNumber(l.boqQty)} {l.unit}.{rows[l.workOrderItemId]?.choice ? ` Billing ${rows[l.workOrderItemId]?.choice === 'boq' ? 'as per BOQ' : 'what was fixed'}.` : ' You will be asked which quantity to bill.'}
            </Text>
          ))}
          {mayRate ? null : <Text style={styles.note}>Rates come from the BOQ. Only the owner or accountant can change them.</Text>}
          {questions.length ? <ErrorBanner message="Some items are over the BOQ. Choose what to bill for each, then save again." testID="inv-questions" /> : null}
          {error ? <ErrorBanner message={error} testID="inv-error" /> : null}
        </>
      )} side={(
        <>
          <Panel title={preview.project.name}>
            <View testID="inv-estimate"><Lines items={[
              { label: 'Work done', value: shortRupees(work) }, { label: lines.every((l) => gstOf(l.workOrderItemId) === Number(gst)) ? `GST ${gst}%` : 'GST', value: shortRupees(tax) },
              ...(kept ? [{ label: `Kept back ${existing?.retentionPct}%`, value: `− ${shortRupees(kept)}` }] : []), { label: 'Client pays', value: shortRupees(work + tax - kept) },
            ]} /></View>
            <DateField label="Bill date" value={date} onChange={setDate} testID="inv-date" />
            <ChoiceChips label="Client is in" value={inter} onChange={setInter} testID="inv-inter" options={[{ value: 'same', label: client.state || 'Same State' }, { value: 'other', label: 'Other State' }]} />
            <SelectField label="GST" value={gst} onChange={setGst} testID="inv-gst" options={['18', '12', '5', '28', '0'].map((g) => ({ value: g, label: `${g}%` }))} />
          </Panel>
          <Panel title="Client Details">
            <FormGrid columns={1}>
              <TextField label="Client GSTIN" value={client.gstin} onChangeText={(v) => setClient({ ...client, gstin: v.toUpperCase() })} testID="inv-gstin" />
              <TextField label="Client state" value={client.state} onChangeText={(v) => setClient({ ...client, state: v })} testID="inv-state" />
              <TextField label="Billing address" value={client.address} onChangeText={(v) => setClient({ ...client, address: v })} multiline testID="inv-address" />
              <TextField label="Note" value={notes} onChangeText={setNotes} testID="inv-notes" />
              {existing?.status === 'issued' ? <TextField label="Reason for change" value={reason} onChangeText={setReason} testID="inv-reason" /> : null}
            </FormGrid>
          </Panel>
        </>
      )} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 10 },
  pair: { flexDirection: 'row', gap: 12 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  note: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  amount: { fontSize: 15, fontWeight: '600', color: colors.text, textAlign: 'right' },
  over: { fontSize: 14, lineHeight: 19, color: '#8A3F0C' },
  input: { width: 0, minWidth: '100%', minHeight: 40, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 7, fontSize: 15, textAlign: 'right', color: colors.text, backgroundColor: colors.surface },
  locked: { backgroundColor: colors.surfaceAlt, color: colors.textMuted },
});
