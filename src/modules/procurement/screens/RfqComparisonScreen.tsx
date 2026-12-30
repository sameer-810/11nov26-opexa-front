import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { downloadCsv } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Lines, List, Panel, Split, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors } from '../../../shared/designSystem';
import { plural, rupees } from '../../purchaseOrder/where';
import { procurementApi } from '../api/procurementApi';
import { NumberBox } from '../components/NumberBox';
import { PickBox } from '../components/PickBox';
import { PriceRows } from '../components/PriceRows';
import { useOnTime } from '../onTime';
import { label, type Comparison, type Offer } from '../types';
import { Done, Loading, errorText, printDoc, styles, useLoad } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'RfqComparison'>;
type Line = Comparison['lines'][number];
type Supplier = Comparison['suppliers'][number];
type Quote = NonNullable<Supplier['quote']>;
type Shown = { key: string; sno?: number; name: string; qty: string; cells: Record<string, { text: string; low?: boolean }> };

const key = (lineId: string, quoteId: string) => `${lineId}:${quoteId}`;
const perUnit = (o: Offer) => (o.qty > 0 ? o.taxable / o.qty : o.rate);
const beforeGst = (q: Quote) => q.taxable + q.freight + q.other;
const days = (q: Quote) => (q.deliveryDays == null ? '' : plural(q.deliveryDays, 'Day'));
const first = (name: string | null) => (name ?? '').split(' ')[0];

