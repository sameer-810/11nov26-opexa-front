import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, formatDateTime, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { SetReminder } from '../../reminder/SetReminder';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { requisitionApi } from '../api/requisitionApi';
import { LINE_STATUS_LABEL, PURCHASE_LABEL, REQ_STATUS_LABEL, type IssueSheet as Sheet, type Requisition } from '../types';
import { IssueSheet, issueGrid } from '../components/IssueSheet';
import { GiveMaterial } from '../../material/components/GiveMaterial';
import { downloadCsv, printGrid } from '../../../shared/tableExport';
import { errText } from '../../inventory/ui';
import { AttachmentList, pickImage } from '../components/Attachments';
import { RequisitionTimeline } from '../components/RequisitionTimeline';
import { CloseRequest } from '../components/CloseRequest';
import { openPrint } from '../../invoice/invoiceApi';
import { challanApi } from '../../deliveryChallan/api/challanApi';
import { ChallanList } from '../../deliveryChallan/components/ChallanList';
import type { DeliveryChallan } from '../../deliveryChallan/types';
import { StockAvailabilityPanel } from '../../stockPlan/StockAvailabilityPanel';
import { useIsSimple } from '../../../shared/uiMode';
import { BigButton } from '../../../shared/ui/simple';
import { SimpleRequestLines, SimpleRequestStatus } from '../simple/RequestStatus';

type Props = NativeStackScreenProps<RootStackParamList, 'RequisitionDetail'>;

