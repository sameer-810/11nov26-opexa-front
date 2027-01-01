import { useCallback, useState, type ReactNode } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, formatNumber } from '../../../shared/format';
import { downloadCsv, printGrid, type Grid } from '../../../shared/tableExport';
import { useIsSimple } from '../../../shared/uiMode';
import { colors, radius } from '../../../shared/designSystem';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { DataTable } from '../../../shared/ui/DataTable';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Panel, Split, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { approvalApi, type PendingApproval } from '../../approval/api/approvalApi';
import { useDecision } from '../../approval/useDecision';
import { challanApi } from '../../deliveryChallan/api/challanApi';
import { CHALLAN_STATUS, type DeliveryChallan } from '../../deliveryChallan/types';
import { errText } from '../../inventory/ui';
import { openPrint } from '../../invoice/invoiceApi';
import { GiveMaterial } from '../../material/components/GiveMaterial';
import { Strip } from '../../project/components/BoqFrame';
import { SetReminder } from '../../reminder/SetReminder';
import { stockPlanApi, type StockPlanLine } from '../../stockPlan/stockPlanApi';
import { StockAvailabilityPanel } from '../../stockPlan/StockAvailabilityPanel';
import { requisitionApi } from '../api/requisitionApi';
import { AttachmentList, pickImage } from '../components/Attachments';
import { CloseRequest, type Page } from '../components/CloseRequest';
import { IssueSheet, issueGrid } from '../components/IssueSheet';
import { RequestAnswer } from '../components/RequestAnswer';
import { RequestForm } from '../components/RequestForm';
import { RequestLines } from '../components/RequestLines';
import { nonBoqLast } from '../components/mrLines';
import { RequestHistory, RequestSteps, useTimeline } from '../components/RequisitionTimeline';
import { SimpleRequestLines, SimpleRequestStatus } from '../simple/RequestStatus';
import { dayMonth, items, STAGES, stageOf, STATUS_WORD } from '../stage';
import type { IssueSheet as Sheet, Requisition } from '../types';
import { Blockers } from '../../../shared/ui/Blockers';
import { requisitionBlockers } from '../blockers';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'RequisitionDetail'>;

// The request itself as plain rows, for Excel before anything has come.
const requestGrid = (r: Requisition): Grid => ({
  title: r.number, head: ['No.', 'BOQ Line', 'Material', 'Specification', 'Make', 'Unit', 'Asked', 'Approved', 'Remark'],
  rows: nonBoqLast(r.lines, (l) => !l.workOrderItemId).map((l, i) => [i + 1, l.workOrderItemId ? l.serialNo : 'Non-BOQ', l.description, l.specification ?? '', l.make ?? '', l.unit, l.qtyRequested, l.status === 'rejected' ? 0 : l.qtyApproved ?? '', l.remark ?? '']),
});

