import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canEditBoq, PERMS } from '../../../shared/permissions';
import { saveBlob } from '../../../shared/download';
import { ROLE_LABEL } from '../../team/types';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { AskedAbove } from '../../../shared/ui/AskedAbove';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Lines, Panel, Steps } from '../../../shared/ui/page';
import { colors, radius } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import { projectFinanceApi, type Revision } from '../../projectFinance/projectFinanceApi';
import { openPrint } from '../../invoice/invoiceApi';
import { BoqTable } from './BoqTable';
import { BoqLinks, plainFrame, Strip, type BoqFrame } from './BoqFrame';
import { BOQ_WIDE_MIN, BoqGroupedTable, BoqUnitTotals } from './BoqGroupedTable';
import { ItemBar, ItemCard, itemSteps, leftToAsk, useQuantities } from './BoqItemProgress';
import { UnitChangeCards, UnitChangeTable } from './BoqUnitChange';
import { ExecutionSources } from '../../material/components/ExecutionSources';
import { BoqItemForm } from './BoqItemForm';
import { BoqColumnsSheet } from './BoqColumnsSheet';
import { BoqLineHistory } from './BoqLineHistory';
import { BoqAddendumExtras } from './BoqAddendumExtras';
import { BoqRevisionsPanel } from './BoqRevisionsPanel';
import { BoqVariationPanel } from './BoqVariationPanel';
import { isDraftRow, useBoqSheetEdit, type SheetMode } from './useBoqSheetEdit';
import { toSheetLine } from './boqSheetRows';
import { BOQ_FORMAT_LABEL, DEFAULT_BOQ_COLUMNS, type BoqFormat, type BoqItem, type BoqView, type BoqViewLine, type Project } from '../types';

// Addendum lines are numbered under their BOQ: 002.1, 002.2.
const nextSerial = (items: BoqItem[], prefix?: string) => {
  if (prefix) return `${prefix}.${Math.max(0, ...items.map((i) => Number(i.serialNo.split('.').pop())).filter(Number.isInteger)) + 1}`;
  const nums = items.map((i) => Number(i.serialNo)).filter((n) => Number.isInteger(n));
  return nums.length ? String(Math.max(...nums) + 1) : String(items.length + 1);
};
// The cells Enter goes through in a line, as shown above the sheet of a draft BOQ.
const WAY: [string, string][] = [['serialNo', 'Sr. No.'], ['description', 'Description'], ['specification', 'Specification'], ['unit', 'Unit'], ['quantity', 'Tender Qty'], ['rate', 'Unit Price'], ['itemCode', 'BOQ No.'], ['remarks', 'Remarks']];
const STATUS = { draft: ['Draft', 'neutral'], submitted: ['Pending Approval', 'warning'], approved: ['Approved', 'success'], rejected: ['Rejected', 'danger'], revision_required: ['Reapproval Required', 'warning'] } as const;
const OPEN = ['draft', 'rejected', 'revision_required'];

// format / boqId: the BOQ's own pricing format and id (the format is the BOQ's, not the project's). addendum: it has
// its own approval, revisions, totals and comments; without it this is the tender BOQ.
// frame: puts the name, buttons and content in the page. chooser: which BOQ is open, when the project has several.
// byRule: the approvers follow who created the BOQ, so none is chosen here. own: created by this person under "Create BOQs".
type Props = { project: Project; format: BoqFormat; boqId: string; addendum?: boolean; byRule?: boolean; own?: boolean; assigneeId?: string; frame?: BoqFrame; chooser?: ReactNode; navigation: NativeStackNavigationProp<RootStackParamList>; onChanged: () => void };