export function RequisitionDetailScreen({ navigation, route }: Props) {
  const { id, justCreated, draftSaved, attachFailed } = route.params;
  const { user } = useAuth();
  const simple = useIsSimple();
  const [req, setReq] = useState<Requisition | null>(null);
  const [challans, setChallans] = useState<DeliveryChallan[]>([]);
  const [loadError, setLoadError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [sheetError, setSheetError] = useState('');
  const [giving, setGiving] = useState<{ itemId?: string } | null>(null);
  const [given, setGiven] = useState('');
  const wide = useWindowDimensions().width >= 700;

  const load = useCallback(async () => {
    try {
      const r = await requisitionApi.get(id);
      setReq(r);
      if (r.status === 'open') requisitionApi.issues(id).then((x) => { setSheet(x?.lines ? x : null); setSheetError(''); }).catch((e) => setSheetError(errText(e)));
      setChallans(await challanApi.list({ requisitionId: id }).catch(() => []));
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [id]);
  // Reloaded when coming back from "Material received" or a challan.
  useFocusEffect(useCallback(() => void load(), [load]));

  // Lot-wise receipts per line: each challan (oldest first) with what it brought and its state.
  const lotsOf = (lineId: string) => [...challans].reverse().filter((c) => c.status !== 'cancelled').flatMap((c) => c.lines.filter((x) => x.requisitionLineId === lineId)
    .map((x) => `${c.number} ${formatNumber(x.qty)}${c.status === 'pending_confirmation' ? ' (waiting)' : ''}`));
  const back = () => (req ? navigation.navigate('Requisitions', { projectId: req.projectId }) : navigation.navigate('Dashboard'));
  if (loadError) return <AppScreen title="Material request" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={loadError} onRetry={load} /></AppScreen>;
  if (!req) return <AppScreen title="Material request" onBack={() => navigation.navigate('Dashboard')}><ActivityIndicator /></AppScreen>;

  const mine = req.raisedBy.id === user?.id;
  const canCancel = (req.status === 'open' && (mine || can(user, PERMS.PROJECT_MANAGE))) || (req.status === 'draft' && mine);
  // More material found after sending: a new request linked to this one (this one is never changed).
  const canAddMore = ['pending_approval', 'open'].includes(req.status) && can(user, PERMS.REQUISITION_CREATE);
  // Site / store staff record material received on an approved request (Q7).
  const canReceive = req.status === 'open' && !req.closedAt && [PERMS.PROJECT_MANAGE, PERMS.STORE_MANAGE, PERMS.RECEIVING_RECORD].some((p) => can(user, p)) && req.lines.some((l) => (l.receivable ?? 0) > 0);
  // Purchaser, store, managers and approvers see the stock position (Q13); the purchaser / store act on it.
  const seesStock = !['cancelled', 'rejected'].includes(req.status) && [PERMS.PURCHASE_MANAGE, PERMS.STORE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.APPROVAL_ACT].some((p) => can(user, p));
  // Close MR: the requester, the store, the purchaser or a manager (the server checks again).
  const canClose = req.status === 'open' && !req.closedAt && (mine || [PERMS.PROJECT_MANAGE, PERMS.STORE_MANAGE, PERMS.PURCHASE_MANAGE].some((p) => can(user, p)));
  const print = async () => {
    setError('');
    try {
      openPrint((await requisitionApi.printLink(req.id)).url);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open the print');
    }
  };
  const canResubmit = (req.status === 'sent_back' || (req.status === 'open' && req.lines.some((l) => l.status === 'rejected'))) && req.raisedBy.id === user?.id && can(user, PERMS.REQUISITION_CREATE);

  const canGive = Boolean(sheet?.lines.some((l) => l.canGive && l.leftInStore > 0));
  const giveButton = canGive ? <Button title="Give Material" onPress={() => setGiving({})} style={wide ? undefined : styles.flex} testID="req-give" /> : null;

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
  const canEditLineImages = mine && ['draft', 'pending_approval', 'sent_back'].includes(req.status);

  return (
    <AppScreen
      title={req.number}
      subtitle={`${req.projectCode} · ${req.projectName} · by ${req.raisedBy.name} · ${formatDateTime(req.createdAt)}`}
      onBack={back}
      right={
        <View style={styles.row}>
          {req.overBoq ? <StatusChip label="Over BOQ" tone="danger" testID="req-over-chip" /> : null}
          <StatusChip
            label={req.status !== 'open' ? REQ_STATUS_LABEL[req.status] ?? req.status : req.purchaseStatus ? PURCHASE_LABEL[req.purchaseStatus] : 'Open'}
            tone={req.purchaseStatus === 'ordered' || req.purchaseStatus === 'received' ? 'success' : req.status === 'cancelled' ? 'neutral' : 'info'}
            testID="req-status"
          />
          {sheet ? <Button title="Excel" variant="outline" onPress={() => { downloadCsv(`${req.number}.csv`, issueGrid(sheet)); }} testID="req-excel" /> : null}
          {sheet ? <Button title="PDF" variant="outline" onPress={() => { printGrid(issueGrid(sheet)); }} testID="req-pdf" /> : null}
          {wide ? giveButton : null}
        </View>
      }
      footer={!wide && giveButton ? giveButton : undefined}
      testID="requisition-detail-screen"
    >
      {given ? <View style={styles.ok} accessibilityLiveRegion="polite"><Text style={styles.okText} testID="req-given">{given}</Text></View> : null}
      {justCreated ? (
        <View style={styles.ok} testID="req-created">
          <Text style={styles.okText}>Request sent. The purchaser has been notified.</Text>
        </View>
      ) : null}
      {draftSaved ? (
        <View style={styles.ok} testID="req-draft-saved">
          <Text style={styles.okText}>Draft saved. It is not sent yet: finish it and send it when ready.</Text>
        </View>
      ) : null}
      {simple ? <SimpleRequestStatus req={req} /> : null}
      {req.status === 'draft' && mine ? (
        <View style={styles.backBox} testID="req-draft-box">
          <Text style={styles.backText}>Draft: not sent for approval, and only you can see it. It holds no BOQ balance until it is sent.</Text>
          <Button title="Continue and send" onPress={() => navigation.navigate('NewRequisition', { projectId: req.projectId, requisitionId: req.id })} testID="req-continue-draft" style={styles.self} />
          {can(user, PERMS.REQUISITION_CREATE) ? <Button title="Update from Excel" variant="outline" onPress={() => navigation.navigate('MrImport', { projectId: req.projectId, requisitionId: req.id })} testID="req-upload-excel" style={styles.self} /> : null}
        </View>
      ) : null}
      {req.parent ? (
        <View style={styles.linkBox} testID="req-parent">
          <Text style={styles.linkText}>Additional material for <Text style={styles.link} onPress={() => navigation.push('RequisitionDetail', { id: req.parent?.id ?? '' })}>{req.parent.number}</Text>{req.additionalReason ? `. Why: ${req.additionalReason}` : ''}</Text>
        </View>
      ) : null}
      {req.additional?.length ? (
        <View style={styles.linkBox} testID="req-additional-list">
          <Text style={styles.linkTitle}>Additional requests linked to this one</Text>
          {req.additional.map((a) => (
            <Text key={a.id} style={styles.linkText} testID={`req-additional-${a.number}`}>
              <Text style={styles.link} onPress={() => navigation.push('RequisitionDetail', { id: a.id })}>{a.number}</Text> · {REQ_STATUS_LABEL[a.status as keyof typeof REQ_STATUS_LABEL] ?? a.status} · {formatDateTime(a.createdAt)}{a.reason ? ` · ${a.reason}` : ''}
            </Text>
          ))}
        </View>
      ) : null}
      {attachFailed ? <ErrorBanner message="The request was saved, but some attachments could not be uploaded." testID="req-attach-failed" /> : null}
      <View style={styles.pair}>
        {canAddMore ? (
          <Button title="+ Add additional material" variant="outline" onPress={() => navigation.navigate('NewRequisition', { projectId: req.projectId, parentId: req.id })} testID="req-add-more" style={styles.self} />
        ) : null}
        {req.status !== 'draft' ? <SetReminder module="requisition" recordId={req.id} recordLabel={req.number} onOpenAll={() => navigation.navigate('Reminders', { projectId: req.projectId })} testID="req-reminder" /> : null}
      </View>
      <View style={styles.info} testID="req-info">
        {req.deliveryAddress ? <Text style={styles.note}>Deliver to: {req.deliveryAddress}</Text> : null}
        {req.neededBy ? <Text style={styles.note}>Required by: {formatDate(req.neededBy)}</Text> : null}
        {req.note ? <Text style={styles.note}>Remarks: {req.note}</Text> : null}
      </View>
      {canResubmit ? (
        <View style={styles.backBox}>
          <Text style={styles.backText}>{req.status === 'open' ? 'Only rejected material lines can be corrected. Approved lines stay locked.' : 'This request was sent back. See the history below, change it and resubmit.'}</Text>
          <Button title={req.status === 'open' ? 'Correct rejected lines' : 'Change and resubmit'} onPress={() => navigation.navigate('NewRequisition', { projectId: req.projectId, requisitionId: req.id })} testID="req-resubmit" style={styles.self} />
        </View>
      ) : null}
      {req.status === 'cancelled' ? <Text style={styles.cancelled}>Cancelled: {req.cancelReason}</Text> : null}
      {req.closedAt ? <Text style={styles.closed} testID="req-closed">Closed on {formatDate(req.closedAt)}{req.closeReason ? `: ${req.closeReason}` : ' (all material received)'}</Text> : null}
      {!simple && req.lines.some((l) => l.variationId) ? (
        <View style={styles.backBox} testID="req-variation-note">
          <Text style={styles.backText}>Part of this request goes beyond the BOQ. It was sent as a BOQ variation; the request can be approved only once the variation is approved (or the quantity is reduced).</Text>
          <Button title="See BOQ variations" variant="outline" onPress={() => navigation.navigate('ProjectVariations', { id: req.projectId })} testID="req-variations" style={styles.self} />
        </View>
      ) : null}

      {sheet && sheet.lines.some((l) => l.received > 0) ? <IssueSheet sheet={sheet} onGive={(itemId) => setGiving({ itemId })} /> : null}
      {sheetError ? <Text style={styles.muted} testID="req-issues-error">Received and given quantities could not be loaded: {sheetError}</Text> : null}
      {simple ? <SimpleRequestLines req={req} /> : (
      <ScrollView horizontal>
        <View style={styles.table}>
          <View style={[styles.tr, styles.head]}>
            {['S.No', 'Item', 'Unit', 'BOQ qty', 'Requested before', 'This request', 'Approved', 'Over BOQ', 'Ordered', 'Dispatched', 'Received', 'Pending'].map((h, i) => (
              <Text key={h} style={[styles.th, { width: W[i] }, i > 2 && styles.right]}>{h}</Text>
            ))}
          </View>
          {req.lines.map((l) => (
            <View key={l.id} style={[styles.tr, l.billable === false && styles.extraRow, l.overBy > 0 && styles.overRow, l.status === 'rejected' && styles.rejectedRow]} testID={`req-line-${l.serialNo}`}>
              <Text style={[styles.td, { width: W[0] }]}>{l.serialNo}</Text>
              <View style={{ width: W[1], padding: 8, gap: 2 }}>
                <Text style={styles.tdText}>{l.description}</Text>
                <View style={styles.row}>
                  {!l.workOrderItemId ? <StatusChip label="Extra / non-BOQ" tone="warning" testID={`req-extra-${l.serialNo}`} /> : l.billable === false ? <StatusChip label={`Extra for BOQ ${l.serialNo}`} tone="warning" /> : null}
                  {l.newMaterial ? <StatusChip label="New – verify" tone="warning" testID={`req-new-${l.serialNo}`} /> : null}
                  {l.status ? <StatusChip label={LINE_STATUS_LABEL[l.status]} tone={l.status === 'rejected' ? 'danger' : l.status === 'reduced' ? 'warning' : 'success'} testID={`req-line-status-${l.serialNo}`} /> : null}
                </View>
                {l.specification ? <Text style={styles.muted}>Spec: {l.specification}</Text> : null}
                {l.make ? <Text style={styles.muted} testID={`req-make-${l.serialNo}`}>Make: {l.make}</Text> : null}
                {l.remark ? <Text style={styles.muted} testID={`req-remark-${l.serialNo}`}>Remark: {l.remark}</Text> : null}
                {(l.awaitingConfirmation ?? 0) > 0 ? <Text style={styles.waiting} testID={`req-awaiting-${l.serialNo}`}>{formatNumber(l.awaitingConfirmation ?? 0)} {l.unit} received, waiting for confirmation</Text> : null}
                {lotsOf(l.id).length ? <Text style={styles.muted} testID={`req-lots-${l.serialNo}`}>Lots: {lotsOf(l.id).join(' · ')}</Text> : null}
                {(l.shortClosedQty ?? 0) > 0 ? <Text style={styles.muted}>Closed short by {formatNumber(l.shortClosedQty ?? 0)} {l.unit}</Text> : null}
                {l.overrideReason ? <Text style={styles.reason}>Reason: {l.overrideReason}</Text> : null}
                {l.rejectReason ? <Text style={styles.reason}>Rejected: {l.rejectReason}</Text> : null}
                {l.attachments?.length ? <AttachmentList items={l.attachments} onError={setError} fetchFile={(a) => requisitionApi.downloadLineImage(req.id, l.id, a.id)} /> : null}
                {canEditLineImages ? <View style={styles.row}><Button title="+ Image" variant="ghost" onPress={() => void addLineImage(l.id)} testID={`req-line-image-${l.id}`} />{l.attachments?.map((a) => <Button key={a.id} title={`Remove ${a.name}`} variant="ghost" onPress={() => void removeLineImage(l.id, a.id)} />)}</View> : null}
              </View>
              <Text style={[styles.td, { width: W[2] }]}>{l.unit}</Text>
              <Text style={[styles.td, styles.right, { width: W[3] }]}>{formatNumber(l.boqQty)}</Text>
              <Text style={[styles.td, styles.right, { width: W[4] }]}>{formatNumber(l.previouslyRequested)}</Text>
              <Text style={[styles.td, styles.right, styles.bold, { width: W[5] }]}>{formatNumber(l.qtyRequested)}</Text>
              <Text style={[styles.td, styles.right, { width: W[6] }]}>{formatNumber(l.qtyApproved ?? l.qtyRequested)}</Text>
              <Text style={[styles.td, styles.right, { width: W[7] }, l.overBy > 0 && styles.over]}>{l.overBy > 0 ? `+${formatNumber(l.overBy)}` : '—'}</Text>
              <Text style={[styles.td, styles.right, { width: W[8] }]}>{formatNumber(l.ordered ?? 0)}</Text>
              <Text style={[styles.td, styles.right, { width: W[9] }]}>{formatNumber(l.dispatched ?? 0)}</Text>
              <Text style={[styles.td, styles.right, { width: W[10] }]}>{formatNumber(l.received ?? 0)}</Text>
              <Text style={[styles.td, styles.right, { width: W[11] }, (l.pending ?? 0) > 0 && styles.bold]} testID={`req-pending-${l.serialNo}`}>{l.status === 'rejected' ? '—' : formatNumber(l.pending ?? 0)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      )}
      {seesStock ? <StockAvailabilityPanel requisitionId={req.id} onChanged={load} /> : null}
      {can(user, PERMS.PURCHASE_MANAGE) && req.status === 'open' && req.lines.some((l) => (l.toOrder ?? 0) > 0) ? (
        <View style={styles.actions}>
          <Button title="Request quotations (RFQ)" onPress={() => navigation.navigate('NewRfq', { requisitionId: req.id })} testID="create-rfq" />
          <Button title="Create purchase order" variant="outline" onPress={() => navigation.navigate('NewPurchaseOrder', { requisitionId: req.id })} testID="create-po" />
          <Button title="Compare supplier prices" variant="outline" onPress={() => navigation.navigate('SupplierPrices', { requisitionId: req.id })} testID="compare-prices" />
        </View>
      ) : null}

      <View style={styles.actions}>
        {canReceive && simple ? <BigButton title="Material arrived: record it" icon="truck" onPress={() => navigation.navigate('MaterialReceived', { requisitionId: req.id })} testID="req-material-received" /> : null}
        {canReceive && !simple ? <Button title="Material received" onPress={() => navigation.navigate('MaterialReceived', { requisitionId: req.id })} testID="req-material-received" /> : null}
        {canReceive ? <Button title="Upload supplier challan (Excel)" variant="outline" onPress={() => navigation.navigate('ChallanImport', { requisitionId: req.id })} testID="req-challan-upload" /> : null}
        {req.status !== 'draft' ? <Button title="Print MR" variant="outline" onPress={print} testID="req-print" /> : null}
      </View>
      {canClose ? <CloseRequest req={req} onClosed={setReq} /> : null}
      {challans.length ? (
        <View style={styles.gap}>
          <Text style={styles.sectionTitle}>Delivery challans ({challans.length})</Text>
          <ChallanList items={challans} onOpen={(dc) => navigation.navigate('ChallanDetail', { id: dc.id })} testID="req-challans" />
        </View>
      ) : null}
      <AttachmentList items={req.attachments ?? []} onError={setError} fetchFile={(a) => requisitionApi.downloadAttachment(req.id, a)} />
      {error ? <ErrorBanner message={error} /> : null}
      {canCancel && !cancelling ? <Button title={req.status === 'draft' ? 'Discard draft' : 'Cancel this request'} variant="outline" onPress={() => setCancelling(true)} testID="req-cancel" style={styles.self} /> : null}
      {cancelling ? (
        <View style={styles.cancelBox}>
          <TextField label="Why cancel?" value={reason} onChangeText={(v) => { setReason(v); setReasonError(''); }} error={reasonError} testID="req-cancel-reason" />
          <View style={styles.row}>
            <Button title="Yes, cancel request" onPress={doCancel} loading={busy} style={styles.danger} testID="req-cancel-confirm" />
            <Button title="Keep it" variant="ghost" onPress={() => setCancelling(false)} />
          </View>
        </View>
      ) : null}
      {giving ? <GiveMaterial projectId={req.projectId} requisitionId={req.id} itemId={giving.itemId} onClose={() => setGiving(null)} onGiven={(m) => { setGiving(null); setGiven(m); void load(); }} /> : null}
      <RequisitionTimeline requisitionId={req.id} status={req.status} version={`${req.status}:${challans.map((c) => c.status).join(',')}:${sheet?.lines.reduce((t, l) => t + l.issues.length, 0) ?? 0}`} />
    </AppScreen>
  );
}

const W = [60, 260, 60, 70, 90, 100, 90, 80, 80, 90, 90, 80];

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' },
  ok: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  okText: { color: '#065F46', fontWeight: '700' },
  note: { fontSize: 15, color: colors.text },
  cancelled: { fontSize: 15, color: colors.danger, fontWeight: '600' },
  closed: { fontSize: 15, color: colors.text, fontWeight: '600' },
  waiting: { fontSize: 12, color: '#92400E', fontWeight: '600' },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, alignItems: 'center' },
  head: { backgroundColor: colors.surfaceAlt },
  overRow: { backgroundColor: '#FEF2F2' },
  extraRow: { backgroundColor: '#FFFBEB' },
  linkBox: { gap: 4, borderWidth: 1, borderColor: '#8EB0E2', backgroundColor: '#EDF4FE', borderRadius: radius.lg, padding: spacing.md },
  linkTitle: { fontSize: 14, fontWeight: '700', color: '#173460' },
  linkText: { fontSize: 14, color: '#173460' },
  link: { color: colors.primary, fontWeight: '700', textDecorationLine: 'underline' },
  rejectedRow: { backgroundColor: '#F8FAFC', opacity: 0.8 },
  info: { gap: 2 },
  backBox: { gap: spacing.sm, borderWidth: 1, borderColor: '#FCD34D', backgroundColor: '#FFFBEB', borderRadius: radius.lg, padding: spacing.md },
  backText: { fontSize: 14, color: '#92400E' },
  th: { fontSize: 13, fontWeight: '700', padding: 8, color: colors.text },
  td: { fontSize: 14, padding: 8, color: colors.text },
  tdText: { fontSize: 14, color: colors.text },
  reason: { fontSize: 12, color: colors.danger, marginTop: 2 },
  right: { textAlign: 'right' },
  bold: { fontWeight: '700' },
  over: { color: colors.danger, fontWeight: '700' },
  muted: { fontSize: 13, color: colors.textMuted },
  self: { alignSelf: 'flex-start' },
  gap: { gap: spacing.sm },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cancelBox: { gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md },
  danger: { backgroundColor: colors.danger },
});
