import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as DocumentPicker from 'expo-document-picker';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radius } from '../../../shared/designSystem';
import { brandName, formatDate, formatDateTime, formatNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { downloadCsv } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, Panel, Row, Split, Two, useWide, type Fact } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { errText } from '../../inventory/ui';
import { RecordMoney } from '../../receivables/components/RecordMoney';
import { RemindMe } from '../../reminder/RemindMe';
import { reminderApi, type Reminder } from '../../reminder/reminderApi';
import { billName, daysWord, lateDays, stageOf } from '../bills';
import { BillSteps } from '../components/BillSteps';
import { Fill } from '../components/Fill';
import { ReceivedBar } from '../components/ReceivedBar';
import { SlabAmountEditor, SlabNotes } from '../components/InvoiceBilling';
import { invoiceApi, lineGroups, openPrint, type Invoice, type InvoiceLine } from '../invoiceApi';
import { rupees, shortRupees } from '../money';

type Props = NativeStackScreenProps<RootStackParamList, 'InvoiceDetail'>;
const BASIS_LABEL: Record<string, string> = { lots: 'Deliveries', installed: 'Work fixed at site', manual: 'Written by hand', measurement: 'Measurement sheets', milestone: 'Payment term' };
const REMINDERS: Column<Reminder>[] = [
  { key: 'title', label: 'Reminder', width: 260, render: (r) => r.title },
  { key: 'by', label: 'By', width: 160, render: (r) => r.createdByName },
  { key: 'date', label: 'Date', width: 130, render: (r) => formatDate(r.dueAt) },
];
const itemColumns = (inv: Invoice): Column<InvoiceLine>[] => [
  { key: 'item', label: 'Item', width: 190, render: (l) => <Fill><Two title={`${l.serialNo} ${l.description}`} sub={l.overBoq ? `Over the BOQ of ${formatNumber(l.boqQty)} ${l.unit}, billed ${l.overBoqChoice === 'boq' ? 'as per BOQ' : 'as fixed'}` : l.hsnSac ? `HSN ${l.hsnSac}` : null} /></Fill>, csv: (l) => `${l.serialNo} ${l.description}` },
  { key: 'boq', label: 'BOQ', width: 60, align: 'right', render: (l) => formatNumber(l.boqQty) },
  { key: 'before', label: 'Billed', width: 60, align: 'right', render: (l) => formatNumber(l.billedBefore) },
  { key: 'qty', label: 'This Bill', width: 90, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
  { key: 'rate', label: 'Rate', width: 90, align: 'right', render: (l) => rupees(l.rate), csv: (l) => l.rate },
  ...(inv.gstMode === 'line' ? [{ key: 'gst', label: 'GST', width: 55, align: 'right', render: (l) => `${l.gstRate}%` } as Column<InvoiceLine>] : []),
  { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (l) => rupees(l.amount), csv: (l) => l.amount, total: (rs) => rupees(rs.reduce((s, l) => s + l.amount, 0)) },
];

export function InvoiceDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const phone = !useWide(600);
  const md = can(user, PERMS.INVOICE_EDIT);
  const makes = can(user, PERMS.INVOICE_CREATE);
  const [inv, setInv] = useState<Invoice | null>(null);
  const [others, setOthers] = useState<Invoice[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [open, setOpen] = useState<'' | 'money' | 'cancel'>('');
  const [items, setItems] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const i = await invoiceApi.get(id);
      setInv(i);
      invoiceApi.list(i.project.id).then(setOthers).catch(() => undefined);
      reminderApi.list({ projectId: i.project.id }).then((r) => setReminders(r.items.filter((x) => x.title.includes(billName(i))))).catch(() => undefined);
    } catch (e) { setLoadError(errText(e)); }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const act = async (key: string, fn: () => Promise<Invoice | void>) => {
    setError('');
    setBusy(key);
    try {
      const r = await fn();
      if (r) setInv(r);
    } catch (e) { setError(errText(e)); }
    setBusy('');
  };
  const attach = () => act('attach', async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const file = Platform.OS === 'web' && a.file ? a.file : { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' };
    return invoiceApi.attach(id, file, a.name);
  });

  const back = () => navigation.navigate('Invoices');
  if (!inv) return <AppScreen title="Client bill" onBack={back}>{loadError ? <ErrorState message={loadError} onRetry={load} /> : <ActivityIndicator />}</AppScreen>;

  const name = billName(inv);
  const stage = stageOf(inv);
  const draft = inv.status === 'draft';
  const issued = inv.status === 'issued';
  const canChange = draft || (issued && md);
  const canEdit = canChange && !inv.inTally && inv.kind !== 'milestone';
  const late = stage === 'waiting' ? lateDays(inv) : 0;
  const edit = () => navigation.navigate('InvoiceForm', { projectId: inv.project.id, invoiceId: inv.id });
  const note = () => navigation.navigate('Notes', { invoiceId: inv.id });
  const print = () => act('print', async () => openPrint((await invoiceApi.printLink(id)).url));
  const excel = () => downloadCsv(`${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, {
    title: name, head: ['Item', 'Unit', 'BOQ', 'Billed Before', 'This Bill', 'Rate', 'Amount'],
    rows: [...inv.lines.map((l) => [`${l.serialNo} ${l.description}`, l.unit, l.boqQty, l.billedBefore, l.qty, l.rate, l.amount]), ['Before GST', '', '', '', '', '', inv.taxable], ['With GST', '', '', '', '', '', inv.total]],
  });

  const gst = inv.gstMode === 'line' && inv.gstSummary?.length ? inv.gstSummary : [{ rate: inv.gstRate, taxable: inv.taxable, cgst: inv.cgst, sgst: inv.sgst, igst: inv.igst }];
  const minus = (n: number) => `− ${rupees(n)}`;
  const sums: Fact[] = [
    { label: 'Work done', value: rupees(inv.taxable) },
    ...gst.map((g) => ({ label: `GST ${g.rate}%`, sub: inv.interState ? `IGST ${rupees(g.igst)}` : `CGST ${rupees(g.cgst)}, SGST ${rupees(g.sgst)}`, value: rupees(g.cgst + g.sgst + g.igst) })),
    ...(inv.roundOff ? [{ label: 'Round off', value: rupees(inv.roundOff) }] : []),
    { label: 'Bill with GST', value: rupees(inv.total), testID: 'inv-total' },
    ...(inv.retention ? [{ label: `Kept back ${inv.retentionPct}%`, value: minus(inv.retention) }] : []),
    ...(inv.advanceRecovery ? [{ label: 'Advance cut', value: minus(inv.advanceRecovery), testID: 'inv-advance-recovery' }] : []),
    { label: 'Client pays', value: rupees(inv.total - (inv.retention ?? 0) - (inv.advanceRecovery ?? 0)) },
  ];
  const got = (i: Invoice) => (i.received ?? 0) + (i.allocated ?? 0);
  const money: Fact[] = [
    { label: 'Client', value: brandName(inv.client.name) },
    { label: 'Bill date', value: formatDate(inv.invoiceDate) },
    ...(inv.number && inv.number !== name ? [{ label: 'Bill number', value: inv.number }] : []),
    { label: 'Made from', value: BASIS_LABEL[inv.basis] ?? inv.basis },
    ...(inv.credited ? [{ label: 'Credit notes', value: minus(inv.credited) }] : []),
    ...(inv.debited ? [{ label: 'Debit notes', value: rupees(inv.debited) }] : []),
    ...(issued ? [{ label: 'Received', sub: inv.tds ? `and TDS ${rupees(inv.tds)}` : undefined, value: rupees(got(inv)) }, { label: 'Still to come', value: rupees(inv.outstanding ?? 0), sub: late > 0 ? daysWord(late) : undefined, testID: 'inv-outstanding' }] : []),
  ];
  const photos = inv.attachments.filter((a) => a.contentType?.startsWith('image/')).length;
  const seen = (title: string, onPress: () => void) => <Button title={title} variant="outline" onPress={onPress} />;
  const sent: Fact[] = [
    ...(inv.lotIds.length ? [{ label: `Challans ${inv.lotIds.length}`, value: seen('Open', print) }] : []),
    ...(inv.basis === 'measurement' ? [{ label: 'Measurement Sheet', value: seen('Open', () => navigation.navigate('ProjectBilling', { id: inv.project.id })) }] : []),
    ...inv.attachments.map((a) => ({
      label: a.name, testID: `inv-att-${a.name}`,
      value: <View style={styles.pair}>{canChange ? <Button title="Remove" variant="ghost" onPress={() => act('rm', () => invoiceApi.removeAttachment(id, a.id))} /> : null}{seen('Open', () => (a.url ? void openPrint(a.url) : void print()))}</View>,
    })),
  ];
  const itemsTable = lineGroups(inv.lines).map((g) => (
    <View key={g.key} style={styles.group} testID={`inv-group-${g.key}`}>
      {g.title ? <Text style={styles.h2}>{g.title}</Text> : null}
      <DataTable columns={itemColumns(inv)} rows={g.lines} keyOf={(l) => l.id} testID={`inv-items-${g.key}`} rowTestID={(l) => `inv-detail-line-${l.serialNo}`} footLabel="Before GST"
        phoneRow={(l) => ({ title: `${l.serialNo} ${l.description}`, sub: `${formatNumber(l.qty)} ${l.unit} at ${rupees(l.rate)}`, right: rupees(l.amount) })} />
    </View>
  ));

  const billed = others.filter((i) => i.status === 'issued');
  const total = (f: (i: Invoice) => number) => billed.reduce((n, i) => n + f(i), 0);
  const [allBilled, allToCome] = [total((i) => i.total), total((i) => i.outstanding ?? 0)];
  const allGot = total((i) => got(i) + (i.tds ?? 0));
  const project = billed.length ? (
    <Panel title="This Project" testID="inv-project">
      <Lines items={[{ label: 'Billed', value: shortRupees(allBilled) }, { label: 'Received', value: shortRupees(allGot) }, { label: 'Still to come', value: shortRupees(allToCome) }]} />
      <ReceivedBar received={allGot} toCome={allToCome} legend />
    </Panel>
  ) : null;

  const main = draft && makes ? <Button title={stage === 'send' ? 'Send' : 'Looks Right'} icon="check" onPress={() => act('issue', () => invoiceApi.issue(id))} loading={busy === 'issue'} testID="inv-issue" style={phone ? styles.flex : undefined} />
    : stage === 'waiting' && (makes || md) ? <Button title="Record Money" onPress={() => setOpen('money')} testID="inv-record-money" style={phone ? styles.flex : undefined} /> : null;
  const correct = canEdit ? <Button title={draft ? 'Change Bill' : 'Correct This Bill'} variant="outline" onPress={edit} testID="inv-edit" style={phone ? styles.flex : undefined} />
    : issued && makes ? <Button title="Correct This Bill" variant="outline" onPress={note} testID="inv-correct" style={phone ? styles.flex : undefined} /> : null;
  const files = <>{Platform.OS === 'web' && !phone ? <Button title="Excel" icon="download" variant="outline" onPress={excel} testID="inv-excel" /> : null}<Button title="PDF" icon="download" variant="outline" onPress={print} loading={busy === 'print'} testID="inv-print" /></>;

  return (
    <AppScreen title={draft ? name : `Bill ${name}`} help={draft ? 'Check the amount before it goes to client' : undefined} subtitle={inv.project.name} onBack={back} testID="invoice-detail-screen"
      right={phone ? undefined : <><RemindMe about={`Bill ${name}`} projectId={inv.project.id} />{files}{correct}{main}</>} footer={phone && (main || correct) ? <>{correct}{main}</> : undefined}>
      {error ? <ErrorBanner message={error} testID="inv-detail-error" /> : null}
      <SlabNotes inv={inv} />
      {inv.status === 'cancelled' ? <Text style={styles.bad} testID="inv-status">Cancelled: {inv.cancelReason}</Text> : null}
      {inv.inTally ? <Text style={styles.warn} testID="inv-in-tally">This bill is already in Tally. Correct it with a credit or debit note.</Text> : null}
      <Split width={300} side={phone ? null : <>{project}<Panel title="Amount"><Lines items={sums} /><Text style={styles.note}>{inv.totalInWords}</Text></Panel></>} main={(
        <>
          {inv.status === 'cancelled' ? null : <Panel>{<BillSteps inv={inv} />}</Panel>}
          {phone ? <Panel><Lines items={sums} /></Panel> : null}
          <Row>
            {draft && phone ? null : <Panel title="Bill" style={styles.half}><Lines items={money} /></Panel>}
            <Panel title="Sent With It" note={photos ? `Site photos ${photos}` : undefined} style={styles.half} right={canChange ? <Button title="Add" icon="plus" variant="outline" onPress={attach} loading={busy === 'attach'} testID="inv-attach" /> : undefined}>
              {sent.length ? <Lines items={sent} /> : <Text style={styles.note}>No challan, sheet or photo is added yet.</Text>}
            </Panel>
          </Row>
          {reminders.length ? <DataTable columns={REMINDERS} rows={reminders} keyOf={(r) => r.id} testID="inv-reminders" phoneRow={(r) => ({ title: r.title, sub: r.createdByName, right: formatDate(r.dueAt) })} /> : null}
          {phone && !items ? <Button title="See All Items" variant="outline" onPress={() => setItems(true)} testID="inv-see-items" /> : itemsTable}
          {inv.milestoneLine ? <Text style={styles.text} testID="inv-slab">Payment term: {inv.milestoneLine.description}, billed {rupees(inv.milestoneLine.amount)} of {rupees(inv.milestoneLine.planAmount)}</Text> : null}
          {phone ? project : null}
        </>
      )} />

      <Panel title="More" testID="inv-more">
        {inv.kind === 'milestone' && md && inv.status !== 'cancelled' && !inv.inTally ? <SlabAmountEditor inv={inv} busy={busy === 'slab'} onSave={(milestoneAmount, editReason) => act('slab', () => invoiceApi.update(id, { milestoneAmount, editReason: editReason || undefined }))} /> : null}
        <Row style={styles.buttons}>
          {phone ? files : null}
          <Button title="Print RA Bill With Sheets" icon="download" variant="outline" onPress={() => act('ra', async () => { const l = await invoiceApi.printLink(id); await openPrint(l.raUrl ?? l.url); })} loading={busy === 'ra'} testID="inv-print-ra" />
          {issued && (makes || md) ? <Button title="Credit Or Debit Note" icon="swap" variant="outline" onPress={note} testID="inv-raise-note" /> : null}
          {md && inv.status !== 'cancelled' ? <Button title="Cancel This Bill" icon="trash" variant="outline" onPress={() => setOpen('cancel')} testID="inv-cancel" /> : null}
        </Row>
        {inv.edits.length ? <View testID="inv-history"><Text style={styles.h2}>Changes Made</Text>{inv.edits.map((e, i) => <Text key={i} style={styles.note}>{formatDateTime(e.at)}, {e.byName}: {e.summary}{e.reason ? ` (${e.reason})` : ''}</Text>)}</View> : null}
      </Panel>

      {open === 'money' ? (
        <Dialog title="Money Received" help={`${name}, ${late > 0 ? daysWord(late) : `${rupees(inv.outstanding ?? 0)} to come`}`} onClose={() => setOpen('')} testID="inv-money">
          <View style={styles.due}><Text style={styles.note}>To Come</Text><Text style={styles.big}>{rupees(inv.outstanding ?? 0)}</Text></View>
          <RecordMoney projectId={inv.project.id} billId={inv.id} onSaved={() => { setOpen(''); void load(); }} />
        </Dialog>
      ) : null}
      {open === 'cancel' ? (
        <Dialog title="Cancel This Bill" help="The bill stays on record as cancelled." onClose={() => setOpen('')} testID="inv-cancel-dialog"
          footer={<><Button title="Close" variant="outline" onPress={() => setOpen('')} /><Button title="Cancel Bill" onPress={() => act('cancel', async () => { const r = await invoiceApi.cancel(id, cancelReason.trim()); setOpen(''); return r; })} loading={busy === 'cancel'} testID="inv-cancel-confirm" /></>}>
          <TextField label="Why?" value={cancelReason} onChangeText={setCancelReason} testID="inv-cancel-reason" />
          {error ? <ErrorBanner message={error} /> : null}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 280 },
  buttons: { gap: 10 },
  group: { gap: 8 },
  pair: { flexDirection: 'row', gap: 6 },
  h2: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, color: colors.text },
  note: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  warn: { fontSize: 14, color: '#8A3F0C', fontWeight: '600' },
  bad: { fontSize: 15, color: colors.danger, fontWeight: '600' },
  due: { backgroundColor: colors.primarySoft, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 },
  big: { fontSize: 24, lineHeight: 32, fontWeight: '600', color: colors.text },
});