export function RfqComparisonScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const wide = useWide(900);
  const fetcher = useCallback(async () => {
    const [cmp, rfq] = await Promise.all([procurementApi.comparison(id), procurementApi.rfq(id).catch(() => null)]);
    return { cmp, name: rfq?.requisitionNumber ?? cmp.rfq.number };
  }, [id]);
  const { data, error, reload } = useLoad(fetcher);
  const cmp = data?.cmp;
  const onTime = useOnTime();
  const [vendorId, setVendorId] = useState('');
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [neg, setNeg] = useState<Record<string, string>>({});
  const [why, setWhy] = useState('');
  const [remarks, setRemarks] = useState('');
  const [showItems, setShowItems] = useState(false);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => { if (cmp) setRemarks(cmp.rfq.evaluationRemarks); }, [cmp]);

  const quoted = cmp?.suppliers.filter((s): s is Supplier & { quote: Quote } => Boolean(s.quote)) ?? [];
  const canChoose = Boolean(cmp && cmp.rfq.status !== 'cancelled' && quoted.some((s) => !s.quote.expired));
  const usable = quoted.filter((s) => !s.quote.expired);
  const chosen = usable.find((s) => s.vendorId === (vendorId || cmp?.lowestTotalVendorId)) ?? usable[0];
  const split = Object.values(alloc).some((v) => (parseNumber(v) ?? 0) > 0);
  const highest = Math.max(0, ...quoted.map((s) => beforeGst(s.quote)));
  const known = chosen ? onTime[chosen.vendorId] : undefined;

  const select = async () => {
    setProblem('');
    // One supplier for everything, unless quantities were divided between suppliers below.
    const wanted = split ? alloc : Object.fromEntries((cmp?.lines ?? []).flatMap((l) => l.offers.filter((o) => o.vendorId === chosen?.vendorId && !o.expired).map((o) => [key(l.requisitionLineId, o.quoteId), String(o.qty)])));
    const allocations = Object.entries(wanted).map(([k, v]) => {
      const [requisitionLineId, quoteId] = k.split(':');
      const negotiatedRate = parseNumber(neg[k] ?? '');
      return { requisitionLineId, quoteId, qty: parseNumber(v) ?? 0, ...(negotiatedRate != null && negotiatedRate >= 0 ? { negotiatedRate } : {}) };
    }).filter((a) => a.qty > 0);
    if (!allocations.length) return setProblem('Choose a supplier first');
    if (why.trim().length < 10) return setProblem('Write why you choose this one: price, quality, delivery or payment');
    setBusy('select');
    try {
      const sel = await procurementApi.select(id, { justification: why.trim(), allocations });
      navigation.navigate('SelectionDetail', { id: sel.id });
    } catch (e) { setProblem(errorText(e)); } finally { setBusy(''); }
  };
  const saveRemarks = async () => { setBusy('remarks'); setSaved(''); try { await procurementApi.saveEvaluation(id, remarks); setSaved('The note is saved.'); } catch (e) { setProblem(errorText(e)); } finally { setBusy(''); } };

  const rows: Shown[] = cmp ? [
    ...cmp.lines.map((l, i) => {
      const low = Math.min(...l.offers.map(perUnit));
      return { key: l.requisitionLineId, sno: i + 1, name: l.description, qty: formatNumber(l.qty), cells: Object.fromEntries(l.offers.map((o) => [o.vendorId, { text: rupees(perUnit(o)), low: perUnit(o) === low }])) };
    }),
    ...(quoted.some((s) => s.quote.freight + s.quote.other > 0) ? [{ key: 'transport', name: 'Transport And Other', qty: '', cells: Object.fromEntries(quoted.map((s) => [s.vendorId, { text: rupees(s.quote.freight + s.quote.other) }])) }] : []),
    { key: 'delivery', name: 'Delivery', qty: '', cells: Object.fromEntries(quoted.map((s) => [s.vendorId, { text: days(s.quote) }])) },
    { key: 'payment', name: 'Payment', qty: '', cells: Object.fromEntries(quoted.map((s) => [s.vendorId, { text: s.quote.paymentTerms }])) },
  ] : [];
  const cols: Column<Shown>[] = [
    { key: 'sno', label: 'S.No', width: 62, render: (r) => (r.sno ? String(r.sno) : '') },
    { key: 'item', label: 'Item', width: 220, render: (r) => r.name, total: () => 'Total Before GST' },
    { key: 'qty', label: 'Qty', width: 70, align: 'right', render: (r) => r.qty },
    ...quoted.map((s): Column<Shown> => ({
      key: s.vendorId, label: s.vendorName ?? '', width: 140, align: 'right', render: (r) => r.cells[s.vendorId]?.text || 'None',
      textStyle: (r) => (r.cells[s.vendorId]?.low ? { fontWeight: '700' } : undefined), total: () => rupees(beforeGst(s.quote)),
    })),
  ];
  const excel = () => {
    downloadCsv(`Quotes for ${data?.name}-${todayLocal()}`, { title: `Quotes for ${data?.name}`, head: ['Item', 'Qty', ...quoted.map((s) => s.vendorName ?? '')], rows: [...rows.map((r) => [r.name, r.qty, ...quoted.map((s) => r.cells[s.vendorId]?.text ?? '')]), ['Total Before GST', '', ...quoted.map((s) => beforeGst(s.quote))]] });
  };
  const files = (
    <>
      <Button title="Excel" icon="download" variant="outline" onPress={excel} testID="cmp-excel" />
      <Button title="PDF" icon="download" variant="outline" onPress={() => void printDoc('comparison', id).catch((e) => setProblem(errorText(e)))} testID="cmp-print" />
    </>
  );
  const choose = canChoose ? <Button title={split ? 'Choose These Suppliers' : `Choose ${first(chosen?.vendorName ?? '')}`} onPress={select} loading={busy === 'select'} style={wide ? undefined : { flex: 1 }} testID="cmp-select" /> : null;
  const whyBox = <TextField label="Why This One" value={why} onChangeText={setWhy} multiline placeholder="Lowest total and fastest" testID="cmp-justification" />;
  const table = <DataTable columns={cols} rows={rows} keyOf={(r) => r.key} testID="cmp-table" footLabel="" compactBelow={0} />;

  const offerBox = (l: Line, o: Offer, name: 'alloc' | 'neg') => {
    if (!canChoose || o.expired) return '';
    const k = key(l.requisitionLineId, o.quoteId);
    const [values, set, what] = name === 'alloc' ? [alloc, setAlloc, 'Quantity to buy'] as const : [neg, setNeg, 'Rate after talking'] as const;
    return <NumberBox value={values[k] ?? ''} onChangeText={(v) => set((a) => ({ ...a, [k]: v }))} accessibilityLabel={`${what}, ${l.description} from ${o.vendorName}`} testID={`${name}-${l.serialNo}-${o.vendorName}`} />;
  };
  const offerCols = (l: Line): Column<Offer>[] => [
    { key: 'supplier', label: 'Supplier', width: 220, render: (o) => `${o.vendorName}${o.lowest ? ', lowest with transport' : ''}${o.expired ? ', price is too old' : ''}`, textStyle: (o) => (o.lowest ? { fontWeight: '700' } : undefined) },
    { key: 'qty', label: 'Quoted Qty', width: 110, align: 'right', render: (o) => `${formatNumber(o.qty)} ${l.unit}` },
    { key: 'rate', label: 'Rate', width: 110, align: 'right', render: (o) => rupees(o.rate) },
    { key: 'disc', label: 'Discount', width: 100, align: 'right', render: (o) => rupees(o.discount) },
    { key: 'gst', label: 'GST %', width: 80, align: 'right', render: (o) => `${o.taxPercent}%` },
    { key: 'site', label: 'At Site', width: 150, align: 'right', render: (o) => `${rupees(o.landed)} (${rupees(o.landedPerUnit)} for 1 ${l.unit})` },
    { key: 'alloc', label: `Buy (${l.unit})`, width: 110, hidden: !canChoose, render: (o) => offerBox(l, o, 'alloc') },
    { key: 'neg', label: 'Rate After Talking ₹', width: 140, hidden: !canChoose, render: (o) => offerBox(l, o, 'neg') },
  ];

  return (
    <AppScreen title={data ? `${wide ? 'Compare Quotes' : 'Quotes'} For ${data.name}` : 'Compare Quotes'} help={wide ? undefined : 'See all prices and choose one'} onBack={() => navigation.navigate('RfqDetail', { id })} right={wide && cmp ? <>{files}{choose}</> : null} footer={wide ? null : choose} testID="comparison-screen">
      <Loading error={error} onRetry={reload} loaded={Boolean(cmp)} />
      {problem ? <ErrorBanner message={problem} testID="cmp-problem" /> : null}
      {saved ? <Done message={saved} /> : null}
      {cmp ? (
        <>
          {cmp.missingQuotations.length ? <Text style={styles.warn}>No quote yet from {cmp.missingQuotations.join(', ')}.</Text> : null}
          {!quoted.length ? <Text style={styles.muted}>No quote has come yet.</Text> : wide ? (
            <Split width={300} main={table} side={chosen ? (
              <Panel title={chosen.vendorName ?? ''}>
                <Text style={st.big}>{rupees(beforeGst(chosen.quote))}</Text>
                <Lines items={[
                  { label: 'Less than the highest', value: highest > beforeGst(chosen.quote) ? rupees(highest - beforeGst(chosen.quote)) : 'None' },
                  ...(days(chosen.quote) ? [{ label: 'Arrives', value: days(chosen.quote) }] : []),
                  ...(known ? [{ label: 'On time before', value: `${known.good} of ${known.of}` }] : []),
                  ...(chosen.quote.coversAll ? [] : [{ label: 'Does not have every item', value: '', bad: true }]),
                ]} />
                {canChoose ? <><SelectField label="Supplier" options={usable.map((s) => ({ value: s.vendorId, label: s.vendorName ?? '', hint: rupees(beforeGst(s.quote)) }))} value={chosen.vendorId} onChange={setVendorId} testID="cmp-supplier" />{whyBox}</> : null}
              </Panel>
            ) : null} />
          ) : (
            <>
              <View style={styles.list} accessibilityRole="radiogroup">
                {[...quoted].sort((a, b) => beforeGst(a.quote) - beforeGst(b.quote)).map((s) => (
                  <PickBox key={s.vendorId} one title={s.vendorName ?? ''} sub={[days(s.quote).toLowerCase(), s.quote.paymentTerms ? `pay ${s.quote.paymentTerms}` : '', s.quote.expired ? 'price is too old' : '', s.quote.coversAll ? '' : 'not every item'].filter(Boolean).join(', ')} right={rupees(beforeGst(s.quote))}
                    extra={s.vendorId === cmp.lowestTotalVendorId ? <StatusChip label="Lowest" tone="success" /> : null} on={canChoose && s.vendorId === chosen?.vendorId} disabled={!canChoose || s.quote.expired} onPress={() => setVendorId(s.vendorId)} testID={`cmp-pick-${s.vendorName}`} />
                ))}
              </View>
              {canChoose ? whyBox : null}
              <Button title={showItems ? 'Hide Items' : `See All ${cmp.lines.length} Items`} variant="outline" onPress={() => setShowItems(!showItems)} testID="cmp-items" />
              {showItems ? table : null}
            </>
          )}

          <Text style={styles.sectionTitle} accessibilityRole="header">More</Text>
          {wide ? null : <View style={styles.row}>{files}</View>}
          {cmp.lines.map((l) => (
            <Panel key={l.requisitionLineId} title={l.description} note={`${formatNumber(l.qty)} ${l.unit}`}>
              <View testID={`price-history-${l.serialNo}`}>
                <Text style={styles.text}>{l.priceSummary.message}</Text>
                <PriceRows rows={l.priceHistory} unit={l.unit} testID={`price-rows-${l.serialNo}`} />
              </View>
              {l.offers.length ? <><Text style={styles.title}>Buy this item from more than one supplier</Text><DataTable columns={offerCols(l)} rows={l.offers} keyOf={(o) => o.quoteId} testID={`offers-${l.serialNo}`} rowTestID={(o) => `offer-${l.serialNo}-${o.vendorName}`} serial compactBelow={0} /></> : <Text style={styles.muted}>Nobody gave a price for this item.</Text>}
            </Panel>
          ))}
          {cmp.supplierMatrix.length ? (
            <List title="Last Price From Each Supplier" testID="supplier-matrix" items={cmp.supplierMatrix.map((s) => ({
              key: s.vendorId, title: s.vendorName ?? '', testID: `matrix-${s.vendorName}`,
              extra: <View>{s.cells.map((c) => (
                <Text key={c.requisitionLineId} style={styles.muted}>{cmp.lines.find((x) => x.requisitionLineId === c.requisitionLineId)?.description}: {[c.quoted != null ? `quote ${rupees(c.quoted)}` : 'no quote', c.lastPo != null ? `last order ${rupees(c.lastPo)}` : '', c.lastInvoiced != null ? `last bill ${rupees(c.lastInvoiced)}` : ''].filter(Boolean).join(', ')}</Text>
              ))}</View>,
            }))} />
          ) : null}
          <Panel title="Quotes In Detail">
            <Lines items={cmp.suppliers.map((s) => ({
              label: s.vendorName ?? '', value: s.quote ? rupees(s.quote.total) : 'None',
              sub: s.quote ? [`Quote ${s.quote.number}`, `GST ${rupees(s.quote.gst)}`, s.quote.validUntil ? `good till ${formatDate(s.quote.validUntil)}` : '', s.quote.remarks].filter(Boolean).join(', ') : s.declineReason ?? label(s.status),
            }))} />
          </Panel>
          <Panel title="Note About These Quotes">
            <TextField label="Quality, make and terms" value={remarks} onChangeText={setRemarks} multiline testID="cmp-remarks" />
            <View style={styles.end}><Button title="Save Note" variant="outline" onPress={saveRemarks} loading={busy === 'remarks'} testID="cmp-remarks-save" /></View>
          </Panel>
          {cmp.selections.length ? (
            <>
              <Text style={styles.sectionTitle} accessibilityRole="header">Already Chosen</Text>
              <DataTable rows={cmp.selections} keyOf={(s) => s.id} testID="cmp-selections" rowTestID={(s) => `cmp-sel-${s.number}`} onRowPress={(s) => navigation.navigate('SelectionDetail', { id: s.id })} columns={[
                { key: 'no', label: 'Choice', width: 180, render: (s) => s.number },
                { key: 'status', label: 'Status', width: 180, render: (s) => label(s.status) },
                { key: 'amount', label: 'Amount', width: 140, align: 'right', render: (s) => rupees(s.amount) },
              ]} />
            </>
          ) : null}
        </>
      ) : null}
    </AppScreen>
  );
}

const st = StyleSheet.create({
  big: { fontSize: 24, lineHeight: 30, fontWeight: '600', color: colors.text },
});