export function RequisitionDetailScreen({ navigation, route }: Props) {
  const owner = useIsOwner();
  const { id, justCreated, draftSaved, attachFailed } = route.params;
  const { user } = useAuth();
  const simple = useIsSimple();
  const wide = useWide(700);
  const [req, setReq] = useState<Requisition | null>(null);
  const [challans, setChallans] = useState<DeliveryChallan[]>([]);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [sheetError, setSheetError] = useState('');
  const [waiting, setWaiting] = useState<PendingApproval | null>(null); // this request, when it waits for my answer
  const [stock, setStock] = useState<StockPlanLine[]>([]);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [view, setView] = useState<'page' | 'form' | 'close'>('page');
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const [giving, setGiving] = useState<{ itemId?: string } | null>(null);
  const [done, setDone] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await requisitionApi.get(id);
      setReq(r);
      if (r.status === 'open') requisitionApi.issues(id).then((x) => { setSheet(x?.lines ? x : null); setSheetError(''); }).catch((e) => setSheetError(errText(e)));
      if (r.status === 'pending_approval' && can(user, PERMS.APPROVAL_ACT)) {
        // The list only helps to answer on this page; the Approvals page has the same request.
        const mine = await approvalApi.pending(r.projectId).then((all) => all.find((a) => a.transactionType === 'requisition' && a.transactionNumber === r.number && a.status === 'pending') ?? null).catch(() => null);
        setWaiting(mine);
        if (mine) stockPlanApi.get(id).then((p) => setStock(p?.lines ?? [])).catch(() => undefined);
      } else setWaiting(null);
      setChallans(await challanApi.list({ requisitionId: id }).catch(() => []));
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [id, user]);
  // Reloaded when coming back from "Material received" or a challan.
  useFocusEffect(useCallback(() => void load(), [load]));
  const x = useDecision(waiting, (problem, action) => { setDone(problem ? '' : owner && action === 'approve' ? `${req?.number} is approved.` : 'Your answer is saved.'); if (problem) setError(problem); void load(); });
  const time = useTimeline(id, `${req?.status}:${challans.map((c) => c.status).join(',')}:${sheet?.lines.reduce((t, l) => t + l.issues.length, 0) ?? 0}`);

  if (loadError) return <AppScreen title="Material Request" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={loadError} onRetry={load} /></AppScreen>;
  if (!req) return <AppScreen title="Material Request" onBack={() => navigation.navigate('Dashboard')}><Skeleton kind="record" /></AppScreen>;

  // Lot-wise receipts per line: each challan (oldest first) with what it brought and its state.
  const lotsOf = (lineId: string) => [...challans].reverse().filter((c) => c.status !== 'cancelled').flatMap((c) => c.lines.filter((l) => l.requisitionLineId === lineId)
    .map((l) => `${c.number} ${formatNumber(l.qty)}${c.status === 'pending_confirmation' ? ' (waiting)' : ''}`));
  const mine = req.raisedBy.id === user?.id;
  const mayAsk = can(user, PERMS.REQUISITION_CREATE);
  const buyer = can(user, PERMS.PURCHASE_MANAGE);
  const canCancel = (req.status === 'open' && (mine || can(user, PERMS.PROJECT_MANAGE))) || (['draft', 'sent_back'].includes(req.status) && mine);
  // More material found after sending: a new request linked to this one (this one is never changed).
  const canAddMore = ['pending_approval', 'open'].includes(req.status) && mayAsk;
  // Site / store staff record material received on an approved request (Q7).
  const canReceive = req.status === 'open' && !req.closedAt && [PERMS.PROJECT_MANAGE, PERMS.STORE_MANAGE, PERMS.RECEIVING_RECORD].some((p) => can(user, p)) && req.lines.some((l) => (l.receivable ?? 0) > 0);
  // Purchaser, store, managers and approvers see the stock position (Q13); the purchaser / store act on it.
  const seesStock = !waiting && !['cancelled', 'rejected'].includes(req.status) && [PERMS.PURCHASE_MANAGE, PERMS.STORE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.APPROVAL_ACT].some((p) => can(user, p));
  // Close MR: the requester, the store, the purchaser or a manager (the server checks again).
  const canClose = req.status === 'open' && !req.closedAt && (mine || [PERMS.PROJECT_MANAGE, PERMS.STORE_MANAGE, PERMS.PURCHASE_MANAGE].some((p) => can(user, p)));
  const rejected = req.lines.filter((l) => l.status === 'rejected').length;
  const canResubmit = (['sent_back', 'rejected'].includes(req.status) || (req.status === 'open' && rejected > 0)) && mine && mayAsk;
  const canBuy = buyer && req.status === 'open' && !req.closedAt && req.lines.some((l) => (l.toOrder ?? 0) > 0);
  const canGive = Boolean(sheet?.lines.some((l) => l.canGive && l.leftInStore > 0));
  const came = Boolean(sheet?.lines.some((l) => l.received > 0));
  const canEditLineImages = mine && ['draft', 'pending_approval', 'sent_back'].includes(req.status);
  const sent = req.status !== 'draft';

  const print = async () => {
    setError('');
    try { openPrint((await requisitionApi.printLink(req.id)).url); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not open the print'); }
  };
  const excel = () => { downloadCsv(`${req.number}.csv`, came && sheet ? issueGrid(sheet) : requestGrid(req)); };
  const pdf = () => { if (came && sheet && view === 'page') printGrid(issueGrid(sheet)); else void print(); };
  const doCancel = async () => {
    if (reason.trim().length < 3) return setReasonError('Give a reason');
    setBusy(true);
    setError('');
    try {
      setReq(await requisitionApi.cancel(id, reason.trim()));
      setCancelling(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  const addLineImage = async (lineId: string) => {
    const image = await pickImage();
    if (!image) return;
    setError('');
    try { setReq(await requisitionApi.addLineImage(req.id, lineId, image)); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not upload image'); }
  };
  const removeLineImage = async (lineId: string, imageId: string) => {
    setError('');
    try { setReq(await requisitionApi.removeLineImage(req.id, lineId, imageId)); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not remove image'); }
  };

  const go = {
    correct: () => navigation.navigate('NewRequisition', { projectId: req.projectId, requisitionId: req.id }),
    receive: () => navigation.navigate('MaterialReceived', { requisitionId: req.id }),
    order: () => navigation.navigate('NewPurchaseOrder', { requisitionId: req.id }),
    more: () => navigation.navigate('NewRequisition', { projectId: req.projectId, parentId: req.id }),
    back: () => navigation.navigate('Requisitions', { projectId: req.projectId }),
  };
  const grow = wide ? undefined : styles.flex;
  const page: Page = (p) => <AppScreen {...p} testID="requisition-detail-screen">{p.children}</AppScreen>;
  if (view === 'close') return <CloseRequest req={req} page={page} onKeep={() => setView('page')} onClosed={(r) => { setReq(r); setView('page'); void load(); }} />;
  if (view === 'form') {
    const files = (
      <>
        <Button title="Excel" icon="download" variant="outline" onPress={() => { downloadCsv(`${req.number}.csv`, requestGrid(req)); }} style={grow} testID="form-excel" />
        <Button title="PDF" icon="download" onPress={() => void print()} style={grow} testID="form-pdf" />
        {wide ? <Button title="Print" variant="outline" onPress={() => void print()} testID="form-print" /> : null}
        {wide ? <Button title="Back To The Request" variant="outline" onPress={() => setView('page')} testID="form-back" /> : null}
      </>
    );
    return page({
      title: req.number, help: wide ? 'The request on the company form. Print it or save it as Excel or PDF.' : 'Save the request as Excel or PDF.', right: wide ? files : undefined, footer: wide ? undefined : files, onBack: () => setView('page'),
      children: <>{error ? <ErrorBanner message={error} /> : null}{wide ? null : <Panel><View style={styles.between}><Text style={styles.b}>{items(req.lines.length)}</Text><StatusChip label={STATUS_WORD[req.status]} tone={req.status === 'open' ? 'success' : 'neutral'} /></View></Panel>}<RequestForm requisitionId={req.id} /></>,
    });
  }

  // The one main button: the next thing this person can do. The others stay in "More" below.
  type Act = { key: string; title: string; onPress: () => void; testID: string; icon?: 'check' | 'edit' };
  const acts: Act[] = [
    ...(req.status === 'draft' && mine ? [{ key: 'draft', title: owner ? 'Finish And Approve' : 'Finish And Send', onPress: go.correct, testID: 'req-continue-draft' }] : []),
    ...(canResubmit ? [{ key: 'correct', title: req.status === 'open' ? `Correct ${rejected} Rejected Line${rejected === 1 ? '' : 's'}` : owner ? 'Correct And Approve' : 'Correct And Send Again', onPress: go.correct, testID: 'req-resubmit', icon: 'edit' as const }] : []),
    ...(canGive ? [{ key: 'give', title: !wide && sheet ? `Give Material, Issue ${sheet.issueCount + 1}` : 'Give Material', onPress: () => setGiving({}), testID: 'req-give' }] : []),
    ...(canBuy ? [{ key: 'order', title: 'Order Now', onPress: go.order, testID: 'create-po' }] : []),
    ...(canReceive ? [{ key: 'receive', title: `Receive Delivery ${(sheet?.lots.length ?? 0) + challans.filter((c) => c.status === 'pending_confirmation').length + 1}`, onPress: go.receive, testID: 'req-material-received' }] : []),
  ];
  const [first, ...others] = waiting ? [undefined, ...acts] : acts;
  const second = !first && !waiting && canAddMore ? <Button title="Ask For More" variant="outline" onPress={go.more} style={grow} testID="req-add-more" /> : null;
  const main = waiting ? (
    <>
      <Button title="Reject All" variant="outline" onPress={() => { x.setProblem(''); x.setAsking('reject'); }} disabled={!x.detail} style={grow} testID={`reject-${waiting.id}`} />
      <Button title={x.approveTitle} icon="check" onPress={() => void x.act('approve')} loading={x.acting === 'approve'} disabled={!x.detail} style={grow} testID={`approve-${waiting.id}`} />
    </>
  ) : first ? <Button title={first.title} icon={first.icon} onPress={first.onPress} style={grow} testID={first.testID} /> : second;
  const closeButton = canClose && came ? <Button title="Close MR" variant="outline" onPress={() => setView('close')} style={grow} testID="req-close" /> : null;
  const files = sent ? <><Button title="Excel" icon="download" variant="outline" onPress={excel} testID="req-excel" /><Button title="PDF" icon="download" variant="outline" onPress={pdf} testID="req-pdf" /></> : null;

  const quiet = (title: string, onPress: () => void, testID: string) => <Button key={testID} title={title} variant="outline" onPress={onPress} testID={testID} />;
  const more: ReactNode[] = [
    ...others.filter((a): a is Act => Boolean(a)).map((a) => quiet(a.title, a.onPress, a.testID)),
    ...(canAddMore && !second ? [quiet('Ask For More', go.more, 'req-add-more')] : []),
    ...(canBuy ? [quiet('Get Quotes', () => navigation.navigate('NewRfq', { requisitionId: req.id }), 'create-rfq'), quiet('Compare Supplier Prices', () => navigation.navigate('SupplierPrices', { requisitionId: req.id }), 'compare-prices')] : []),
    ...(canReceive ? [quiet('Upload Supplier Challan', () => navigation.navigate('ChallanImport', { requisitionId: req.id }), 'req-challan-upload')] : []),
    ...(req.status === 'draft' && mine && mayAsk ? [quiet('Update From Excel', () => navigation.navigate('MrImport', { projectId: req.projectId, requisitionId: req.id }), 'req-upload-excel')] : []),
    ...(sent ? [quiet('Print The Company Form', () => setView('form'), 'req-print')] : []),
    ...(!wide && sent ? [<View key="files" style={styles.row}>{files}</View>] : []),
    ...(canClose && !came ? [quiet('Close MR', () => setView('close'), 'req-close')] : []),
    ...(waiting ? [quiet('Send Back For Changes', () => { x.setProblem(''); x.setAsking('send_back'); }, `send-back-${waiting.id}`)] : []),
    ...(canCancel ? [quiet(req.status === 'draft' ? 'Delete This Draft' : 'Cancel This Request', () => setCancelling(true), 'req-cancel')] : []),
  ];
  const steps = <RequestSteps events={time.events} status={req.status} items={items(req.lines.length)} neededBy={req.neededBy} />;
  const isNew = req.status === 'pending_approval' && !waiting;
  const stage = stageOf(req);
  const help = waiting ? 'Approve or reject each line, or approve all lines with one button. Write a reason when you reject.'
    : came ? 'See who took the material, how much and when. Each time material is given, it is a new issue.'
      : req.status === 'open' || req.status === 'rejected' ? 'The answer to your material request, line by line. Rejected lines show the reason.' : 'See where your request has reached.';

  return (
    <AppScreen
      title={justCreated && isNew ? `${req.number} Is Sent` : came && !wide ? `${req.number}, Issues` : req.number}
      help={help}
      onBack={go.back}
      right={wide ? <>{files}{closeButton}{main}</> : undefined}
      footer={!wide && (main || closeButton) ? <>{waiting ? null : closeButton}{main}</> : undefined}
      testID="requisition-detail-screen"
    >
      <Blockers items={x.detail?.blockers?.length ? x.detail.blockers : requisitionBlockers(req)} testID="req-blockers" />
      {done ? <Text style={styles.good} accessibilityLiveRegion="polite" testID="req-given">{done}</Text> : null}
      {justCreated ? <Text style={styles.good} testID="req-created">{owner && req.status === 'open' ? 'Your request is approved.' : 'Your request is sent. All levels above get the message, and one of them approves it.'}</Text> : null}
      {draftSaved ? <Text style={styles.good} testID="req-draft-saved">{owner ? 'Draft saved. It is not approved yet: finish it and approve it when it is ready.' : 'Draft saved. It is not sent yet: finish it and send it when it is ready.'}</Text> : null}
      {attachFailed ? <ErrorBanner message="The request was saved, but some files could not be uploaded." testID="req-attach-failed" /> : null}
      {error ? <ErrorBanner message={error} /> : null}
      {x.problem && !x.asking ? <ErrorBanner message={x.problem} testID="approval-problem" /> : null}
      {simple ? <SimpleRequestStatus req={req} /> : null}
      {req.status === 'draft' && mine ? <Text style={styles.text} testID="req-draft-box">{owner ? 'This is a draft. It is not approved yet, and only you can see it. It takes nothing from the BOQ until it is approved.' : 'This is a draft. It is not sent for approval, and only you can see it. It takes nothing from the BOQ until it is sent.'}</Text> : null}
      {canResubmit ? <Text style={styles.text}>{req.status === 'open' ? 'Only the rejected lines can be corrected. The approved lines stay as they are.' : `This request was sent back. Read the reason in the history, correct it and ${owner ? 'approve it' : 'send it again'}.`}</Text> : null}
      {req.status === 'cancelled' ? <Text style={styles.bad}>Cancelled: {req.cancelReason}</Text> : null}
      {req.closedAt ? <Text style={styles.b} testID="req-closed">Closed on {formatDate(req.closedAt)}{req.closeReason ? `: ${req.closeReason}` : '. All material came.'}</Text> : null}

      {!simple && req.lines.some((l) => l.variationId) ? (
        <Panel testID="req-variation-note">
          <Text style={styles.text}>Part of this request is more than the BOQ, so a BOQ change was asked for it. The request can be approved after that change is approved, or with a smaller quantity.</Text>
          <Button title="See The BOQ Sheet" variant="outline" onPress={() => navigation.navigate('ProjectDetail', { id: req.projectId })} testID="req-variations" style={styles.self} />
        </Panel>
      ) : null}
      {!wide && isNew ? steps : null}
      {waiting ? (x.detail ? <RequestAnswer x={x} stock={stock} /> : x.problem ? null : <ActivityIndicator />) : null}
      {came && sheet ? <IssueSheet sheet={sheet} onGive={(itemId) => setGiving({ itemId })} /> : null}
      {sheetError ? <Text style={styles.muted} testID="req-issues-error">Received and given quantities could not be loaded: {sheetError}</Text> : null}
      {!came && !waiting && req.status === 'open' ? (
        <Strip testID="req-answer" items={[
          { label: 'Requested By', value: `${req.raisedBy.name ?? ''}, ${dayMonth(req.createdAt)}` }, { label: 'Lines Sent', value: String(req.lines.length) },
          { label: 'Approved', value: String(req.lines.length - rejected), tone: 'good' }, { label: 'Rejected', value: rejected ? String(rejected) : 'None', tone: rejected ? 'bad' : undefined },
        ]} />
      ) : null}
      {waiting ? null : simple ? <SimpleRequestLines req={req} />
          : <RequestLines req={req} lotsOf={lotsOf} canCorrect={canResubmit} images={(l) => (
            <>
              {l.attachments?.length ? <AttachmentList items={l.attachments} onError={setError} fetchFile={(a) => requisitionApi.downloadLineImage(req.id, l.id, a.id)} /> : null}
              {canEditLineImages ? <View style={styles.row}><Button title="+ Image" variant="ghost" onPress={() => void addLineImage(l.id)} testID={`req-line-image-${l.id}`} />{l.attachments?.map((a) => <Button key={a.id} title={`Remove ${a.name}`} variant="ghost" onPress={() => void removeLineImage(l.id, a.id)} />)}</View> : null}
            </>
          )} />}
      {canResubmit && req.status === 'open' ? <Panel><Text style={styles.text}><Text style={styles.b}>What happens next.</Text> Approved lines move ahead at once. Correct the rejected lines and send them again, or leave them out.</Text></Panel> : null}

      <Split
        main={
          <>
            {seesStock ? <StockAvailabilityPanel requisitionId={req.id} onChanged={load} /> : null}
            {challans.length ? (
              <>
                <Text style={styles.b} accessibilityRole="header">Challans</Text>
                <DataTable testID="req-challans" rows={challans} keyOf={(dc) => dc.id} rowTestID={(dc) => `dc-${dc.number}`} onRowPress={(dc) => navigation.navigate('ChallanDetail', { id: dc.id })} columns={[
                  { key: 'no', label: 'Challan', width: 120, render: (dc) => dc.number },
                  { key: 'date', label: 'Date', width: 100, render: (dc) => dayMonth(dc.date) },
                  { key: 'from', label: 'Supplier', width: 160, render: (dc) => dc.supplierName || '-' },
                  { key: 'lines', label: 'Material', width: 220, render: (dc) => dc.lines.map((l) => `${l.serialNo} × ${formatNumber(l.qty)} ${l.unit}`).join(', ') },
                  { key: 'status', label: 'Status', width: 190, render: (dc) => <StatusChip label={CHALLAN_STATUS[dc.status].label} tone={CHALLAN_STATUS[dc.status].tone} testID={`dc-status-${dc.number}`} /> },
                ]} />
              </>
            ) : null}
            <RequestHistory {...time} />
          </>
        }
        side={
          <>
            {wide || !isNew ? steps : null}
            <Panel title="About This Request" right={<View style={styles.row}>{req.overBoq ? <StatusChip label="Over BOQ" tone="danger" testID="req-over-chip" /> : null}<StatusChip label={stage && stage !== 'asked' ? (req.closedAt ? 'Closed' : STAGES.find((s) => s.key === stage)?.title ?? '') : STATUS_WORD[req.status]} tone={stage === 'site' ? 'success' : req.status === 'rejected' || req.status === 'sent_back' ? 'danger' : 'info'} testID="req-status" /></View>} testID="req-info">
              <Text style={styles.text}>Asked by: {req.raisedBy.name}, {dayMonth(req.createdAt)}</Text>
              {req.deliveryAddress ? <Text style={styles.text}>Deliver to: {req.deliveryAddress}</Text> : null}
              {req.neededBy ? <Text style={styles.text}>Required by: {dayMonth(req.neededBy)}</Text> : null}
              {req.note ? <Text style={styles.text}>Remarks: {req.note}</Text> : null}
              {req.parent ? <Text style={styles.text} testID="req-parent">Additional material for <Text style={styles.link} accessibilityRole="link" onPress={() => navigation.push('RequisitionDetail', { id: req.parent?.id ?? '' })}>{req.parent.number}</Text>{req.additionalReason ? `. Why: ${req.additionalReason}` : ''}</Text> : null}
              <AttachmentList items={req.attachments ?? []} onError={setError} fetchFile={(a) => requisitionApi.downloadAttachment(req.id, a)} />
            </Panel>
            {req.additional?.length ? (
              <>
                <Text style={styles.b} accessibilityRole="header">More Material Asked Later</Text>
                <DataTable testID="req-additional-list" rows={req.additional} keyOf={(a) => a.id} rowTestID={(a) => `req-additional-${a.number}`} onRowPress={(a) => navigation.push('RequisitionDetail', { id: a.id })} columns={[
                  { key: 'no', label: 'Request', width: 100, render: (a) => a.number },
                  { key: 'date', label: 'Date', width: 90, render: (a) => dayMonth(a.createdAt) },
                  { key: 'why', label: 'Why', width: 120, render: (a) => a.reason || '-' },
                  { key: 'status', label: 'Status', width: 110, render: (a) => STATUS_WORD[a.status as keyof typeof STATUS_WORD] ?? a.status },
                ]} />
              </>
            ) : null}
            {more.length || sent ? (
              <Panel title="More">
                {more}
                {sent ? <SetReminder module="requisition" recordId={req.id} recordLabel={req.number} onOpenAll={() => navigation.navigate('Reminders', { projectId: req.projectId })} testID="req-reminder" /> : null}
              </Panel>
            ) : null}
          </>
        }
      />
      {x.asking && waiting ? (
        <Dialog title={x.asking === 'reject' ? `Reject ${req.number}` : `Send Back ${req.number}`} help={x.asking === 'reject' ? 'All lines are rejected with this reason.' : 'The person who asked can change it and send it again.'} onClose={() => x.setAsking('')}
          footer={<><Button title="Cancel" variant="outline" onPress={() => x.setAsking('')} testID="approval-ask-cancel" /><Button title={x.asking === 'reject' ? 'Reject All' : 'Send Back'} onPress={() => void x.act(x.asking || 'reject')} loading={Boolean(x.acting)} testID="approval-ask-send" /></>}>
          <TextField label="Reason" value={x.comment} onChangeText={x.setComment} error={x.problem} multiline testID="approval-comment" />
        </Dialog>
      ) : null}
      {cancelling ? (
        <Dialog title={req.status === 'draft' ? 'Delete This Draft' : `Cancel ${req.number}`} onClose={() => setCancelling(false)}
          footer={<><Button title="Keep It" variant="outline" onPress={() => setCancelling(false)} /><Button title={req.status === 'draft' ? 'Delete' : 'Cancel Request'} onPress={doCancel} loading={busy} testID="req-cancel-confirm" /></>}>
          <TextField label="Reason" value={reason} onChangeText={(v) => { setReason(v); setReasonError(''); }} error={reasonError} testID="req-cancel-reason" />
        </Dialog>
      ) : null}
      {giving ? <GiveMaterial projectId={req.projectId} requisitionId={req.id} itemId={giving.itemId} onClose={() => setGiving(null)} onGiven={(m) => { setGiving(null); setDone(m); void load(); }} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  self: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  good: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.success },
  bad: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.danger },
  link: { color: colors.primary, fontWeight: '600', textDecorationLine: 'underline', borderRadius: radius.sm },
});
