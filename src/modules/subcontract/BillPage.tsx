import { useCallback, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, PERMS } from '../../shared/permissions';
import { saveBlob } from '../../shared/download';
import { formatDate, formatNumber, parseNumber } from '../../shared/format';
import { downloadCsv } from '../../shared/tableExport';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { Dialog } from '../../shared/ui/Dialog';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Lines, List, Panel, Progress as Bar, Row, Split, Steps, Two, useWide, type Fact, type Step } from '../../shared/ui/page';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { approvalApi } from '../approval/api/approvalApi';
import { type Act, ActionPage, b, noCode, QtyBox, rupees } from '../inventory/blocks';
import { useAction, useData } from '../inventory/ui';
import { openPrint } from '../invoice/invoiceApi';
import { projectApi } from '../project/api/projectApi';
import { AttachmentList, pickAttachment } from '../requisition/components/Attachments';
import { MakeBillForm, PayForm, PriceForm, WorkDoneForm } from './BillForms';
import { PAY_MODE, subcontractApi, type WoLine } from './subcontractApi';
import { acceptedQty, billChip, billsOf, doneWords, orderChip, toCheck, workChip } from './words';
import { useIsOwner } from '../../shared/useIsOwner';

const SHOWN_BILLS = 3; // bill columns beside each other; the older ones are in the list below
const half = { flexGrow: 1, flexBasis: 300 };
const less = (n: number) => `−${rupees(n)}`;

