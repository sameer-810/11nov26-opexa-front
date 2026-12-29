import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber, parseNumber } from '../../../shared/format';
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
import { PackageMaterialLines, packageLinesFor, type PackageLine } from '../../inventory/components/PackageMaterialLines';
import { MrSpreadsheet, newMrGridRow, sameItemRow, type MrGridRow } from '../components/MrSpreadsheet';
import { ExtraMaterialLines, extraLinesFor, type ExtraLine } from '../components/ExtraMaterialLines';
import { RequestSummary, type SummaryLine } from '../components/RequestSummary';
import { AttachmentPicker } from '../components/Attachments';
import { makeRemarkOf } from '../components/MakeRemarkFields';

type Props = NativeStackScreenProps<RootStackParamList, 'NewRequisition'>;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const message = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong');

// A new material request; a draft or a sent-back one being finished (requisitionId); or additional material for a
// request already sent (parentId: a new request linked to it, same project, with a reason).
// Order: project, delivery, A. BOQ material, B. extra / non-BOQ material, approver, date, remarks, attachments.
export function NewRequisitionScreen({ navigation, route }: Props) {
  const { requisitionId, parentId } = route.params;
  const editing = Boolean(requisitionId);
  const { projectId } = route.params;
  const [projects, setProjects] = useState<Project[]>([]);
  const [rows, setRows] = useState<BalanceRow[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [mrRows, setMrRows] = useState<MrGridRow[]>([newMrGridRow()]);
  const [extras, setExtras] = useState<PackageLine[]>([]);
  const [others, setOthers] = useState<ExtraLine[]>([]);
  const [address, setAddress] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [remarks, setRemarks] = useState('');
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [existing, setExisting] = useState<Attachment[]>([]);
  const [loaded, setLoaded] = useState<Requisition | null>(null); // the draft / sent-back request being edited
  const [parent, setParent] = useState<Requisition | null>(null);
  const [whyMore, setWhyMore] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [moreExtra, setMoreExtra] = useState(false); // the boxes to add extra material are open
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
      setMrRows(editableLines.filter((l) => l.workOrderItemId && l.billable !== false).map((l) => ({ key: l.id, boqId: l.boqId ?? '', workOrderItemId: l.workOrderItemId as string, qty: String(l.qtyRequested), specification: l.specification ?? '', make: l.make ?? '', remark: l.remark ?? '', images: [] })) || [newMrGridRow()]);
      setExtras(r.status === 'open' ? [] : r.lines.filter((l) => l.workOrderItemId && l.billable === false && l.materialId).map((l) => ({ workOrderItemId: l.workOrderItemId as string, materialId: l.materialId as string, label: `${l.description} (${l.unit}) for S.No ${l.serialNo}`, unit: l.unit, qty: String(l.qtyRequested), ...(l.extraWorkItemId ? { extraWorkItemId: l.extraWorkItemId } : {}) })));
      setOthers(r.status === 'open' ? [] : r.lines.filter((l) => !l.workOrderItemId && l.materialId).map((l) => ({ materialId: l.materialId as string, label: `${l.serialNo} · ${l.description}`, unit: l.unit, qty: String(l.qtyRequested), specification: l.specification ?? '', make: l.make ?? '', remark: l.remark ?? '', isNew: Boolean(l.newMaterial) })));
    }).catch((e) => setLoadError(message(e)));
  }, [requisitionId]);

  const chosen = mrRows.map((v) => ({ id: v.workOrderItemId, qty: parseNumber(v.qty), specification: v.specification.trim(), extra: makeRemarkOf(v) })).filter((x): x is { id: string; qty: number; specification: string; extra: ReturnType<typeof makeRemarkOf> } => Boolean(x.id) && x.qty !== null && x.qty > 0);
  const badQty = [...mrRows.map((v) => v.qty), ...extras.map((v) => v.qty), ...others.map((v) => v.qty)].some((q) => q.trim() !== '' && !((parseNumber(q) ?? 0) > 0));
  const current = projects.find((p) => p.id === projectId);
  const summary: SummaryLine[] = [
    ...chosen.map((c) => {
      const r = (rows ?? []).find((x) => x.workOrderItemId === c.id);
      return { key: `boq-${r?.serialNo ?? c.id}`, label: `${r?.serialNo}. ${r?.description}`, kind: 'boq' as const, qty: c.qty, unit: r?.unit ?? '', over: Math.max(0, c.qty - Math.max(r?.balance ?? 0, 0)) };
    }),
    ...extras.filter((e) => (parseNumber(e.qty) ?? 0) > 0).map((e, i) => ({ key: `pkg-${i}`, label: e.label, kind: 'extra' as const, qty: parseNumber(e.qty) ?? 0, unit: e.unit ?? '', over: 0 })),
    ...others.filter((e) => (parseNumber(e.qty) ?? 0) > 0).map((e, i) => ({ key: `non-${i}`, label: e.label, kind: 'extra' as const, qty: parseNumber(e.qty) ?? 0, unit: e.unit, over: 0 })),
  ];
  const extraSummary = summary.filter((l) => l.kind === 'extra');
  const count = summary.length;

  const edited = () => { setOver(null); setReviewing(false); };

  const upload = async (saved: Requisition) => {
    let failed = 0;
    for (const f of picked) {
      try { await requisitionApi.addAttachment(saved.id, f); } catch { failed += 1; }
    }
    for (const row of mrRows) {
      const line = saved.lines.find((l) => l.workOrderItemId === row.workOrderItemId);
      if (!line) continue;
      for (const image of row.images) try { await requisitionApi.addLineImage(saved.id, line.id, image); } catch { failed += 1; }
    }
    return failed;
  };

  // The form's own checks, shown next to the buttons before anything is sent.
  const problem = (asDraft = false): string => {
    const twice = mrRows.findIndex((_, i) => sameItemRow(mrRows, i) > 0);
    if (twice >= 0) return `Row ${twice + 1} and row ${sameItemRow(mrRows, twice)} have the same BOQ item. Keep one row for it.`;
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
      lines: [
        ...chosen.map((c) => ({ workOrderItemId: c.id, qty: c.qty, ...(c.specification ? { specification: c.specification } : {}), ...c.extra, ...(withReason ? { reason: withReason } : {}) })),
        ...packageLinesFor(extras),
        ...extraLinesFor(others),
      ],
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
    <AppScreen title={title} help="Write what material the site needs. Then review it and send it for approval." onBack={back} right={pc ? buttons : undefined} footer={pc ? undefined : buttons} testID="new-requisition-screen">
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

      <Text style={styles.section} accessibilityRole="header">3A. BOQ Material</Text>
      {rows.length === 0 ? <EmptyState title="No BOQ items" body="Add extra material below, or ask the office to load the BOQ of this project." /> : null}
      <MrSpreadsheet items={rows} value={mrRows} onChange={(next) => { setMrRows(next); edited(); }} />
      {wide ? null : <Text style={styles.muted}>Slide for more columns</Text>}

      <View style={styles.extraSection} testID="req-extra-section">
        <View style={styles.between}>
          <Text style={[styles.section, styles.flex]} accessibilityRole="header">3B. Extra / Non-BOQ Material</Text>
          {moreExtra ? null : <Button title={wide ? '+ Add Extra Material' : '+ Add'} variant="outline" onPress={() => setMoreExtra(true)} testID="req-extra-add" />}
        </View>
        {moreExtra ? (
          <>
            {rows.length ? <PackageMaterialLines boq={rows} value={extras} onChange={(v) => { setExtras(v); edited(); }} /> : null}
            <ExtraMaterialLines value={others} onChange={(v) => { setOthers(v); edited(); }} />
            <Button title="Done" variant="outline" onPress={() => setMoreExtra(false)} style={styles.self} testID="req-extra-done" />
          </>
        ) : extraSummary.length ? (
          <FormGrid>{extraSummary.map((l) => <View key={l.key} style={styles.between}><Text style={[styles.text, styles.flex]}>{l.label}</Text><Text style={styles.b}>{formatNumber(l.qty)} {l.unit}</Text></View>)}</FormGrid>
        ) : <Text style={styles.muted}>Material the site needs that is not in the BOQ. It does not change the BOQ.</Text>}
      </View>
      {wide ? null : <Panel>{addressField}{noteField}</Panel>}
      <AttachmentPicker picked={picked} onPick={setPicked} existing={existing} onRemoveExisting={editing ? removeExisting : undefined} />
      <AskedAbove testID="req-asked-above" />
      {!pc && !editing && !parentId ? <Button title="Upload The Request From Excel" icon="upload" variant="outline" onPress={() => navigation.navigate('MrImport', { projectId })} testID="req-upload-excel" /> : null}

      {reviewing && !over ? (
        <Dialog title="Check Your Request" help="Check your request before sending. All levels above get the message, and one of them approves." onClose={() => setReviewing(false)} width={620}
          footer={<><Button title="Back To Edit" variant="outline" onPress={() => setReviewing(false)} testID="req-edit" /><Button title={sending ? 'Send For Approval' : 'Send Again'} onPress={() => send()} loading={busy === 'send'} testID="req-submit" /></>}>
          {error ? <ErrorBanner message={error} testID="req-error" /> : null}
          <RequestSummary lines={summary} />
        </Dialog>
      ) : null}
      {over ? (
        <Dialog title="This Is More Than The BOQ" help="Do you really need the extra quantity? A BOQ change is asked for it. The request can be approved after that change is approved." onClose={noExtra} testID="over-boq-warning"
          footer={<><Button title="No, Change Quantities" variant="outline" onPress={noExtra} testID="over-cancel" /><Button title="Yes, Send It" onPress={confirmOver} loading={busy === 'send'} testID="over-confirm" /></>}>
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
  flex: { flex: 1 },
  self: { alignSelf: 'flex-start' },
  queued: { fontSize: 15, lineHeight: 22, color: colors.text },
  section: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text },
  field: { gap: 6 },
  label: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  fixed: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  extra: { color: colors.danger, fontWeight: '600' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  extraSection: { gap: 10, padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: '#F3D27A', backgroundColor: '#FFFBEB' },
});
