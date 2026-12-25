import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canEditBoq, PERMS } from '../../../shared/permissions';
import { saveBlob } from '../../../shared/download';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { SelectField } from '../../../shared/ui/SelectField';
import { breakpoints, colors, radius, spacing } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import { projectFinanceApi, type Revision } from '../../projectFinance/projectFinanceApi';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import type { ApproverOption } from '../../requisition/types';
import { openPrint } from '../../invoice/invoiceApi';
import { BoqTable } from './BoqTable';
import { BOQ_WIDE_MIN, BoqGroupedTable } from './BoqGroupedTable';
import { BoqItemForm } from './BoqItemForm';
import { BoqColumnsSheet } from './BoqColumnsSheet';
import { BoqLineHistory } from './BoqLineHistory';
import { BoqAdditionalWorkPanel } from './BoqAdditionalWorkPanel';
import { BoqRevisionsPanel } from './BoqRevisionsPanel';
import { BoqVariationPanel } from './BoqVariationPanel';
import { isDraftRow, useBoqSheetEdit, type SheetMode } from './useBoqSheetEdit';
import { BOQ_FORMAT_LABEL, DEFAULT_BOQ_COLUMNS, type BoqFormat, type BoqItem, type BoqView, type BoqViewLine, type Project } from '../types';

const nextSerial = (items: BoqItem[]) => {
  const nums = items.map((i) => Number(i.serialNo)).filter((n) => Number.isInteger(n));
  return nums.length ? String(Math.max(...nums) + 1) : String(items.length + 1);
};
const STATUS = { draft: ['Draft', 'neutral'], submitted: ['Pending Approval', 'warning'], approved: ['Approved', 'success'] } as const;

// format / boqId: the tender BOQ's own pricing format and id (the format is the BOQ's, not the project's).
// byRule: the approvers follow who created the BOQ, so none is chosen here. own: created by this person under "Create BOQs".
type Props = { project: Project; format: BoqFormat; boqId: string; byRule?: boolean; own?: boolean; navigation: NativeStackNavigationProp<RootStackParamList>; onChanged: () => void };

