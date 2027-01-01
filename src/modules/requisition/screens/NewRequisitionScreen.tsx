import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { AskedAbove } from '../../../shared/ui/AskedAbove';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { FormGrid, Panel, useWide } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { colors, radius } from '../../../shared/designSystem';
import { requisitionApi, type PickedFile } from '../api/requisitionApi';
import type { Attachment, BalanceRow, NewRequisition, OverBoqLine, Requisition } from '../types';
import { submitOrQueue } from '../../../shared/offline/outbox';
import { useSubmitKey } from '../../material/submitKey';
import { DateField } from '../../invoice/components/DateField';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { MrSpreadsheet, newMrGridRow, sameItemRow, type MrGridRow } from '../components/MrSpreadsheet';
import { isSendable, isUnfinished, orderRows, requestLines, rowQty, rowsFromLines } from '../components/mrLines';
import { RequestSummary, type SummaryLine } from '../components/RequestSummary';
import { AttachmentPicker } from '../components/Attachments';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'NewRequisition'>;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const message = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong');

// A new material request; a draft or a sent-back one being finished (requisitionId); or additional material for a
// request already sent (parentId: a new request linked to it, same project, with a reason).
// Order: project, delivery, the item table (BOQ lines, then Non-BOQ), approver, date, remarks, attachments.
export function NewRequisitionScreen({ navigation, route }: Props) {
  const owner = useIsOwner();
  const { requisitionId, parentId } = route.params;
  const editing = Boolean(requisitionId);
  const { projectId } = route.params;
  const [projects, setProjects] = useState<Project[]>([]);
  const [rows, setRows] = useState<BalanceRow[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [mrRows, setMrRows] = useState<MrGridRow[]>([newMrGridRow()]);
  const [address, setAddress] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [remarks, setRemarks] = useState('');
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [existing, setExisting] = useState<Attachment[]>([]);
  const [loaded, setLoaded] = useState<Requisition | null>(null); // the draft / sent-back request being edited
  const [parent, setParent] = useState<Requisition | null>(null);
  const [whyMore, setWhyMore] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const pc = useWide(1024);
  const wide = useWide(600);
  const [queued, setQueued] = useState(false);
  const submitKey = useSubmitKey();
  const [error, setError] = useState('');
  const [over, setOver] = useState<OverBoqLine[] | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState<'' | 'send' | 'draft'>('');
  const isDraft = loaded?.status === 'draft';
  const linkedTo = parent ?? (loaded?.parent ? { number: loaded.parent.number } : null);

  useEffect(() => {
    projectApi.list().then((p) => setProjects(p.filter((x) => x.status !== 'closed'))).catch(() => setProjects([]));
  }, []);

  useEffect(() => {
    let live = true;
    setRows(null);
    requisitionApi.balance(projectId).then((r) => { if (live) setRows(r); }).catch((e) => { if (live) setLoadError(message(e)); });
    // Delivery address starts as the project's site address; the user may change it.
    if (!editing && !parentId) projectApi.get(projectId).then((p) => { if (live) setAddress(p.siteAddress ?? ''); }).catch(() => undefined);
    return () => { live = false; };
  }, [projectId, editing, parentId]);

  // Additional material: the original request fixes the delivery address.
  useEffect(() => {
    if (!parentId) return;
    requisitionApi.get(parentId).then((r) => { setParent(r); setAddress(r.deliveryAddress ?? ''); }).catch((e) => setLoadError(message(e)));
  }, [parentId]);

  useEffect(() => {
    if (!requisitionId) return;
    requisitionApi.get(requisitionId).then((r: Requisition) => {
      setLoaded(r);
      setWhyMore(r.additionalReason ?? '');
      setAddress(r.deliveryAddress ?? '');
      setNeededBy(r.neededBy ? r.neededBy.slice(0, 10) : '');
      setRemarks(r.remarks ?? r.note ?? '');
      setExisting(r.attachments ?? []);
      const editableLines = r.status === 'open' ? r.lines.filter((l) => l.status === 'rejected') : r.lines;
      const saved = rowsFromLines(editableLines);
      setMrRows(saved.length ? saved : [newMrGridRow()]);
    }).catch((e) => setLoadError(message(e)));
  }, [requisitionId]);

  const badQty = mrRows.some((v) => v.qty.trim() !== '' && !(rowQty(v) > 0));
  const current = projects.find((p) => p.id === projectId);
  const summary: SummaryLine[] = orderRows(mrRows).filter(isSendable).map((v) => {
    const r = (rows ?? []).find((x) => x.workOrderItemId === v.workOrderItemId);
    const qty = rowQty(v);
    if (v.kind === 'boq') return { key: `boq-${r?.serialNo ?? v.workOrderItemId}`, label: `${r?.serialNo}. ${r?.description}`, kind: 'boq' as const, qty, unit: r?.unit ?? '', over: Math.max(0, qty - Math.max(r?.balance ?? 0, 0)) };
    return { key: `${v.kind}-${v.key}`, label: v.kind === 'package' ? `${v.label} (${v.unit}) for S.No ${r?.serialNo}` : v.label, kind: v.kind, qty, unit: v.unit, over: 0 };
  });
  const count = summary.length;

  const edited = () => { setOver(null); setReviewing(false); };

  const upload = async (saved: Requisition) => {
    let failed = 0;
    for (const f of picked) {
      try { await requisitionApi.addAttachment(saved.id, f); } catch { failed += 1; }
    }
    for (const row of mrRows.filter((r) => r.kind === 'boq')) {
      const line = saved.lines.find((l) => l.workOrderItemId === row.workOrderItemId && l.billable !== false);
      if (!line) continue;
      for (const image of row.images) try { await requisitionApi.addLineImage(saved.id, line.id, image); } catch { failed += 1; }
    }
    return failed;
  };

  // The form's own checks, shown next to the buttons before anything is sent.
  const problem = (asDraft = false): string => {
    const table = orderRows(mrRows);
    const twice = table.findIndex((_, i) => sameItemRow(table, i, rows ?? []) > 0);
    if (twice >= 0) return `Row ${twice + 1} and row ${sameItemRow(table, twice, rows ?? [])} have the same material. Keep one row for it.`;
    const open = table.findIndex(isUnfinished);
    if (open >= 0) return `Row ${open + 1}: choose the material (or add it as a new material), or delete the row.`;
    if (badQty) return 'Quantities must be numbers above 0. Clear any box you do not need.';
    if (!count) return 'Enter a quantity for at least one item.';
    if (neededBy.trim() && !DATE.test(neededBy.trim())) return 'Required Date must be a date, like 2026-12-31';
    if ((parentId || loaded?.parentId) && whyMore.trim().length < 3) return 'Write why more material is needed.';
    return '';
  };

  const send = async (withReason?: string, asDraft = false) => {
    setError('');
    const p = problem(asDraft);
    if (p) return setError(p);
    const body: NewRequisition = {
      lines: requestLines(mrRows, withReason),
      ...(parentId ? { parentRequisitionId: parentId } : {}),
      ...(parentId || loaded?.parentId ? { additionalReason: whyMore.trim() } : {}),
      ...(asDraft ? { draft: true } : {}),
      approverId: null, // nobody is picked: an older request with a picked approver also goes to everyone above
      deliveryAddress: address.trim(),
      remarks: remarks.trim(),
      ...(neededBy.trim() ? { neededBy: neededBy.trim() } : {}),
    };
    setBusy(asDraft ? 'draft' : 'send');
    try {
      let saved: Requisition;
      if (requisitionId) saved = await requisitionApi.resubmit(requisitionId, body);
      else {
        const r = await submitOrQueue<Requisition>(`Material request (${count} item${count === 1 ? '' : 's'})`, 'POST', `/projects/${projectId}/requisitions`, body, submitKey.keyFor(body));
        if (r.queued) {
          setQueued(true);
          setBusy('');
          return;
        }
        saved = r.data;
      }
      const attachFailed = await upload(saved);
      navigation.replace('RequisitionDetail', { id: saved.id, ...(asDraft ? { draftSaved: true } : { justCreated: true }), ...(attachFailed ? { attachFailed } : {}) });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'OVER_BOQ') setOver(e.details as unknown as OverBoqLine[]);
      else setError(message(e));
      setBusy('');
    }
  };

  const review = () => {
    const p = problem();
    setError(p);
    if (!p) setReviewing(true);
  };

  const removeExisting = async (a: Attachment) => {
    if (!requisitionId) return;
    try { setExisting((await requisitionApi.removeAttachment(requisitionId, a.id)).attachments ?? []); } catch (e) { setError(message(e)); }
  };

  const noExtra = () => { setOver(null); setReason(''); setReviewing(false); };
  const confirmOver = () => {
    if (reason.trim().length < 3) return setReasonError('Write why the extra quantity is needed');
    setReasonError('');
    send(reason.trim());
  };

  const title = parentId ? `More Material${parent ? ` For ${parent.number}` : ''}` : isDraft ? `Draft ${loaded?.number ?? ''}` : loaded?.status === 'open' ? `Correct ${loaded.number}` : editing ? `Correct ${loaded?.number ?? 'The Request'}` : 'New Material Request';
  const back = () => (requisitionId ? navigation.navigate('RequisitionDetail', { id: requisitionId }) : parentId ? navigation.navigate('RequisitionDetail', { id: parentId }) : navigation.navigate('Requisitions', { projectId }));
  if (loadError) return <AppScreen title={title} onBack={back}><ErrorState message={loadError} /></AppScreen>;
  if (!rows) return <AppScreen title={title} onBack={back}><ActivityIndicator /></AppScreen>;

  if (queued) {
    return (
      <AppScreen title={title} onBack={back} testID="new-requisition-screen">
        <Text style={styles.queued} testID="req-queued">
          No network. Your request is saved on this phone and will be sent automatically when you are back online. You will see it in the request list after that.
          {picked.length ? ' Files are not saved offline: add them to the request once it is sent.' : ''}
        </Text>
        <Button title="Back To Requests" onPress={back} testID="req-queued-back" />
      </AppScreen>
    );
  }

  const sending = !editing || isDraft;
  // On a phone the date comes first, the sheet next, and the address and remarks after the material.
  const dateField = <DateField label={wide ? '4. Required Date' : 'Required Date'} value={neededBy} onChange={setNeededBy} testID="req-needed-by" />;
  const addressField = <TextField label={wide ? '2. Delivery Address' : 'Delivery Address'} value={address} onChangeText={setAddress} placeholder="Site address, gate, floor" maxLength={300} testID="req-address" />;
  const noteField = <TextField label={wide ? '5. Remarks' : 'Remarks'} value={remarks} onChangeText={setRemarks} testID="req-note" placeholder="For terrace and first floor" maxLength={500} />;
  const grow = pc ? undefined : styles.flex;
  const buttons = (
    <>
      {pc && !editing && !parentId ? <Button title="Upload The Request From Excel" icon="upload" variant="outline" onPress={() => navigation.navigate('MrImport', { projectId })} testID="req-upload-excel" /> : null}
      {sending ? <Button title="Save Draft" variant="outline" onPress={() => send(undefined, true)} loading={busy === 'draft'} style={grow} testID="req-save-draft" /> : null}
      <Button title={pc ? `Review Request, ${count} Item${count === 1 ? '' : 's'}` : 'Review Request'} onPress={review} style={grow} testID="req-review-open" />
    </>
  );
  return (
    <AppScreen title={title} help={owner ? 'Write what material the site needs. Then review it and approve it.' : 'Write what material the site needs. Then review it and send it for approval.'} onBack={back} right={pc ? buttons : undefined} footer={pc ? undefined : buttons} testID="new-requisition-screen">
      {error && !reviewing ? <ErrorBanner message={error} testID="req-error" /> : null}
      {linkedTo ? (
        <Panel testID="req-additional-info">
          <Text style={styles.text}>This is a new request linked to {linkedTo.number}, for the same project. {linkedTo.number} stays as it is. This one gets its own number and its own approval.</Text>
          <TextField label="Why Is More Material Needed" value={whyMore} onChangeText={(v) => { setWhyMore(v); setError(''); }} maxLength={300} placeholder="Second server room added" testID="req-additional-reason" />
        </Panel>
      ) : null}
      {wide ? (
        <Panel>
          <FormGrid columns={pc ? 4 : 2}>
            {/* The project is chosen before this page opens. Inside a project no other project is named. */}
            <View style={styles.field}><Text style={styles.label}>1. Project</Text><View style={styles.fixed}><Text style={styles.text} numberOfLines={1} testID="req-project-fixed">{current?.name ?? ''}</Text></View></View>
            {addressField}{dateField}{noteField}
          </FormGrid>
        </Panel>
      ) : dateField}

      {loaded?.status === 'open' ? (
        <Panel testID="req-approved-already">
          {loaded.lines.filter((l) => l.status !== 'rejected').map((l) => (
            <Text key={l.id} style={styles.done}>{l.description}: {l.qtyApproved ?? l.qtyRequested} {l.unit}. Approved already.</Text>
          ))}
          <Text style={styles.text}>Only the rejected items are below. Change them and send again.</Text>
        </Panel>
      ) : null}

      <Text style={styles.section} accessibilityRole="header">3. Material</Text>
      {rows.length === 0 ? <EmptyState title="No BOQ items" body="Add extra material below, or ask the office to load the BOQ of this project." /> : null}
      <MrSpreadsheet items={rows} value={mrRows} onChange={(next) => { setMrRows(next); edited(); }} />
      {wide ? null : <Panel>{addressField}{noteField}</Panel>}
      <AttachmentPicker picked={picked} onPick={setPicked} existing={existing} onRemoveExisting={editing ? removeExisting : undefined} />
      <AskedAbove testID="req-asked-above" />
      {!pc && !editing && !parentId ? <Button title="Upload The Request From Excel" icon="upload" variant="outline" onPress={() => navigation.navigate('MrImport', { projectId })} testID="req-upload-excel" /> : null}

      {reviewing && !over ? (
        <Dialog title="Check Your Request" help={owner ? 'Check your request. It is approved when you press Approve.' : 'Check your request before sending. All levels above get the message, and one of them approves.'} onClose={() => setReviewing(false)} width={620}
          footer={<><Button title="Back To Edit" variant="outline" onPress={() => setReviewing(false)} testID="req-edit" /><Button title={owner ? 'Approve' : sending ? 'Send For Approval' : 'Send Again'} onPress={() => send()} loading={busy === 'send'} testID="req-submit" /></>}>
          {error ? <ErrorBanner message={error} testID="req-error" /> : null}
          <RequestSummary lines={summary} />
        </Dialog>
      ) : null}
      {over ? (
        <Dialog title="This Is More Than The BOQ" help={owner ? 'This is more than the BOQ. Write why, then approve.' : 'Do you really need the extra quantity? A BOQ change is asked for it. The request can be approved after that change is approved.'} onClose={noExtra} testID="over-boq-warning"
          footer={<><Button title="No, Change Quantities" variant="outline" onPress={noExtra} testID="over-cancel" /><Button title={owner ? 'Yes, Approve' : 'Yes, Send It'} onPress={confirmOver} loading={busy === 'send'} testID="over-confirm" /></>}>
          {error ? <ErrorBanner message={error} testID="req-error" /> : null}
          {over.map((o) => (
            <Text key={o.field} style={styles.text}>{o.serialNo}: BOQ {formatNumber(o.boqQty)}, already requested {formatNumber(o.previouslyRequested)}, now {formatNumber(o.qtyRequested)}. <Text style={styles.extra}>{formatNumber(o.overBy)} extra</Text></Text>
          ))}
          <TextField label="Reason" testID="over-reason" value={reason} onChangeText={(v) => { setReason(v); setReasonError(''); }} error={reasonError} placeholder="Client approved 2 extra on call" />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  done: { fontSize: 14, color: colors.textMuted, opacity: 0.7 },
  flex: { flex: 1 },
  queued: { fontSize: 15, lineHeight: 22, color: colors.text },
  section: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text },
  field: { gap: 6 },
  label: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  fixed: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  extra: { color: colors.danger, fontWeight: '600' },
});