// One work order of a contractor: the work to check, its bills, what is to be paid and the papers.
// Opened from a bill it shows that bill, otherwise the newest one.
export function BillPage({ orderId, billId, onBack, onBill, onContractor }: { orderId?: string; billId?: string; onBack: () => void; onBill: (id: string) => void; onContractor: (id: string) => void }) {
  const owner = useIsOwner();
  const { user } = useAuth();
  const wide = useWide(768);
  const pm = can(user, PERMS.PROJECT_MANAGE);
  const site = pm || can(user, PERMS.RECEIVING_RECORD);
  const finance = can(user, PERMS.SUPPLIER_INVOICE_VERIFY) || pm;
  const { data, error, reload } = useData(useCallback(async () => {
    const chosen = billId ? await subcontractApi.certificate(billId) : null;
    const order = await subcontractApi.workOrder(chosen?.workOrderId ?? orderId!);
    const [certs, progress, subs, projects, waiting] = await Promise.all([subcontractApi.certificates(order.projectId), subcontractApi.progress(`?workOrderId=${order.id}`), subcontractApi.subcontractors(), projectApi.list().catch(() => []), can(user, PERMS.APPROVAL_ACT) ? approvalApi.pending(order.projectId).catch(() => []) : []]);
    const bills = billsOf(certs.filter((c) => c.workOrderId === order.id));
    const bill = chosen ?? (bills.length ? await subcontractApi.certificate(bills.at(-1)!.id) : null);
    return { order, bills, bill, progress, waiting, contractor: subs.find((x) => x.id === order.subcontractorId)?.name ?? '', project: noCode(projects.find((p) => p.id === order.projectId)?.name) };
  }, [orderId, billId, user]));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [form, setForm] = useState<'' | 'work' | 'bill' | 'pay' | 'wrong' | 'back'>('');
  const [note, setNote] = useState('');
  const [good, setGood] = useState<Record<string, string>>({});
  if (error) return <AppScreen title="Contractor" onBack={onBack}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title="Contractor" onBack={onBack}><ActivityIndicator /></AppScreen>;

  const { order, bills, bill, progress, contractor } = data;
  const close = () => { setForm(''); setNote(''); setProblem(''); };
  const lineOf = (id: string) => order.lines.find((l) => l.id === id);
  const billName = bill ? `Bill ${bills.findIndex((c) => c.id === bill.id) + 1}` : '';
  const left = progress.filter(toCheck);
  const checking = billId ? undefined : left[0];
  const billed = (lineId: string, id: string) => bills.find((c) => c.id === id)?.lines?.filter((l) => l.lineId === lineId).reduce((a, l) => a + l.qty, 0) ?? 0;
  const unbilled = order.lines.some((l) => l.approvedQty - bills.reduce((a, c) => a + billed(l.id, c.id), 0) > 1e-9);
  const request = bill?.status === 'pending_approval' ? data.waiting.find((r) => r.transactionType === 'work_certificate' && r.transactionNumber === bill.number) : undefined;

  const print = () => run('print', async () => openPrint((await (bill && billId ? subcontractApi.certificatePrintLink(bill.id) : subcontractApi.workOrderPrintLink(order.id))).url));
  const decide = (action: 'approve' | 'send_back', comment?: string) => run(action, () => approvalApi.act(request!.id, action, comment));
  // The owner's one Approve: checked and approved together, unless checking already approved it.
  const approveWork = async (id: string, status: string) => {
    const qty = parseNumber(good[id] ?? '') ?? undefined;
    if (owner && status === 'submitted' && (await subcontractApi.review(id, 'verify', qty))?.status === 'approved') return;
    await subcontractApi.review(id, owner || status === 'verified' ? 'approve' : 'verify', qty);
  };
  const check = () => { const p = checking!; return run('check', () => approveWork(p.id, p.status)); };
  const sendAgain = async (id: string, qty: number) => {
    const done = await subcontractApi.correct(id, { qty: parseNumber(good[id] ?? '') ?? qty });
    if (owner && (done?.status === 'submitted' || done?.status === 'verified')) await approveWork(id, done.status);
  };
  const needNote = async (key: string, fn: () => Promise<unknown>) => { if (!note.trim()) return setProblem('Write what is to be corrected'); if (await run(key, fn)) close(); };
  const photos = (id: string, ids: string[]) => run('photos', async () => { for (const [i, photo] of ids.entries()) if (!saveBlob(await subcontractApi.progressPhoto(id, photo), `photo-${i + 1}.jpg`)) throw new Error('Open this on the web to see the photos.'); });

  const mayCheck = checking && checking.status !== 'correction_requested' && (checking.status === 'submitted' ? site : pm);
  // One main button: what waits first. The others stay beside it.
  const main: Act[] = [
    ...(request ? [{ title: 'Ask To Correct', onPress: () => setForm('back'), testID: 'bill-back' }, { title: `Approve ${billName}`, icon: 'check' as const, onPress: () => decide('approve'), loading: busy === 'approve', testID: 'bill-approve' }] : []),
    ...(mayCheck ? [{ title: 'Not Right', onPress: () => setForm('wrong'), testID: 'prog-sendback' }, { title: owner ? 'Approve' : checking.status === 'verified' ? 'Approve Work' : 'Work Is Good', icon: 'check' as const, onPress: check, loading: busy === 'check', testID: owner || checking.status === 'verified' ? 'prog-approve' : 'prog-verify' }] : []),
    ...(pm && order.status === 'approved' && !checking && !request && (unbilled || !billId) ? [{ title: `Make Bill ${bills.length + 1}`, onPress: () => setForm('bill'), testID: 'certify-open' }] : []),
    ...(finance && bill?.status === 'approved' && bill.outstanding > 0 && !checking ? [{ title: `Pay ${billName}`, onPress: () => setForm('pay'), testID: 'cert-pay-open' }] : []),
  ];
  const lead = request ? 'bill-approve' : mayCheck ? 'prog-verify,prog-approve' : unbilled && !billId ? 'certify-open' : 'cert-pay-open';
  const canEnter = order.status === 'approved' && site && order.lines.some((l) => l.enteredQty < l.qty);
  const table = () => ({ title: `${order.number}, ${contractor}`, head: ['Work', 'Unit', 'Agreed', ...bills.map((_, i) => `Bill ${i + 1}`), 'Rate', 'This Bill'], rows: order.lines.map((l) => [l.description, l.unit, l.qty, ...bills.map((c) => billed(l.id, c.id)), l.rate, bill ? billed(l.id, bill.id) * l.rate : '']) });
  const actions: Act[] = [
    ...(wide ? [{ title: 'Excel', icon: 'download' as const, onPress: () => { downloadCsv(`${order.number}.csv`, table()); }, testID: 'bill-excel' }, { title: 'PDF', icon: 'download' as const, onPress: print, loading: busy === 'print', testID: billId ? 'cert-print' : 'wo-print' }] : []),
    ...(canEnter && !checking && !request && !billId ? [{ title: 'Add Work Done', onPress: () => setForm('work'), testID: 'wo-enter' }] : []),
    ...main.map((a) => ({ ...a, primary: lead.split(',').includes(a.testID!) })),
  ];

  const recent = bills.slice(-SHOWN_BILLS);
  const columns: Column<WoLine>[] = [
    { key: 'work', label: 'Work', width: 240, render: (l) => { const r = bill?.lines.find((x) => x.lineId === l.id); return r?.reportedQty != null && r.reportedQty !== r.qty ? <Two title={l.description} sub={`${formatNumber(r.qty)} of ${formatNumber(r.reportedQty)} ${l.unit} told by the contractor`} /> : l.description; } },
    { key: 'agreed', label: 'Agreed', width: 110, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
    ...(bills.length ? recent.map((c): Column<WoLine> => ({ key: c.id, label: `Bill ${bills.indexOf(c) + 1}`, width: 90, align: 'right', render: (l) => formatNumber(billed(l.id, c.id)) })) : [{ key: 'done', label: 'Checked', width: 100, align: 'right', render: (l: WoLine) => formatNumber(l.approvedQty) } as Column<WoLine>]),
    { key: 'rate', label: 'Rate', width: 100, align: 'right', render: (l) => rupees(l.rate) },
    bill ? { key: 'this', label: 'This Bill', width: 130, align: 'right', render: (l) => rupees(billed(l.id, bill.id) * l.rate), total: (rows) => rupees(rows.reduce((a, l) => a + billed(l.id, bill.id) * l.rate, 0)) }
      : { key: 'amount', label: 'Amount', width: 130, align: 'right', render: (l) => rupees(l.value), total: (rows) => rupees(rows.reduce((a, l) => a + l.value, 0)) },
  ];
  const pct = (n: number) => (bill?.gross ? `${formatNumber(Math.round((n / bill.gross) * 1000) / 10)}%` : '');
  const toPay: Fact[] = bill ? [
    ...bill.extraLines.map((x) => ({ label: x.description, value: rupees(x.amount) })),
    { label: 'This bill', value: rupees(bill.gross) },
    ...(bill.gstAmount ? [{ label: `GST ${bill.gstPct}%`, value: rupees(bill.gstAmount) }] : []),
    ...(bill.retention ? [{ label: `Keep back ${pct(bill.retention)}`, value: less(bill.retention) }] : []),
    ...(bill.advanceRecovery ? [{ label: 'Advance given before', value: less(bill.advanceRecovery) }] : []),
    ...(bill.tdsAmount ? [{ label: `TDS ${bill.tdsPct}%`, value: less(bill.tdsAmount) }] : []),
    ...bill.otherDeductions.map((d) => ({ label: d.label, value: less(d.amount) })),
    { label: 'Pay now', value: rupees(bill.net) },
    ...(bill.paid ? [{ label: 'Paid', value: rupees(bill.paid) }, { label: 'Left to pay', value: rupees(bill.outstanding) }] : []),
  ] : [];
  const kept = bills.reduce((a, c) => a + c.retention, 0);
  // The first step that is not finished is the one now.
  const legs = [
    { done: order.lines.some((l) => l.enteredQty > 0), label: 'Work Done', right: doneWords(order, 'enteredQty') },
    { done: !left.length && order.approvedValue > 0, label: 'Checked At Site', right: order.approvedValue ? doneWords(order) : undefined },
    { done: bill?.status === 'approved', label: bill ? `Approve ${billName}` : 'Approve Bill', right: request ? 'Your Turn' : bill?.status === 'pending_approval' ? 'Waiting' : undefined },
    { done: bill?.paymentStatus === 'paid', label: 'Paid', sub: bill?.paymentStatus === 'paid' && bill.payments.length ? formatDate(bill.payments.at(-1)!.date) : undefined },
  ];
  const now = legs.findIndex((x) => !x.done);
  const steps: Step[] = legs.map(({ done, ...x }, i) => ({ ...x, state: done && (now < 0 || i < now) ? 'done' : i === now ? 'now' : 'later' }));
  const label = (d: { label?: string | null; name: string }) => (d.label ? `${d.label}, ${d.name}` : d.name);
  const attach = (what: 'order' | 'bill') => run(what, async () => { const f = await pickAttachment(); if (!f) return; if (what === 'bill') await subcontractApi.addCertificateAttachment(bill!.id, f, 'Contractor bill'); else await subcontractApi.addWorkOrderAttachment(order.id, f, 'Work order paper'); });
  const before = progress.filter((p) => !toCheck(p));
  const checkedLine = checking ? lineOf(checking.lineId) : undefined;

  return (
    <ActionPage title={wide ? `${order.number}, ${contractor}` : contractor} onBack={onBack} testID={billId ? 'cert-detail' : 'wo-detail'} actions={actions} crumbs={[{ label: data.project || 'Contractors', onPress: onBack }, { label: contractor }]}>
      {problem && !form ? <ErrorBanner message={problem} testID="sc-problem" /> : null}
      <Split
        width={300}
        main={(
          <>
            {wide ? null : <Panel title={order.number} right={<Text style={b.bold}>{doneWords(order)}</Text>}><Bar value={order.progressPct} /></Panel>}
            {order.status !== 'approved' ? <Row><StatusChip {...orderChip(order)} testID="wo-stage" /></Row> : null}
            {checking ? (
              <Panel title="Check This Work" note={left.length > 1 ? `${left.length - 1} more to check after this` : undefined} testID={`prog-${checking.id}`}>
                <Lines items={[
                  { label: 'Fixed', value: `${formatNumber(checking.verifiedQty ?? checking.qty)} ${checkedLine?.unit ?? ''}`, sub: checkedLine?.description },
                  ...(checking.location ? [{ label: 'Place', value: checking.location }] : []),
                  { label: 'Date', value: formatDate(checking.date) },
                  ...(checking.labourCount != null ? [{ label: 'People', value: String(checking.labourCount) }] : []),
                  ...(checking.remarks ? [{ label: 'Note', value: checking.remarks }] : []),
                  { label: 'Photos', value: String(checking.photoIds?.length ?? 0) },
                  { label: 'Status', value: workChip(checking).label, bad: checking.status === 'correction_requested', sub: checking.status === 'correction_requested' ? checking.history.at(-1)?.note : undefined },
                  { label: checking.status === 'correction_requested' ? 'Correct quantity' : 'Good quantity', value: <QtyBox label="Good quantity" placeholder={String(checking.verifiedQty ?? checking.qty)} value={good[checking.id] ?? ''} onChangeText={(v) => setGood({ ...good, [checking.id]: v })} testID="prog-qty" /> },
                ]} />
                {checking.photoIds?.length ? <Button title="See Photos" variant="outline" onPress={() => photos(checking.id, checking.photoIds!)} loading={busy === 'photos'} testID="prog-photos" /> : null}
                {checking.status === 'correction_requested' && site ? <Button title={owner ? 'Approve' : 'Send Again'} onPress={() => run('again', () => sendAgain(checking.id, checking.qty))} loading={busy === 'again'} testID="prog-resubmit" /> : null}
              </Panel>
            ) : null}
            {wide || !checking ? <DataTable columns={columns} rows={order.lines} keyOf={(l) => l.id} testID={billId ? 'cert-lines' : 'wo-lines'} footLabel={bill ? 'Before Cuts' : 'Total'} /> : null}
            {order.status === 'draft' && pm ? <PriceForm order={order} onDone={reload} /> : null}
            {checking && !wide ? null : (
              <Row>
                {bill ? <Panel title="To Pay" style={half} right={<StatusChip {...billChip(bill)} testID="cert-paystatus" />} testID="cert-totals"><Lines items={toPay} /></Panel> : null}
                <Panel title="Papers" style={half} testID="bill-papers">
                  {order.documents.length || bill?.documents.length ? null : <Text style={b.small}>No papers added yet.</Text>}
                  <AttachmentList items={order.documents.map((d) => ({ ...d, name: label(d) }))} onError={setProblem} fetchFile={(a) => subcontractApi.workOrderAttachment(order.id, a.id)} />
                  {bill ? <AttachmentList items={bill.documents.map((d) => ({ ...d, name: label(d) }))} onError={setProblem} fetchFile={(a) => subcontractApi.certificateAttachment(bill.id, a.id)} /> : null}
                  {bill?.invoiceNo ? <Text style={b.small}>Contractor bill number {bill.invoiceNo}{bill.invoiceDate ? `, ${formatDate(bill.invoiceDate)}` : ''}</Text> : null}
                  <Row>
                    {pm ? <Button title="Add Work Order Paper" variant="outline" onPress={() => attach('order')} loading={busy === 'order'} testID="wo-doc-upload" /> : null}
                    {finance && bill ? <Button title="Add Contractor Bill" variant="outline" onPress={() => attach('bill')} loading={busy === 'bill'} testID="cert-attach" /> : null}
                  </Row>
                </Panel>
              </Row>
            )}
            {bill?.payments.length ? (
              <List title="Payments" items={bill.payments.map((p) => ({
                key: String(p.index), testID: `cert-pay-${p.index}`, title: `${rupees(p.amount)}, ${PAY_MODE[p.mode]}`, sub: [formatDate(p.date), p.reference, p.proofId ? 'Proof added' : ''].filter(Boolean).join(', '),
                right: <Row>{finance && !p.proofId ? <Button title="Add Proof" variant="outline" onPress={() => run(`proof-${p.index}`, async () => { const f = await pickAttachment(); if (f) await subcontractApi.addPaymentProof(bill.id, p.index, f); })} testID={`cert-proof-${p.index}`} /> : null}<Button title="Voucher" variant="outline" onPress={() => run(`v-${p.index}`, async () => openPrint((await subcontractApi.voucherLink(bill.id, p.index)).url))} testID={`cert-voucher-${p.index}`} /></Row>,
              }))} />
            ) : null}
            {before.length ? <List title="Checked Before" testID="prog-before" items={before.map((p) => ({ key: p.id, title: `${formatNumber(acceptedQty(p))} ${lineOf(p.lineId)?.unit ?? ''}, ${lineOf(p.lineId)?.description ?? ''}`, sub: [formatDate(p.date), p.location].filter(Boolean).join(', '), right: <StatusChip {...workChip(p)} /> }))} /> : null}
          </>
        )}
        side={(
          <>
            <Panel title="Where It Is">
              <Steps items={steps} testID="bill-steps" />
              <Lines items={[
                { label: 'Work order', value: rupees(order.value) },
                ...(order.quotedValue > order.value ? [{ label: 'Saved on the first price', value: rupees(order.quotedValue - order.value) }] : []),
                { label: 'Billed so far', value: rupees(bills.reduce((a, c) => a + c.gross, 0)) },
                { label: 'Kept back so far', value: rupees(kept) },
              ]} testID="wo-values" />
              <Button title="Contractor Details" variant="outline" onPress={() => onContractor(order.subcontractorId)} testID="wo-contractor" />
              {wide ? null : <Button title="PDF" icon="download" variant="outline" onPress={print} loading={busy === 'print'} testID="bill-pdf" />}
            </Panel>
            {bills.length > 1 || (billId && bills.length) ? <List title="Bills" items={bills.map((c, i) => ({ key: c.id, title: `Bill ${i + 1}, ${rupees(c.gross)}`, sub: formatDate(c.createdAt), right: <StatusChip {...billChip(c)} />, onPress: () => onBill(c.id), testID: `wo-cert-${c.number}`, on: c.id === bill?.id }))} /> : null}
            {order.terms || order.description || order.history.length ? (
              <Panel title="Terms And Price Changes">
                {order.description ? <Text style={b.text}>{order.description}</Text> : null}
                {order.terms ? <Text style={b.text}>{order.terms}</Text> : null}
                <Lines items={order.history.map((h) => ({ label: h.reason, value: rupees(h.lines.reduce((a, l) => a + l.qty * l.rate, 0)), sub: `Price before ${formatDate(h.at)}`, testID: `wo-hist-${h.revision}` }))} />
              </Panel>
            ) : null}
          </>
        )}
      />
      {form === 'work' ? <WorkDoneForm order={order} onClose={close} onDone={() => { close(); void reload(); }} /> : null}
      {form === 'bill' ? <MakeBillForm orderId={order.id} name={`Bill ${bills.length + 1}`} onClose={close} onDone={() => { close(); void reload(); }} /> : null}
      {form === 'pay' && bill ? <PayForm bill={bill} name={billName} onClose={close} onDone={() => { close(); void reload(); }} /> : null}
      {form === 'wrong' && checking ? (
        <Dialog title="What Is Not Right" onClose={close} testID="prog-wrong" footer={<><Button title="Reject" variant="outline" onPress={() => needNote('reject', () => subcontractApi.review(checking.id, 'reject', undefined, note.trim()))} testID="prog-reject" /><Button title="Send Back" onPress={() => needNote('sendback', () => subcontractApi.review(checking.id, 'request_correction', undefined, note.trim()))} loading={busy === 'sendback'} testID="prog-sendback-save" /></>}>
          {problem ? <ErrorBanner message={problem} /> : null}
          <TextField label="What To Correct" value={note} onChangeText={setNote} multiline testID="prog-note" />
        </Dialog>
      ) : null}
      {form === 'back' ? (
        <Dialog title="Ask To Correct" onClose={close} testID="bill-back-form" footer={<><Button title="Cancel" variant="outline" onPress={close} /><Button title="Send Back" onPress={() => needNote('send_back', () => approvalApi.act(request!.id, 'send_back', note.trim()))} loading={busy === 'send_back'} testID="bill-back-save" /></>}>
          {problem ? <ErrorBanner message={problem} /> : null}
          <TextField label="What To Correct" value={note} onChangeText={setNote} multiline testID="bill-back-note" />
        </Dialog>
      ) : null}
    </ActionPage>
  );
}
