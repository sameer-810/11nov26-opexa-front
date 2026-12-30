import { useCallback, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { env } from '../../../config/env';
import { formatDateTime, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { Lines, Panel, Split, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { dayMonth, rupees } from '../../purchaseOrder/where';
import { procurementApi } from '../api/procurementApi';
import { QuoteForm } from '../components/QuoteForm';
import { RFQ_LABEL, RFQ_TONE, type Quotation, type Rfq, type RfqLine, type SupplierLink } from '../types';
import { History, Loading, errorText, printDoc, styles, useLoad } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'RfqDetail'>;
const SUPPLIER_LABEL = { pending: 'Waiting', quoted: 'Quote In', declined: 'Will Not Quote' };
const ITEM_COLS: Column<RfqLine>[] = [
  { key: 'item', label: 'Item', width: 320, render: (l) => <Two title={l.description} sub={l.specification} /> },
  { key: 'qty', label: 'Qty', width: 130, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
];
const portalUrl = (path: string) => `${env.apiUrl}${path}`;

// The buyer's own mail app sends the link; no external mail service is involved.
const mailLink = (rfq: Rfq, l: SupplierLink) => `mailto:${l.email ?? ''}?subject=${encodeURIComponent(`Request for quotation ${rfq.number}`)}&body=${encodeURIComponent(`Please submit your quotation for ${rfq.number} before ${formatDateTime(rfq.deadline)} using this private link:\n${portalUrl(l.portalPath)}\n\nThe link is only for your company and expires at the deadline.`)}`;

export function RfqDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const fetcher = useCallback(() => procurementApi.rfq(id), [id]);
  const { data: rfq, error, reload } = useLoad(fetcher);
  const [links, setLinks] = useState<SupplierLink[]>(() => (route.params.links ? JSON.parse(route.params.links) : []));
  const [mode, setMode] = useState<'' | 'quote' | 'cancel' | 'decline'>('');
  const [reason, setReason] = useState('');
  const [revise, setRevise] = useState<Quotation>();
  const [declineFor, setDeclineFor] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setProblem('');
    try { await fn(); setMode(''); setReason(''); await reload(); } catch (e) { setProblem(errorText(e)); } finally { setBusy(''); }
  };
  const newLink = (vendorId: string) => run(`link-${vendorId}`, async () => { const l = await procurementApi.supplierLink(id, vendorId); setLinks((ls) => [...ls.filter((x) => x.vendorId !== vendorId), l]); });

  const wide = useWide(900);
  const print = () => void printDoc('rfq', id).catch((e) => setProblem(errorText(e)));
  const quotes = rfq?.quotations ?? [];
  const live = rfq?.status === 'sent';
  const grow = wide ? undefined : { flex: 1 };
  const pdf = <Button title="PDF" icon="download" variant="outline" onPress={print} testID="rfq-print" />;
  const cancel = rfq && ['draft', 'sent'].includes(rfq.status) ? <Button title={wide ? 'Cancel' : 'Cancel These Quotes'} variant="outline" onPress={() => setMode('cancel')} testID="rfq-cancel" /> : null;
  const main = rfq ? (
    <>
      {live ? <Button title="Add A Quote" variant="outline" onPress={() => { setRevise(undefined); setMode('quote'); }} style={grow} testID="rfq-add-quote" /> : null}
      {rfq.status === 'draft' ? <Button title={`Send To ${rfq.suppliers.length} ${rfq.suppliers.length === 1 ? 'Supplier' : 'Suppliers'}`} onPress={() => run('publish', async () => setLinks((await procurementApi.publishRfq(id)).links ?? []))} loading={busy === 'publish'} style={grow} testID="rfq-publish" /> : null}
      {quotes.length ? <Button title="Compare Quotes" onPress={() => navigation.navigate('RfqComparison', { id })} style={grow} testID="rfq-compare" /> : null}
    </>
  ) : null;

  type Supplier = Rfq['suppliers'][number];
  type Quote = NonNullable<Rfq['quotations']>[number];
  const quoteOf = (s: Supplier) => quotes.find((q) => q.vendorId === s.vendorId && q.isCurrent);
  const said = (s: Supplier) => {
    const quote = quoteOf(s);
    return [quote ? `${rupees(quote.total)} with GST, ${quote.source === 'portal' ? 'sent by the supplier' : 'added by us'} ${dayMonth(quote.submittedAt ?? quote.quoteDate)}` : s.sentAt ? `Asked ${dayMonth(s.sentAt)}` : 'Not asked yet', s.declineReason].filter(Boolean).join('. ');
  };
  const supplierCols: Column<Supplier>[] = [
    { key: 'name', label: 'Supplier', width: 180, render: (s) => s.vendorName ?? '', sort: (s) => s.vendorName },
    { key: 'said', label: 'Quote', width: 260, render: said },
    { key: 'status', label: 'Status', width: 130, csv: (s) => SUPPLIER_LABEL[s.status], render: (s) => <StatusChip label={SUPPLIER_LABEL[s.status]} tone={s.status === 'quoted' ? 'success' : s.status === 'declined' ? 'neutral' : 'warning'} /> },
    { key: 'link', label: 'Private Link', width: 260, hidden: !live || !links.length, noExport: true, render: (s) => { const link = links.find((l) => l.vendorId === s.vendorId); return link ? <Text selectable style={styles.muted} testID={`rfq-link-${s.vendorName}`}>{portalUrl(link.portalPath)}</Text> : '-'; } },
    { key: 'act', label: '', width: 300, hidden: !live, noExport: true, render: (s) => {
      const link = links.find((l) => l.vendorId === s.vendorId);
      const quote = quoteOf(s);
      return (
        <View style={styles.row}>
          {link ? <Button title="E-mail Link" variant="outline" onPress={() => void Linking.openURL(mailLink(rfq!, link))} /> : null}
          {quote ? <Button title="Revise Quote" variant="outline" onPress={() => { setRevise(quote); setMode('quote'); }} testID={`rfq-revise-${s.vendorName}`} /> : null}
          <Button title="New Link" variant="outline" onPress={() => newLink(s.vendorId)} loading={busy === `link-${s.vendorId}`} />
          {s.status === 'pending' ? <Button title="Will Not Quote" variant="outline" onPress={() => { setDeclineFor(s.vendorId); setMode('decline'); }} /> : null}
        </View>
      );
    } },
  ];
  const olderCols: Column<Quote>[] = [
    { key: 'vendor', label: 'Supplier', width: 180, render: (q) => q.vendorName ?? '' },
    { key: 'no', label: 'Quote', width: 130, render: (q) => q.number },
    { key: 'date', label: 'Date', width: 170, render: (q) => formatDateTime(q.submittedAt ?? q.quoteDate) },
    { key: 'total', label: 'Total', width: 130, align: 'right', render: (q) => rupees(q.total) },
  ];
  return (
    <AppScreen title={rfq ? `Quotes For ${rfq.requisitionNumber ?? rfq.number}` : 'Quotes'} onBack={() => navigation.navigate('Rfqs')} testID="rfq-detail"
      right={wide && rfq ? <>{pdf}{cancel}{main}</> : null} footer={wide || !(live || rfq?.status === 'draft' || quotes.length) ? null : main}>
      <Loading kind="record" error={error} onRetry={reload} loaded={Boolean(rfq)} />
      {problem ? <ErrorBanner message={problem} testID="rfq-problem" /> : null}
      {rfq ? (
        <>
          <Split
            main={(
              <>
                {links.length ? <Text style={styles.warn}>Copy or e-mail each supplier the private link now. A link is shown only once. Make a new one if it is lost.</Text> : null}
                <Text style={styles.sectionTitle} accessibilityRole="header">Suppliers</Text>
                <DataTable columns={supplierCols} rows={rfq.suppliers} keyOf={(s) => s.vendorId} testID="rfq-suppliers" rowTestID={(s) => `rfq-sup-${s.vendorName}`} />
                <DataTable columns={ITEM_COLS} rows={rfq.lines} keyOf={(l) => l.requisitionLineId} testID="rfq-items" serial compactBelow={0} />
              </>
            )}
            side={(
              <Panel title="Details" footer={live ? <Button title="Stop Taking Quotes" variant="outline" onPress={() => run('close', () => procurementApi.closeRfq(id))} loading={busy === 'close'} testID="rfq-close" /> : null}>
                <Lines items={[
                  { label: 'Status', value: <StatusChip label={RFQ_LABEL[rfq.status]} tone={RFQ_TONE[rfq.status]} testID="rfq-status" /> },
                  ...(rfq.projectName ? [{ label: 'Project', value: rfq.projectName }] : []),
                  { label: 'Quotes in', value: `${rfq.suppliers.filter((s) => s.status === 'quoted').length} of ${rfq.suppliers.length}` },
                  { label: 'Quote by', value: formatDateTime(rfq.deadline), bad: live && rfq.deadlinePassed },
                  ...(rfq.deliveryLocation ? [{ label: 'Deliver to', value: rfq.deliveryLocation }] : []),
                  ...(rfq.paymentTerms ? [{ label: 'Payment', value: rfq.paymentTerms }] : []),
                  ...(rfq.terms ? [{ label: 'Note', value: rfq.terms }] : []),
                  { label: 'Number', value: rfq.number },
                ]} />
              </Panel>
            )}
          />
          {wide ? null : <View style={styles.row}>{pdf}{cancel}</View>}
          {quotes.some((q) => !q.isCurrent) ? <><Text style={styles.sectionTitle} accessibilityRole="header">Older Quotes</Text><DataTable columns={olderCols} rows={quotes.filter((q) => !q.isCurrent)} keyOf={(q) => q.id} testID="rfq-older" /></> : null}
          <History rows={rfq.history} />
          {mode === 'cancel' || mode === 'decline' ? (
            <Dialog title={mode === 'cancel' ? 'Cancel These Quotes?' : 'Supplier Will Not Quote'} onClose={() => setMode('')}
              footer={<><Button title="Back" variant="outline" onPress={() => setMode('')} /><Button title="Save" onPress={() => run('reason', () => (mode === 'cancel' ? procurementApi.cancelRfq(id, reason) : procurementApi.decline(id, declineFor, reason)))} loading={busy === 'reason'} testID="rfq-reason-ok" /></>}>
              {problem ? <ErrorBanner message={problem} /> : null}
              <TextField label="Why?" value={reason} onChangeText={setReason} testID="rfq-reason" />
            </Dialog>
          ) : null}
          {mode === 'quote' ? <Dialog title={revise ? 'Revise Quote' : 'Add A Quote'} help={revise ? 'This is saved as a new quote. The old one stays under Older Quotes.' : 'Write the prices a supplier gave by phone, e-mail or paper.'} width={860} onClose={() => setMode('')}><QuoteForm rfq={rfq} from={revise} onSaved={() => { setMode(''); void reload(); }} onCancel={() => setMode('')} /></Dialog> : null}
        </>
      ) : null}
    </AppScreen>
  );
}
