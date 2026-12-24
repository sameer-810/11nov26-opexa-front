import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber, parseNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { requisitionApi, type PickedFile } from '../api/requisitionApi';
import type { ApproverOption, Attachment, BalanceRow, NewRequisition, OverBoqLine, Requisition } from '../types';
import { submitOrQueue } from '../../../shared/offline/outbox';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { PackageMaterialLines, packageLinesFor, type PackageLine } from '../../inventory/components/PackageMaterialLines';
import { MrSpreadsheet, newMrGridRow, type MrGridRow } from '../components/MrSpreadsheet';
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
  const [projectId, setProjectId] = useState(route.params.projectId);
  const [projects, setProjects] = useState<Project[]>([]);
  const [rows, setRows] = useState<BalanceRow[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [mrRows, setMrRows] = useState<MrGridRow[]>([newMrGridRow()]);
  const [search, setSearch] = useState('');
  const [boqId, setBoqId] = useState('');
  const [extras, setExtras] = useState<PackageLine[]>([]);
  const [others, setOthers] = useState<ExtraLine[]>([]);
  const [address, setAddress] = useState('');
  // Opened from a site's page: that site is already chosen.
  const [approvers, setApprovers] = useState<ApproverOption[]>([]);
  const [approverId, setApproverId] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [remarks, setRemarks] = useState('');
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [existing, setExisting] = useState<Attachment[]>([]);
  const [loaded, setLoaded] = useState<Requisition | null>(null); // the draft / sent-back request being edited
  const [parent, setParent] = useState<Requisition | null>(null);
  const [whyMore, setWhyMore] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [queued, setQueued] = useState(false);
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
    // People the requester may send it to (MD, project manager, other managers of this project).
    requisitionApi.approvers(projectId).then((a) => { if (live) setApprovers(a); }).catch(() => { if (live) setApprovers([]); });
    if (!editing) setApproverId('');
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
      setApproverId(r.approver?.id ?? '');
      setExisting(r.attachments ?? []);
      const editableLines = r.status === 'open' ? r.lines.filter((l) => l.status === 'rejected') : r.lines;
      setMrRows(editableLines.filter((l) => l.workOrderItemId && l.billable !== false).map((l) => ({ key: l.id, boqId: l.boqId ?? '', workOrderItemId: l.workOrderItemId as string, qty: String(l.qtyRequested), specification: l.specification ?? '', make: l.make ?? '', remark: l.remark ?? '', images: [] })) || [newMrGridRow()]);
      setExtras(r.status === 'open' ? [] : r.lines.filter((l) => l.workOrderItemId && l.billable === false && l.materialId).map((l) => ({ workOrderItemId: l.workOrderItemId as string, materialId: l.materialId as string, label: `${l.description} (${l.unit}) for S.No ${l.serialNo}`, unit: l.unit, qty: String(l.qtyRequested), ...(l.extraWorkItemId ? { extraWorkItemId: l.extraWorkItemId } : {}) })));
      setOthers(r.status === 'open' ? [] : r.lines.filter((l) => !l.workOrderItemId && l.materialId).map((l) => ({ materialId: l.materialId as string, label: `${l.serialNo} · ${l.description}`, unit: l.unit, qty: String(l.qtyRequested), specification: l.specification ?? '', make: l.make ?? '', remark: l.remark ?? '', isNew: Boolean(l.newMaterial) })));
    }).catch((e) => setLoadError(message(e)));
  }, [requisitionId]);

  const chosen = mrRows.map((v) => ({ id: v.workOrderItemId, qty: parseNumber(v.qty), specification: v.specification.trim(), extra: makeRemarkOf(v) })).filter((x): x is { id: string; qty: number; specification: string; extra: ReturnType<typeof makeRemarkOf> } => Boolean(x.id) && x.qty !== null && x.qty > 0);
  const badQty = [...mrRows.map((v) => v.qty), ...extras.map((v) => v.qty), ...others.map((v) => v.qty)].some((q) => q.trim() !== '' && !((parseNumber(q) ?? 0) > 0));
  const boqOptions = [...new Map((rows ?? []).map((r) => [r.boqId ?? '', r.boqNumber ?? 'BOQ-001'])).entries()].filter(([value]) => value).map(([value, label]) => ({ value, label }));
  const visible = (rows ?? []).filter((r) => (!boqId || r.boqId === boqId) && (!search.trim() || `${r.boqNumber ?? ''} ${r.serialNo} ${r.description}`.toLowerCase().includes(search.trim().toLowerCase())));
  const current = projects.find((p) => p.id === projectId);
  const summary: SummaryLine[] = [
    ...chosen.map((c) => {
      const r = (rows ?? []).find((x) => x.workOrderItemId === c.id);
      return { key: `boq-${r?.serialNo ?? c.id}`, label: `${r?.serialNo}. ${r?.description}`, kind: 'boq' as const, qty: c.qty, unit: r?.unit ?? '', over: Math.max(0, c.qty - Math.max(r?.balance ?? 0, 0)) };
    }),
    ...extras.filter((e) => (parseNumber(e.qty) ?? 0) > 0).map((e, i) => ({ key: `pkg-${i}`, label: e.label, kind: 'extra' as const, qty: parseNumber(e.qty) ?? 0, unit: e.unit ?? '', over: 0 })),
    ...others.filter((e) => (parseNumber(e.qty) ?? 0) > 0).map((e, i) => ({ key: `non-${i}`, label: e.label, kind: 'extra' as const, qty: parseNumber(e.qty) ?? 0, unit: e.unit, over: 0 })),
  ];
  const count = summary.length;

  const chooseProject = (id: string) => {
    if (id === projectId) return;
    setProjectId(id);
    setMrRows([newMrGridRow()]);
    setBoqId('');
    setExtras([]);
    setOver(null);
  };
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
    if (badQty) return 'Quantities must be numbers above 0. Clear any box you do not need.';
    if (!count) return 'Enter a quantity for at least one item.';
    if (neededBy.trim() && !DATE.test(neededBy.trim())) return 'Required date must be YYYY-MM-DD';
    if ((parentId || loaded?.parentId) && whyMore.trim().length < 3) return 'Say why the additional material is needed.';
    if (!asDraft && !approverId) return 'Choose the Owner or Project Manager who will approve this request.';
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
      approverId: approverId || null,
      deliveryAddress: address.trim(),
      remarks: remarks.trim(),
      ...(neededBy.trim() ? { neededBy: neededBy.trim() } : {}),
    };
    setBusy(asDraft ? 'draft' : 'send');
    try {
      let saved: Requisition;
      if (requisitionId) saved = await requisitionApi.resubmit(requisitionId, body);
      else {
        const r = await submitOrQueue<Requisition>(`Material request (${count} item${count === 1 ? '' : 's'})`, 'POST', `/projects/${projectId}/requisitions`, body);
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

  const confirmOver = () => {
    if (reason.trim().length < 3) return setReasonError('Say why the extra quantity is needed (e.g. client approved on call)');
    setReasonError('');
    send(reason.trim());
  };

  const title = parentId ? `Additional material${parent ? ` for ${parent.number}` : ''}` : isDraft ? `Draft ${loaded?.number ?? ''}` : loaded?.status === 'open' ? 'Correct rejected material lines' : editing ? 'Change and resubmit request' : 'New material request';
  const back = () => (requisitionId ? navigation.navigate('RequisitionDetail', { id: requisitionId }) : parentId ? navigation.navigate('RequisitionDetail', { id: parentId }) : navigation.navigate('ProjectDetail', { id: projectId }));
  if (loadError) return <AppScreen title={title} onBack={back}><ErrorState message={loadError} /></AppScreen>;
  if (!rows) return <AppScreen title={title} onBack={back}><ActivityIndicator /></AppScreen>;

  if (queued) {
    return (
      <AppScreen title={title} onBack={back} testID="new-requisition-screen">
        <Text style={styles.queued} testID="req-queued">
          No network. Your request is saved on this phone and will be sent automatically when you are back online. You will see it in the request list after that.
          {picked.length ? ' Attachments are not saved offline: add them to the request once it is sent.' : ''}
        </Text>
        <Button title="Back to project" onPress={back} testID="req-queued-back" />
      </AppScreen>
    );
  }

  const sending = !editing || isDraft;
  return (
    <AppScreen title={title} subtitle="Enter the quantity you need for each item, check the summary and send" onBack={back} testID="new-requisition-screen">
      {linkedTo ? (
        <View style={styles.linkBox} testID="req-additional-info">
          <Text style={styles.linkText}>This is a new request linked to {linkedTo.number}, for the same project. {linkedTo.number} and its approvals stay as they are; this one gets its own number and approval.</Text>
          <TextField label="Why is more material needed? (required)" value={whyMore} onChangeText={(v) => { setWhyMore(v); setError(''); }} maxLength={300} placeholder="e.g. Second server room added; clamps short for floor 3" testID="req-additional-reason" />
        </View>
      ) : null}
      {!editing && !parentId && projectId ? <Button title="Upload the request from Excel" variant="outline" onPress={() => navigation.navigate('MrImport', { projectId })} testID="req-upload-excel" style={{ alignSelf: 'flex-start' }} /> : null}
      {!editing && !parentId && projects.length > 1 ? (
        <ChoiceChips label="1. Project" options={projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} value={projectId} onChange={chooseProject} testID="req-project" />
      ) : current ? (
        <Text style={styles.section} testID="req-project-fixed">1. Project: {current.code} · {current.name}</Text>
      ) : null}
      <TextField label="2. Delivery address" value={address} onChangeText={setAddress} placeholder="Site address, gate, floor…" maxLength={300} multiline testID="req-address" />

      <View style={styles.sectionHead}>
        <Text style={styles.section}>3A. BOQ material</Text>
        <Text style={styles.muted}>Type the quantity you need now in the blue “Quantity to request” box of each item. Leave it empty for items you do not need.</Text>
      </View>
      {rows.length === 0 ? <EmptyState title="No BOQ items" body="Add extra / non-BOQ material below, or ask the office to load this project's work order." /> : null}
      {over ? (
        <View style={styles.warn} testID="over-boq-warning">
          <Text style={styles.warnTitle}>This goes beyond the work order (BOQ)</Text>
          {over.map((o) => (
            <Text key={o.field} style={styles.warnLine}>
              S.No {o.serialNo}: BOQ {formatNumber(o.boqQty)}, already requested {formatNumber(o.previouslyRequested)}, now {formatNumber(o.qtyRequested)} →{' '}
              <Text style={styles.extra}>{formatNumber(o.overBy)} extra</Text>
            </Text>
          ))}
          <Text style={styles.warnBody}>Do you really need the extra quantity? The extra goes as a separate BOQ variation: the MD or an authorized project manager must approve it before this request can be approved and anything extra bought.</Text>
          <TextField label="Reason" testID="over-reason" value={reason} onChangeText={(v) => { setReason(v); setReasonError(''); }} error={reasonError} placeholder="e.g. Client approved 2 extra on call, PO amendment coming" />
          <View style={styles.row}>
            <Button title="Yes, request with a variation" onPress={confirmOver} loading={busy === 'send'} testID="over-confirm" />
            <Button title="No, change quantities" variant="ghost" onPress={() => { setOver(null); setReason(''); setReviewing(false); }} testID="over-cancel" />
          </View>
        </View>
      ) : null}
      {rows.length > 5 ? <TextField label="Search BOQ items" value={search} onChangeText={setSearch} placeholder="S.No or description" testID="req-search" /> : null}
      {boqOptions.length > 1 ? <SelectField label="BOQ number" placeholder="All approved BOQs" options={[{ value: '', label: 'All approved BOQs' }, ...boqOptions]} value={boqId} onChange={setBoqId} testID="req-boq-filter" /> : null}
      <MrSpreadsheet items={rows} value={mrRows} onChange={(next) => { setMrRows(next); edited(); }} />

      <View style={styles.extraSection} testID="req-extra-section">
        <Text style={styles.section}>3B. Extra / non-BOQ material (for execution)</Text>
        <Text style={styles.muted}>Material needed on site that is not a separate BOQ line. It is marked as extra for the approver and never changes the BOQ quantity or rate.</Text>
        {rows.length ? <PackageMaterialLines boq={rows} value={extras} onChange={(v) => { setExtras(v); edited(); }} /> : null}
        <ExtraMaterialLines value={others} onChange={(v) => { setOthers(v); edited(); }} />
      </View>

      {approvers.length ? (
        <ChoiceChips
          label="Send for approval to"
          value={approverId}
          onChange={setApproverId}
          options={approvers.map((a) => ({ value: a.id, label: `${a.name} · ${a.label}` }))}
          testID="req-approver"
        />
      ) : null}
      <TextField label="4. Required date (YYYY-MM-DD, optional)" value={neededBy} onChangeText={setNeededBy} placeholder="2026-12-01" maxLength={10} testID="req-needed-by" />
      <TextField label="5. Remarks (optional)" value={remarks} onChangeText={setRemarks} testID="req-note" placeholder="e.g. Needed for floors 1-5" maxLength={500} multiline />
      <AttachmentPicker picked={picked} onPick={setPicked} existing={existing} onRemoveExisting={editing ? removeExisting : undefined} />

      <RequestSummary lines={summary} review={reviewing} />
      {error ? <ErrorBanner message={error} testID="req-error" /> : null}
      {!over ? (
        <View style={styles.actions}>
          {reviewing ? (
            <>
              <Button title={sending ? 'Submit for approval' : 'Resubmit for approval'} onPress={() => send()} loading={busy === 'send'} testID="req-submit" />
              <Button title="Back to edit" variant="ghost" onPress={() => setReviewing(false)} testID="req-edit" />
            </>
          ) : (
            <Button title={`Review request (${count} item${count === 1 ? '' : 's'})`} onPress={review} testID="req-review-open" />
          )}
          {sending ? <Button title="Save draft" variant="outline" onPress={() => send(undefined, true)} loading={busy === 'draft'} testID="req-save-draft" /> : null}
        </View>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  queued: { fontSize: 15, color: colors.text, lineHeight: 22 },
  section: { fontSize: 16, fontWeight: '800', color: colors.text },
  sectionHead: { gap: 2 },
  muted: { fontSize: 13, color: colors.textMuted },
  extra: { color: colors.danger, fontWeight: '700' },
  extraSection: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: '#FCD34D', backgroundColor: '#FFFBEB' },
  linkBox: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: '#66C6E3', backgroundColor: '#E6F4F8' },
  linkText: { fontSize: 14, color: '#003B5C' },
  warn: { borderWidth: 1, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2', borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  warnTitle: { fontSize: 17, fontWeight: '800', color: colors.danger },
  warnLine: { fontSize: 14, color: colors.text },
  warnBody: { fontSize: 14, color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' },
});