// One BOQ of a project (tender or addendum) as a spreadsheet, with every BOQ action around it (approval, Excel / CSV / print, import,
// columns, rows, history, revisions); shown on the project page and on the BOQ page once a project is chosen.
export function ProjectBoqPanel({ project, format, boqId, addendum = false, byRule = false, own = false, assigneeId, frame = plainFrame, chooser, navigation, onChanged }: Props) {
  const id = project.id;
  const { user } = useAuth();
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const [items, setItems] = useState<BoqItem[]>([]);
  // 3B: the BOQ joined with execution / approved qty. Loaded on its own so the BOQ still shows if it fails.
  const [view, setView] = useState<BoqView | null>(null);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [viewError, setViewError] = useState('');
  const [notice, setNotice] = useState('');
  // The form: phones, the custom-column layout and "More fields" (specification, split supply / installation rates).
  const [editing, setEditing] = useState<BoqItem | 'new' | null>(null);
  const { width } = useWindowDimensions();
  const [columnsOpen, setColumnsOpen] = useState(false);
  const phone = width < BOQ_WIDE_MIN;
  // On a phone: the sheet itself (to add rows), or one item with the way it has gone.
  const [phoneSheet, setPhoneSheet] = useState(false);
  const [openLine, setOpenLine] = useState('');
  const [cell, setCell] = useState<{ id: string; key: string } | null>(null);
  const { figuresOf, reload: reloadQuantities } = useQuantities(id);
  const [busy, setBusy] = useState('');
  // The client's sheet (Tendering | Variation | Execution) or the project's own column set.
  const [layout, setLayout] = useState<'grouped' | 'columns'>('grouped');
  const [saving, setSaving] = useState({ saving: 0, failed: 0 });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [source, setSource] = useState<BoqViewLine | null>(null); // whose execution issues are shown
  const [reason, setReason] = useState('');
  // Draws the Variations list again after the sheet saves into it.
  const [variationStamp, setVariationStamp] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reads the BOQ again without clearing what is on screen (totals, other people's changes).
  const load = useCallback(async () => {
    projectApi.boqView(id, boqId).then(setView).catch(() => setViewError('Execution and approved quantities could not be loaded.'));
    if (!addendum) projectFinanceApi.revisions(id).then(setRevisions).catch(() => undefined); // the tender BOQ's own
    reloadQuantities();
    try {
      setItems(await projectApi.boq(id, boqId));
    } catch (e) {
      setViewError(e instanceof ApiError ? e.message : 'Could not load the BOQ');
    }
  }, [id, boqId, addendum, reloadQuantities]);
  useEffect(() => { setEditing(null); setColumnsOpen(false); setView(null); setViewError(''); void load(); }, [load]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // Coming back from Approvals: read the decided status again, without reloading the page.
  useEffect(() => navigation.addListener?.('focus', () => { void load(); }), [navigation, load]);
  // After cell edits: one quiet reload a moment later, for the totals.
  const refreshSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void load(); onChanged(); }, 900);
  }, [load, onChanged]);
  const patchLine = useCallback((lineId: string, item: Partial<BoqItem>) => {
    setView((v) => (v ? { ...v, lines: v.lines.map((l) => (l.id === lineId ? { ...l, ...item } : l)) } : v));
    setItems((all) => all.map((i) => (i.id === lineId ? { ...i, ...item } : i)));
    refreshSoon();
  }, [refreshSoon]);

  const addLine = useCallback((line: BoqViewLine) => {
    setView((v) => (v ? { ...v, lines: [...v.lines, line] } : v));
    setItems((all) => [...all, line]);
    refreshSoon();
  }, [refreshSoon]);

  const afterChange = async () => {
    setEditing(null);
    setConfirmDelete(false);
    await load();
    onChanged();
  };
  // A BOQ stays a draft until it is approved. The tender BOQ is also closed by the project's lock.
  const boqStatus = view?.boqStatus ?? (!addendum && project.boqLocked ? 'approved' : 'draft');
  const openBoq = OPEN.includes(boqStatus) && (addendum || !project.boqLocked);
  const ownBoq = addendum && own; // someone who works only on the BOQs they created
  const editBoq = canEditBoq(user) || (ownBoq && openBoq);
  const isMd = user?.role === 'owner';
  const pendingRevision = revisions.find((r) => r.status === 'pending_approval' && r.revisionNo > 0); // 0 is the baseline itself
  // An addendum's waiting revision shows on its lines.
  const revisionWaits = Boolean(pendingRevision) || Boolean(view?.lines.some((l) => l.approvalStatus === 'revision_pending'));
  const currentRevision = Math.max(0, ...revisions.filter((r) => r.status === 'applied').map((r) => r.revisionNo));
  const baselineApproval = revisions.find((r) => r.revisionNo === 0);
  // The owner is told whom a waiting BOQ waits for; nobody else is.
  const waitingFor = (baselineApproval?.waitingFor ?? []).map((w) => `${w.name} (${ROLE_LABEL[w.role] ?? w.role})`).join(' or ');
  const ownerCanFinish = isMd && Boolean(baselineApproval?.ownerCanFinish);
  const sheetOn = (!phone || phoneSheet) && layout === 'grouped' && !!view;
  const mode: SheetMode = !editBoq || !sheetOn ? 'none' : openBoq ? 'direct' : boqStatus === 'approved' && !revisionWaits ? 'revise' : 'none';
  const money = Boolean(view?.lines.some((l) => l.rate !== undefined)) || (isMd && !view?.lines.length);
  // Approved BOQ: variation quantities by the owner or the person it is given to; new variation items by BOQ editors.
  const approved = boqStatus === 'approved';
  const mayVary = approved && (isMd || (Boolean(assigneeId) && assigneeId === user?.id));
  const addItems = approved && editBoq && sheetOn;
  const split = format === 'supply_installation';
  const prefix = addendum ? view?.boqNumber?.replace('BOQ-', '') : undefined;
  const serial = nextSerial(items, prefix);
  const sheet = useBoqSheetEdit({
    approved, vary: mayVary && sheetOn, addItems,
    onVariationSaved: () => { setNotice('Sent for approval. It counts once it is approved.'); setReason(''); setVariationStamp((n) => n + 1); void load(); onChanged(); },
    projectId: id, boqId, addendum, mode, money, split, lines: view?.lines ?? [], nextSerial: serial, patchLine, addLine,
    // Enter past the last cell adds a row only where "+ Add row" itself adds one in the sheet.
    appendOnEnter: (openBoq && mode === 'direct' && format === 'sitc') || addItems,
    refresh: () => { void load(); onChanged(); },
    onRevision: (r) => { setNotice(!r ? 'The change is saved. The approved BOQ changes once it is approved.' : r.status === 'applied' ? `The BOQ is updated (change ${r.revisionNo}).` : `Change ${r.revisionNo} is sent for approval. The approved BOQ stays as it is until it is approved.`); setReason(''); void load(); onChanged(); },
  });
  // Variation items sit in the same sheet, whatever their approval; only approved ones are counted in totals.
  const lines = useMemo(() => [...(view?.lines ?? []).map(toSheetLine), ...sheet.drafts], [view?.lines, sheet.drafts]);
  // The item whose way is shown under the sheet: the one of the chosen cell, else the first.
  const row = lines.find((l) => l.id === cell?.id) ?? lines[0];
  const rowId = row?.id;
  useEffect(() => { setConfirmDelete(false); setHistoryOpen(false); }, [rowId]);

  const run = async (key: string, fn: () => Promise<unknown>, failed: string) => {
    setViewError('');
    setNotice('');
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      setViewError(e instanceof ApiError ? e.message : failed);
    } finally {
      setBusy('');
    }
  };
  const submitBoq = () => {
    void run('submit', async () => { await (addendum ? projectFinanceApi.submitBoq(id, boqId) : projectFinanceApi.lock(id)); await afterChange(); }, 'Could not submit the BOQ');
  };
  const exportBoq = (kind: 'xlsx' | 'csv') => run(kind, async () => {
    if (!saveBlob(await projectApi.exportBoq(id, kind, boqId), `${project.code}-${addendum ? view?.boqNumber ?? boqId : 'boq'}.${kind}`)) setViewError('Export the BOQ from the web app on a computer.');
  }, 'Export failed');
  const printBoq = () => run('print', async () => openPrint((await projectApi.boqPrintLink(id, boqId)).url), 'Could not open the BOQ print');
  const columns = view?.columns ?? project.boqColumns ?? DEFAULT_BOQ_COLUMNS;
  const [label, tone] = STATUS[boqStatus];
  const saveText = saving.failed ? `${saving.failed} cell${saving.failed === 1 ? '' : 's'} not saved` : saving.saving ? 'Saving…' : mode === 'direct' ? 'All changes saved' : '';
  const formLayout = editBoq && !sheetOn; // phones and the custom-column layout edit in the form


  const addsInSheet = approved || (format === 'sitc' && openBoq);
  const addRow = () => {
    if (!addsInSheet || !view) { setEditing('new'); return; }
    setLayout('grouped');
    if (phone) setPhoneSheet(true);
    sheet.addRow();
  };
  const mayAdd = editBoq && (openBoq || (addsInSheet && Boolean(view)));
  const typing = mode === 'direct' && Boolean(view);
  const revising = approved && sheet.changeCount > 0;
  const f = row && !isDraftRow(row) ? figuresOf(row) : null;
  const shownItem = phone && !phoneSheet ? lines.find((l) => l.id === openLine) : undefined;
  const icons = !phone;
  const mayRequest = can(user, PERMS.REQUISITION_CREATE);
  const mayLock = (manage || (addendum && isMd) || (byRule && own)) && openBoq && items.length > 0;

  const files = items.length ? (
    <>
      <Button title="Excel" icon="download" variant="outline" onPress={() => exportBoq('xlsx')} loading={busy === 'xlsx'} testID="export-boq" />
      <Button title="PDF" icon="download" variant="outline" onPress={printBoq} loading={busy === 'print'} testID="print-boq" />
    </>
  ) : null;
  const upload = !editBoq ? null : openBoq
    ? <Button title="Upload BOQ" icon="upload" variant="outline" onPress={() => navigation.navigate('BoqImport', { id, boqId })} testID="import-boq" />
    : !addendum && boqStatus === 'approved' && items.length ? <Button title="Upload BOQ" icon="upload" variant="outline" onPress={() => navigation.navigate('BoqImport', { id, format, mode: 'upsert' })} testID="update-boq-csv" /> : null;
  const add = mayAdd ? <Button title="Add Row" icon={icons ? 'plus' : undefined} variant="outline" onPress={addRow} style={phone ? styles.flex : undefined} testID={openBoq ? 'add-boq-item' : 'add-boq-revision-row'} /> : null;
  const send = mayLock ? <Button title={isMd ? 'Approve BOQ' : 'Send For Approval'} onPress={submitBoq} loading={busy === 'submit'} style={phone ? styles.flex : undefined} testID="boq-submit" /> : null;
  const saveUnit = <Button title="Save" loading={busy === 'unit'} onPress={() => run('unit', sheet.saveUnit, 'Could not save the unit')} style={phone ? styles.flex : undefined} testID="boq-unit-save" />;
  const sendRevision = (
    <>
      <Button title="Discard" variant="outline" onPress={sheet.discard} style={phone ? styles.flex : undefined} testID="boq-revise-discard" />
      <Button title={isMd && !sheet.variationCount ? 'Update BOQ' : 'Send For Approval'} disabled={reason.trim().length < 5 || sheet.unfinished} loading={busy === 'revise'} onPress={() => run('revise', () => sheet.submitRevision(reason), 'Could not send the change')} style={phone ? styles.flex : undefined} testID="boq-revise-submit" />
    </>
  );

  const sources = source ? <ExecutionSources projectId={id} workOrderItemId={source.id} title={`Execution, ${source.serialNo} ${source.description}`} onClose={() => setSource(null)} /> : null;
  const rowActions = (l: BoqViewLine) => (isDraftRow(l) ? <Button title="Remove New Row" variant="outline" onPress={() => sheet.dropRow(l.id)} testID="boq-row-remove" /> : (
    <>
      {openBoq && editBoq ? <Button title="Copy Row" variant="outline" loading={busy === 'dup'} onPress={() => run('dup', async () => { await projectApi.duplicateItem(id, l.id); await afterChange(); }, 'Could not copy the row')} testID="boq-row-duplicate" /> : null}
      {openBoq && editBoq && !confirmDelete ? <Button title="Delete Row" variant="outline" onPress={() => setConfirmDelete(true)} testID="boq-row-delete" /> : null}
      {openBoq && editBoq && confirmDelete ? (
        <>
          <Button title={`Yes, Delete ${l.serialNo}`} style={styles.danger} loading={busy === 'del'} onPress={() => run('del', async () => { await projectApi.deleteItem(id, l.id); sheet.setSelected(null); setOpenLine(''); await afterChange(); }, 'Could not delete the row')} testID="boq-row-confirm-delete" />
          <Button title="Keep It" variant="outline" onPress={() => setConfirmDelete(false)} />
        </>
      ) : null}
      {openBoq && editBoq ? <Button title="More Fields" variant="outline" onPress={() => { setOpenLine(''); setEditing(l); }} testID="boq-row-more" /> : null}
      <Button title={historyOpen ? 'Hide History' : 'Row History'} variant="outline" onPress={() => setHistoryOpen((o) => !o)} testID="boq-row-history" />
      <Button title="Execution Source" variant="outline" onPress={() => setSource(l)} testID="boq-row-execution" />
    </>
  ));

  // Phone: one item of the BOQ, or its new unit.
  if (phone && sheet.unitChange && phoneSheet) {
    const c = sheet.unitChange;
    return frame({
      title: `${c.line.serialNo}. ${c.line.description}`, help: 'Quantity changes, total stays the same', onBack: sheet.dropUnit, alone: true,
      footer: <><Button title="Cancel" variant="outline" onPress={sheet.dropUnit} style={styles.flex} testID="boq-unit-cancel" />{saveUnit}</>,
      children: <UnitChangeCards change={c} onUnit={(unit) => void sheet.edit?.commit(c.line, 'unit', unit)} />,
    });
  }
  if (shownItem) {
    const figures = figuresOf(shownItem);
    const left = figures ? leftToAsk(figures) : 0;
    return frame({
      title: shownItem.description, help: 'How much is asked, received and fixed', onBack: () => setOpenLine(''), alone: true,
      footer: mayRequest && boqStatus === 'approved' && left > 0 ? <Button title={`Ask For ${formatNumber(left)} ${shownItem.unit}`} icon="clipboard" onPress={() => navigation.navigate('NewRequisition', { projectId: id })} style={styles.flex} testID="boq-item-ask" /> : undefined,
      children: (
        <View style={styles.wrap} testID="boq-item-page">
          {figures ? <Panel><ItemBar f={figures} /><Steps items={itemSteps(figures)} /></Panel>
            : <Panel><Lines items={[{ label: 'In BOQ', value: `${formatNumber(shownItem.revisedQty ?? shownItem.quantity)} ${shownItem.unit}` }]} /></Panel>}
          {figures ? <Panel><View style={styles.between}><Text style={styles.b}>Left To Ask</Text><Text style={styles.big}>{formatNumber(left)} {shownItem.unit}</Text></View></Panel> : null}
          <View style={styles.row}>{rowActions(shownItem)}</View>
          {sources}
          {historyOpen ? <Panel title="Row History"><BoqLineHistory itemId={shownItem.id} /></Panel> : null}
        </View>
      ),
    });
  }

  const right = phone ? undefined : sheet.unitChange ? <>{files}<Button title="Cancel" variant="outline" onPress={sheet.dropUnit} testID="boq-unit-cancel" />{saveUnit}</>
    : revising ? <>{files}{typing ? null : add}{sendRevision}</> : <>{files}{upload}{typing ? null : add}{send}</>;
  const enterVariation = mayVary ? <Button title="Enter Variation" variant="outline" onPress={() => { setLayout('grouped'); setPhoneSheet(true); }} style={styles.flex} testID="boq-enter-variation" /> : null;
  const footer = !phone ? undefined : revising ? <>{add}{sendRevision}</> : phoneSheet ? <>{add}{send}</>
    : add || send || mayRequest || enterVariation ? <>{add}{enterVariation}{send ?? (mayRequest ? <Button title="Ask For Material" onPress={() => navigation.navigate('NewRequisition', { projectId: id })} style={styles.flex} testID="boq-ask-material" /> : null)}</> : undefined;
  const help = sheet.unitChange ? 'Choose a new unit from the list. The quantity is worked out again and the total amount stays the same.'
    : revising ? 'Change the number in the sheet and write the reason. It goes for approval before the BOQ changes.'
      : phoneSheet ? 'Press Next to go to the next box' : phone ? 'All work of this project, with quantities'
        : typing ? 'Type in the sheet and press Enter to go to the next box, and then to the next line.' : undefined;
  const hint = sheet.pendingDrafts ? `New row: fill Description, Unit and ${approved ? 'Variation Qty' : 'Quantity'} to save it.` : undefined;
  const tender = view?.summary?.tender.amount;
  const typed = sheet.drafts.length;

  return frame({
    title: phoneSheet ? 'BOQ, New Row' : undefined, alone: phoneSheet, help, right, footer, onBack: phoneSheet ? () => setPhoneSheet(false) : undefined,
    links: <BoqLinks project={project} active={revising ? 'changes' : 'items'} navigation={navigation} />,
    children: (
    <View style={styles.wrap} testID="project-boq-panel">
      {chooser}
      {viewError ? <ErrorBanner message={viewError} testID="boq-view-error" /> : null}
      {notice ? <Text style={styles.notice} testID="boq-notice">{notice}</Text> : null}
      {boqStatus === 'submitted' ? (
        <View style={styles.banner}>
          <Text style={styles.bannerText} testID="boq-readonly">This BOQ is waiting for {waitingFor || 'approval'}. {ownerCanFinish ? 'You are the owner, so you can approve it now.' : 'It cannot be changed until it is approved or sent back.'}</Text>
          {ownerCanFinish ? <Button title="Approve BOQ" onPress={submitBoq} loading={busy === 'submit'} testID="boq-owner-approve" />
            : can(user, PERMS.APPROVAL_ACT) ? <Button title="Open Approvals" variant="outline" onPress={() => navigation.navigate('Approvals')} testID="boq-review-approval" /> : null}
        </View>
      ) : null}
      {approved && revisionWaits ? <View style={styles.banner}><Text style={styles.bannerText} testID="boq-readonly">{pendingRevision ? `Change ${pendingRevision.revisionNo}` : 'A change'} is waiting for approval. The BOQ below is the approved one. It can be changed again after the answer.</Text></View> : null}
      {/* Approved BOQ: typed changes and new variation items are collected here and saved together. */}
      {revising ? (
        <View style={styles.banner} testID="boq-revise-bar">
          <Text style={styles.bannerText}><Text style={styles.b}>{sheet.changeCount} change{sheet.changeCount === 1 ? '' : 's'} ready.</Text> The approved BOQ stays as it is until this is approved.</Text>
          <TextInput value={reason} onChangeText={setReason} placeholder="Write why the BOQ must change" placeholderTextColor={colors.textMuted} accessibilityLabel="Reason for the change" maxLength={500} style={styles.reason} testID="boq-revise-reason" />
        </View>
      ) : null}
      {typing && !phone && !sheet.unitChange ? (
        <View style={styles.way} testID="boq-row-bar">
          <Text style={styles.b}>Press Enter To Move</Text>
          {WAY.flatMap(([key, label]): [string, string][] => (key !== 'rate' ? [[key, label]] : !money ? [] : split ? [['supplyRate', 'Supply Rate'], ['installationRate', 'Installation Rate']] : [[key, label]])).map(([key, label]) => (
            <View key={key} style={styles.wayStep}><Text style={[styles.key, cell?.key === key && styles.keyOn]}>{label}</Text><Text style={styles.arrow}>→</Text></View>
          ))}
          <Text style={styles.key}>Next Line</Text>
          <View style={styles.flex} />
          {add}
        </View>
      ) : null}
      {sources}
      {columnsOpen ? (
        <BoqColumnsSheet
          columns={columns}
          onCancel={() => setColumnsOpen(false)}
          onSave={async (cols) => {
            const saved = await projectApi.saveColumns(id, cols);
            setView((v) => (v ? { ...v, columns: saved } : v));
            onChanged();
            setColumnsOpen(false);
          }}
        />
      ) : null}
      {editing ? (
        <BoqItemForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? undefined : editing}
          format={format}
          money={money || can(user, PERMS.COMMERCIAL_VIEW)}
          suggestedSerial={serial}
          onCancel={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === 'new') await projectApi.addItem(id, { ...input, boqId });
            else await projectApi.updateItem(id, editing.id, input);
            await afterChange();
          }}
          onDuplicate={editing === 'new' ? undefined : async () => { await projectApi.duplicateItem(id, editing.id); await afterChange(); }}
          onDelete={editing === 'new' ? undefined : async () => { await projectApi.deleteItem(id, editing.id); await afterChange(); }}
        />
      ) : null}

      {items.length === 0 && !sheet.drafts.length ? (
        <EmptyState title="No BOQ items yet" body={editBoq ? 'Upload the Excel file of the client, or add rows one by one.' : 'The office has not added the work list yet.'} />
      ) : view && layout === 'grouped' ? (
        <BoqGroupedTable
          lines={lines} summary={openBoq || revising || phoneSheet ? undefined : view.summary} split={split} units={false} edit={sheet.edit} onStatus={setSaving} note={hint} sheet={phoneSheet} maxHeight={phoneSheet ? '46vh' : undefined}
          onCell={(l, key) => setCell({ id: l.id, key })} onExecution={(l) => { if (!isDraftRow(l)) setSource(l); }} onPressItem={(l) => { setHistoryOpen(false); setOpenLine(l.id); }}
          cardExtra={(l) => { const x = figuresOf(l); return x ? <View style={styles.gap}><ItemBar f={x} /><Text style={styles.muted}>{formatNumber(leftToAsk(x))} left to ask</Text></View> : null; }}
          under={sheet.unitChange ? <UnitChangeTable change={sheet.unitChange} /> : !phone && !openBoq && !revising && row && row.tendered !== false && f ? <ItemCard line={row} f={f} /> : null}
        />
      ) : (
        <BoqTable columns={columns} lines={view?.lines ?? items} onPressItem={formLayout && openBoq ? (i) => setEditing(i) : undefined} />
      )}
      {openBoq && !sheet.unitChange && (items.length || typed) ? (
        <Strip testID="boq-draft-totals" items={[
          { label: 'Rows', value: `${items.length} saved${typed ? `, ${typed} being typed` : ''}` },
          ...(money && tender !== undefined ? [{ label: 'Tendering Total', value: formatMoney(tender) }] : []),
          ...(saveText ? [{ label: 'Saved', value: saveText, tone: saving.failed ? 'bad' as const : undefined, valueTestID: 'boq-save-state' }] : []),
        ]} />
      ) : null}
      {mayLock && !isMd ? <AskedAbove testID="boq-asked-above" /> : null}

      {phoneSheet ? row && cell ? <View style={styles.row}>{rowActions(row)}</View> : null : (
      <>
      <Panel title="More" right={<StatusChip label={label} tone={tone} testID="boq-status" />} testID="boq-more"
        note={`${addendum ? `Addendum BOQ${view?.boqNumber ? ` ${view.boqNumber}, ${view.boqName}` : ''}` : 'Tender BOQ'}, ${BOQ_FORMAT_LABEL[format]}${currentRevision ? `, changed ${currentRevision} time${currentRevision === 1 ? '' : 's'}` : ''}${baselineApproval ? `. Sent for approval ${formatDate(baselineApproval.createdAt)}` : ''}`}>
        {baselineApproval?.decision ? <Text style={styles.muted} testID="boq-approval-info">{{ approved: 'Approved', rejected: 'Rejected', sent_back: 'Sent back' }[baselineApproval.decision.action]} by {baselineApproval.decision.by ?? '—'} on {formatDate(baselineApproval.decision.at)}{baselineApproval.decision.comment ? `: ${baselineApproval.decision.comment}` : ''}</Text>
          : baselineApproval ? <Text style={styles.muted} testID="boq-approval-info">{baselineApproval.status === 'applied' ? 'Approved' : 'Waiting for approval'}</Text> : null}
        <View style={styles.row}>
          {phone ? <>{files}{upload}</> : null}
          {phone ? <Button title="Changes" variant="outline" onPress={() => navigation.navigate('ProjectVariations', { id })} testID="boq-more-changes" /> : null}
          {phone ? <Button title="Quantities" variant="outline" onPress={() => navigation.navigate('ProjectQuantities', { id })} testID="boq-more-quantities" /> : null}
          {items.length ? <Button title="CSV File" icon="download" variant="outline" onPress={() => exportBoq('csv')} loading={busy === 'csv'} testID="export-boq-csv" /> : null}
          {!addendum && editBoq && items.length && openBoq ? <Button title="Update From Excel" icon="upload" variant="outline" onPress={() => navigation.navigate('BoqImport', { id, format, mode: 'upsert' })} testID="update-boq-csv" /> : null}
          {items.length && view ? <Button title={layout === 'grouped' ? 'Other Columns' : 'Back To The Sheet'} variant="outline" onPress={() => setLayout(layout === 'grouped' ? 'columns' : 'grouped')} testID={layout === 'grouped' ? 'boq-layout-columns' : 'boq-layout-grouped'} /> : null}
          {manage && layout === 'columns' ? <Button title="Choose Columns" variant="outline" onPress={() => setColumnsOpen(true)} testID="boq-columns" /> : null}
          {!phone && row && (cell || openBoq) ? rowActions(row) : null}
        </View>
        {historyOpen && row && !isDraftRow(row) ? <BoqLineHistory itemId={row.id} /> : null}
        <BoqUnitTotals lines={lines.filter((l) => !isDraftRow(l) && (l.tendered !== false || l.approvalStatus === 'approved'))} />
      </Panel>
      {addendum ? <BoqAddendumExtras projectId={id} boqId={boqId} stamp={view} /> : null}
      <BoqVariationPanel key={variationStamp} lineIds={view?.lines.map((l) => l.id)} projectId={id} onChanged={() => { void load(); onChanged(); }} onReview={() => navigation.navigate('Approvals')} onOpenAll={() => navigation.navigate('ProjectVariations', { id })} />
      <BoqRevisionsPanel revisions={revisions} />
      </>
      )}
    </View>
    ),
  });
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  gap: { gap: 4 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  big: { fontSize: 22, lineHeight: 28, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  notice: { fontSize: 15, color: colors.success, fontWeight: '600' },
  way: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7, paddingHorizontal: 16, paddingVertical: 9, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  wayStep: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  key: { fontSize: 15, lineHeight: 21, color: colors.text, borderWidth: 1, borderBottomWidth: 3, borderColor: colors.borderStrong, borderRadius: radius.sm, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: colors.surface },
  keyOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft, fontWeight: '600' },
  arrow: { fontSize: 14, color: colors.textMuted },
  banner: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFBEB', borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 13 },
  bannerText: { flexGrow: 1, flexShrink: 1, flexBasis: 280, fontSize: 15, lineHeight: 21, color: colors.text },
  reason: { flexGrow: 1, flexBasis: 260, minHeight: 42, fontSize: 15, color: colors.text, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface },
  danger: { backgroundColor: colors.danger },
});