// A project's tender BOQ as a spreadsheet, with every BOQ action around it (approval, Excel / CSV / print, import,
// columns, rows, history, revisions); shown on the project page and on the BOQ page once a project is chosen.
export function ProjectBoqPanel({ project, format, boqId, byRule = false, own = false, navigation, onChanged }: Props) {
  const id = project.id;
  const { user } = useAuth();
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const editBoq = canEditBoq(user);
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
  // Phones keep the two main actions in view; exports and the CSV update open under "More actions".
  const [moreOpen, setMoreOpen] = useState(false);
  const allActions = width >= breakpoints.tablet || moreOpen;
  const [busy, setBusy] = useState('');
  // The client's sheet (Tendering | Variation | Execution) or the project's own column set.
  const [layout, setLayout] = useState<'grouped' | 'columns'>('grouped');
  const [saving, setSaving] = useState({ saving: 0, failed: 0 });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [approvers, setApprovers] = useState<ApproverOption[]>([]);
  const [approverId, setApproverId] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reads the BOQ again without clearing what is on screen (totals, other people's changes).
  const load = useCallback(async () => {
    projectApi.boqView(id).then(setView).catch(() => setViewError('Execution and approved quantities could not be loaded.'));
    projectFinanceApi.revisions(id).then(setRevisions).catch(() => undefined);
    try {
      setItems(await projectApi.boq(id));
    } catch (e) {
      setViewError(e instanceof ApiError ? e.message : 'Could not load the BOQ');
    }
  }, [id]);
  useEffect(() => { setEditing(null); setColumnsOpen(false); setView(null); setViewError(''); void load(); }, [load]);
  useEffect(() => {
    let live = true;
    setApproverId('');
    requisitionApi.approvers(id).then((rows) => { if (live) setApprovers(rows); }).catch(() => { if (live) setApprovers([]); });
    return () => { live = false; };
  }, [id]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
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
  // Tendering BOQs remain drafts until a single Owner/MD or project manager is selected for approval.
  const boqStatus = view?.boqStatus ?? (project.boqLocked ? 'approved' : 'draft');
  const openBoq = boqStatus === 'draft' && !project.boqLocked;
  const isMd = user?.role === 'owner';
  const pendingRevision = revisions.find((r) => r.status === 'pending_approval' && r.revisionNo > 0); // 0 is the baseline itself
  const currentRevision = Math.max(0, ...revisions.filter((r) => r.status === 'applied').map((r) => r.revisionNo));
  const baselineApproval = revisions.find((r) => r.revisionNo === 0);
  const sheetOn = width >= BOQ_WIDE_MIN && layout === 'grouped' && !!view;
  const mode: SheetMode = !editBoq || !sheetOn ? 'none' : openBoq ? 'direct' : boqStatus === 'approved' && !pendingRevision ? 'revise' : 'none';
  const money = Boolean(view?.lines.some((l) => l.rate !== undefined)) || (isMd && !view?.lines.length);
  const sheet = useBoqSheetEdit({
    projectId: id, mode, money, split: format === 'supply_installation', lines: view?.lines ?? [], nextSerial: nextSerial(items), patchLine, addLine,
    // Enter past the last cell adds a row only where "+ Add row" itself adds one in the sheet.
    appendOnEnter: openBoq && mode === 'direct' && format === 'sitc',
    refresh: () => { void load(); onChanged(); },
    onRevision: (r) => { setNotice(r.status === 'applied' ? `Revision ${r.revisionNo} is applied.` : `Revision ${r.revisionNo} is sent for approval. The approved BOQ stays as it is until it is approved.`); setReason(''); void load(); onChanged(); },
  });
  // Additional work that is pending or rejected is not part of the BOQ: it shows in the Additional work section with its status.
  const lines = useMemo(() => [...(view?.lines ?? []).filter((l) => l.tendered !== false || l.approvalStatus === 'approved'), ...sheet.drafts], [view?.lines, sheet.drafts]);
  const row = sheet.selected && lines.find((l) => l.id === sheet.selected?.id);
  useEffect(() => { setConfirmDelete(false); setHistoryOpen(false); }, [row?.id]);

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
    if (!byRule && !approverId) { setViewError('Select one Owner/MD or Project Manager before submitting the BOQ.'); return; }
    void run('submit', async () => { await projectFinanceApi.lock(id, byRule ? undefined : approverId); await afterChange(); }, 'Could not submit the BOQ');
  };
  const exportBoq = (kind: 'xlsx' | 'csv') => run(kind, async () => {
    if (!saveBlob(await projectApi.exportBoq(id, kind), `${project.code}-boq.${kind}`)) setViewError('Export the BOQ from the web app on a computer.');
  }, 'Export failed');
  const printBoq = () => run('print', async () => openPrint((await projectApi.boqPrintLink(id)).url), 'Could not open the BOQ print');
  const columns = view?.columns ?? project.boqColumns ?? DEFAULT_BOQ_COLUMNS;
  const [label, tone] = STATUS[boqStatus];
  const saveText = saving.failed ? `${saving.failed} cell${saving.failed === 1 ? '' : 's'} not saved` : saving.saving ? 'Saving…' : mode === 'direct' ? 'All changes saved' : '';
  const formLayout = editBoq && !sheetOn; // phones and the custom-column layout edit in the form

  return (
    <View style={styles.wrap} testID="project-boq-panel">
      <View style={styles.toolbar}>
        <View style={styles.left}>
          <Text style={styles.section} testID="project-boq-section">BOQ items</Text>
          <StatusChip label={label} tone={tone} testID="boq-status" />
          <Text style={styles.muted}>Tender BOQ · {BOQ_FORMAT_LABEL[format]}{currentRevision ? ` · revision ${currentRevision}` : ''}</Text>
        </View>
        {items.length ? (
          <View style={styles.segment} accessibilityRole="tablist">
            {view ? <Button title="Tendering · Variation · Execution" variant={layout === 'grouped' ? 'primary' : 'ghost'} onPress={() => setLayout('grouped')} testID="boq-layout-grouped" /> : null}
            <Button title="Custom columns" variant={layout === 'columns' || !view ? 'primary' : 'ghost'} onPress={() => setLayout('columns')} testID="boq-layout-columns" />
            {manage && layout === 'columns' ? <Button title="Choose columns" variant="outline" onPress={() => setColumnsOpen(true)} testID="boq-columns" /> : null}
          </View>
        ) : null}
        <View style={styles.right}>
          {items.length && allActions ? <Button title="Export to Excel" variant="ghost" onPress={() => exportBoq('xlsx')} loading={busy === 'xlsx'} testID="export-boq" /> : null}
          {items.length && allActions ? <Button title="Export CSV" variant="ghost" onPress={() => exportBoq('csv')} loading={busy === 'csv'} testID="export-boq-csv" /> : null}
          {items.length && allActions ? <Button title="Print / PDF" variant="ghost" onPress={printBoq} loading={busy === 'print'} testID="print-boq" /> : null}
          {editBoq && items.length && boqStatus !== 'submitted' && allActions ? <Button title="Update from CSV" variant="outline" onPress={() => navigation.navigate('BoqImport', { id, format, mode: 'upsert' })} testID="update-boq-csv" /> : null}
          {items.length && width < breakpoints.tablet ? <Button title={moreOpen ? 'Fewer actions' : 'More actions'} variant="ghost" onPress={() => setMoreOpen((o) => !o)} testID="boq-more-actions" /> : null}
          {editBoq && openBoq ? <Button title="Import from Excel" variant="outline" onPress={() => navigation.navigate('BoqImport', { id, boqId })} testID="import-boq" /> : null}
          {(manage || (byRule && own)) && openBoq && items.length ? <Button title={byRule && user?.role === 'owner' ? 'Approve & lock BOQ' : 'Submit BOQ for approval'} onPress={submitBoq} loading={busy === 'submit'} testID="boq-submit" /> : null}
        </View>
      </View>
      {viewError ? <ErrorBanner message={viewError} testID="boq-view-error" /> : null}
      {notice ? <Text style={styles.notice} testID="boq-notice">{notice}</Text> : null}
      {baselineApproval ? <View style={styles.approval} testID="boq-approval-info"><Text style={styles.muted}>Tendering approval · {baselineApproval.approver?.name ? `${baselineApproval.approver.name}${baselineApproval.approver.role ? ` (${baselineApproval.approver.role.replace('_', ' ')})` : ''}` : 'Approver not assigned'} · {baselineApproval.status.replace('_', ' ')} · submitted {baselineApproval.createdAt.slice(0, 10)}</Text>{baselineApproval.decision ? <Text style={styles.muted}>Decision: {baselineApproval.decision.action} by {baselineApproval.decision.by ?? '—'} on {baselineApproval.decision.at.slice(0, 10)}{baselineApproval.decision.comment ? ` · ${baselineApproval.decision.comment}` : ''}</Text> : null}</View> : null}
      {manage && !byRule && openBoq && items.length ? <SelectField label="Approver" placeholder="Search Owner/MD or Project Manager" options={approvers.map((a) => ({ value: a.id, label: a.name, hint: a.label }))} value={approverId} onChange={setApproverId} testID="boq-approver" /> : null}
      {boqStatus === 'submitted' ? <Text style={styles.banner} testID="boq-readonly">This BOQ is with the company owner for approval. It is read-only until it is approved or sent back.</Text> : null}
      {boqStatus === 'submitted' && can(user, PERMS.APPROVAL_ACT) ? <Button title="Review tendering approval" variant="outline" onPress={() => navigation.navigate('Approvals')} testID="boq-review-approval" /> : null}
      {pendingRevision ? <Text style={styles.banner} testID="boq-readonly">Revision {pendingRevision.revisionNo} is waiting for approval. The BOQ below is the approved one and cannot be changed until the revision is decided.</Text> : null}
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
          suggestedSerial={nextSerial(items)}
          onCancel={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === 'new') await projectApi.addItem(id, input);
            else await projectApi.updateItem(id, editing.id, input);
            await afterChange();
          }}
          onDuplicate={editing === 'new' ? undefined : async () => { await projectApi.duplicateItem(id, editing.id); await afterChange(); }}
          onDelete={editing === 'new' ? undefined : async () => { await projectApi.deleteItem(id, editing.id); await afterChange(); }}
        />
      ) : null}

      {/* Rows: add one, or act on the row of the selected cell. */}
      {mode !== 'none' || (formLayout && openBoq) ? (
        <View style={styles.rowBar} testID="boq-row-bar">
          {openBoq ? <Button title="+ Add row" variant="outline" onPress={mode === 'direct' && format === 'sitc' ? sheet.addRow : () => setEditing('new')} testID="add-boq-item" /> : null}
          {row && isDraftRow(row) ? <Button title="Remove new row" variant="ghost" onPress={() => sheet.dropRow(row.id)} testID="boq-row-remove" /> : null}
          {row && !isDraftRow(row) ? (
            <>
              <Text style={styles.muted}>Sr. {row.serialNo}:</Text>
              {mode === 'direct' ? <Button title="Duplicate" variant="ghost" loading={busy === 'dup'} onPress={() => run('dup', async () => { await projectApi.duplicateItem(id, row.id); await afterChange(); }, 'Could not duplicate the row')} testID="boq-row-duplicate" /> : null}
              {mode === 'direct' && !confirmDelete ? <Button title="Delete" variant="ghost" onPress={() => setConfirmDelete(true)} testID="boq-row-delete" /> : null}
              {mode === 'direct' && confirmDelete ? (
                <>
                  <Button title={`Yes, delete Sr. ${row.serialNo}`} style={styles.danger} loading={busy === 'del'} onPress={() => run('del', async () => { await projectApi.deleteItem(id, row.id); sheet.setSelected(null); await afterChange(); }, 'Could not delete the row')} testID="boq-row-confirm-delete" />
                  <Button title="Keep it" variant="ghost" onPress={() => setConfirmDelete(false)} />
                </>
              ) : null}
              <Button title={historyOpen ? 'Hide history' : 'History'} variant="ghost" onPress={() => setHistoryOpen((o) => !o)} testID="boq-row-history" />
              {mode === 'direct' ? <Button title="More fields" variant="ghost" onPress={() => setEditing(row)} testID="boq-row-more" /> : null}
            </>
          ) : null}
          <View style={styles.flex} />
          {sheet.pendingDrafts ? <Text style={styles.muted} testID="boq-draft-hint">New row: fill Description, Unit and Quantity to save it.</Text> : null}
          {saveText ? <Text style={[styles.save, saving.failed ? styles.saveFailed : null]} testID="boq-save-state" accessibilityLiveRegion="polite">{saveText}</Text> : null}
        </View>
      ) : null}
      {historyOpen && row && !isDraftRow(row) ? <BoqLineHistory itemId={row.id} /> : null}

      {/* Approved BOQ: typed changes are collected here and go for approval together. */}
      {mode === 'revise' ? (
        <View style={styles.revise} testID="boq-revise-bar">
          <Text style={styles.reviseText}>
            {sheet.changeCount ? `${sheet.changeCount} change${sheet.changeCount === 1 ? '' : 's'} ready (yellow cells). Nothing changes in the approved BOQ until the revision is approved.` : 'This BOQ is approved. Type in a quantity, price or description cell to prepare a revision; it is applied only after approval.'}
          </Text>
          {sheet.changeCount ? (
            <View style={styles.reviseRow}>
              <TextInput value={reason} onChangeText={setReason} placeholder="Reason for the revision (at least 5 letters)" accessibilityLabel="Reason for the revision" maxLength={500} style={styles.reason} testID="boq-revise-reason" />
              <Button title={isMd ? 'Apply revision' : 'Submit revision for approval'} disabled={reason.trim().length < 5} loading={busy === 'revise'} onPress={() => run('revise', () => sheet.submitRevision(reason), 'Could not send the revision')} testID="boq-revise-submit" />
              <Button title="Discard" variant="ghost" onPress={sheet.discard} testID="boq-revise-discard" />
            </View>
          ) : null}
        </View>
      ) : null}

      {items.length === 0 && !sheet.drafts.length ? (
        <EmptyState title="No BOQ items yet" body={editBoq ? 'Import the client work order from Excel, or add rows one by one.' : 'The office has not loaded the work order yet.'} />
      ) : view && layout === 'grouped' ? (
        <BoqGroupedTable lines={lines} summary={view.summary} onPressItem={formLayout && openBoq ? (i) => setEditing(i) : undefined} edit={sheet.edit} onStatus={setSaving} />
      ) : (
        <>
          {formLayout && openBoq ? <Text style={styles.muted}>Tap a row to open it. To type straight into cells, use the Tendering | Variation | Execution sheet on a wide screen.</Text> : null}
          <BoqTable columns={columns} lines={view?.lines ?? items} onPressItem={formLayout && openBoq ? (i) => setEditing(i) : undefined} />
        </>
      )}
      <BoqVariationPanel projectId={id} onChanged={() => { void load(); onChanged(); }} onReview={() => navigation.navigate('Approvals')} onOpenAll={() => navigation.navigate('ProjectVariations', { id })} />
      {boqStatus === 'approved' ? <BoqAdditionalWorkPanel projectId={id} canAdd={editBoq} showRate={money} onChanged={() => { void load(); onChanged(); }} /> : null}
      <BoqRevisionsPanel revisions={revisions} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  flex: { flex: 1 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: colors.surface },
  left: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, maxWidth: '100%' },
  segment: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, maxWidth: '100%' },
  right: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, maxWidth: '100%' },
  rowBar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  section: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  save: { fontSize: 13, fontWeight: '600', color: colors.success },
  saveFailed: { color: colors.danger },
  notice: { fontSize: 14, color: colors.success, fontWeight: '600' },
  banner: { fontSize: 14, color: colors.warning, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: radius.sm, padding: spacing.sm },
  approval: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, padding: spacing.sm, gap: 3 },
  revise: { gap: spacing.sm, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFBEB', borderRadius: radius.md, padding: spacing.md },
  reviseText: { fontSize: 14, color: colors.text },
  reviseRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  reason: { flexGrow: 1, minWidth: 240, fontSize: 14, color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.surface },
  danger: { backgroundColor: colors.danger },
});
