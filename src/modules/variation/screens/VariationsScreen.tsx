import { useCallback, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { colors } from '../../../shared/designSystem';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { AskedAbove } from '../../../shared/ui/AskedAbove';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Two, useWide } from '../../../shared/ui/page';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { approvalApi } from '../../approval/api/approvalApi';
import { projectApi } from '../../project/api/projectApi';
import { errText, useData } from '../../inventory/ui';
import { projectFinanceApi } from '../../projectFinance/projectFinanceApi';
import { ChangeForm, changeInput, emptyChange, type ChangeDraft } from '../components/ChangeForm';
import { ChangeSide } from '../components/ChangeSide';
import { refused, SHEET_STATUS, SheetChange, sheetChangeTitle } from '../components/SheetChange';
import { changeNo, type Variation, VARIATION_STATUS } from '../types';
import { variationApi } from '../variationApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectVariations'>;
const was = (v: Variation) => (v.type === 'changed' ? `${formatNumber(v.changedQty ?? 0)} ${v.unit}` : `${formatNumber(v.boqQty + v.approvedBefore)} ${v.unit}`);
const now = (v: Variation) => (v.type === 'changed' ? typeof v.revisedRate === 'number' ? `at ${formatMoney(v.revisedRate)}` : 'New price' : `${formatNumber(v.revisedQty ?? v.boqQty + v.approvedBefore + v.extraQty)} ${v.unit}`);
const approvedTotal = (rows: Variation[]) => rows.filter((v) => v.status === 'approved').reduce((n, v) => n + (v.amount ?? 0), 0);

// Changes To The BOQ after it was approved: the ones asked item by item, and the ones typed in the BOQ sheet.
// A change counts only once it is approved. The parts of the page: the list, a new change, and the answer to a sheet change.
export function VariationsScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const wide = useWide(600);
  const fetcher = useCallback(async () => {
    // boqView without an id is the tender BOQ only: each addendum is asked for by its id.
    const allLines = async () => {
      const [tender, heads] = await Promise.all([projectApi.boqView(id), projectFinanceApi.boqs(id).catch(() => [])]);
      const addenda = await Promise.all(heads.filter((h) => h.type === 'addendum').map((h) => projectApi.boqView(id, h.id).catch(() => null)));
      return { ...tender, lines: [...tender.lines, ...addenda.flatMap((v) => v?.lines ?? [])] };
    };
    const [project, boq, variations, revisions, mine] = await Promise.all([
      projectApi.get(id), allLines(), variationApi.list(id),
      projectFinanceApi.revisions(id).catch(() => []), approvalApi.pending(id).catch(() => []),
    ]);
    return { project, boq, variations, revisions: revisions.filter((r) => r.revisionNo > 0), mine: new Set(mine.map((a) => a.id)) };
  }, [id]);
  const { data, error, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  const [form, setForm] = useState<ChangeDraft | null>(null);
  const row = useRowPage(navigation, route);
  const [made, setMade] = useState(''); // the change just written opens in place, with what was said about it
  const [sheetId, setSheetId] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [message, setMessage] = useState('');

  const back = () => navigation.navigate('ProjectDetail', { id });
  const title = 'Changes To The BOQ';
  if (error) return <AppScreen title={title} onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title={title} onBack={back}><ActivityIndicator /></AppScreen>;

  const manages = can(user, PERMS.PROJECT_MANAGE);
  const mayRaise = [PERMS.REQUISITION_CREATE, PERMS.PROJECT_MANAGE, PERMS.BOQ_EDIT, PERMS.PURCHASE_MANAGE].some((p) => can(user, p)) && data.project.status !== 'closed';
  const run = async (key: string, fn: () => Promise<unknown>, done = '') => {
    setBusy(key); setProblem(''); setMessage('');
    try { await fn(); setMessage(done); await reload(); } catch (e) { setProblem(errText(e)); }
    setBusy('');
  };
  const notes = (
    <>
      {problem ? <ErrorBanner message={problem} testID="variation-error" /> : null}
      {message ? <Text style={{ fontSize: 15, color: colors.success, fontWeight: '600' }} accessibilityLiveRegion="polite" testID="variation-message">{message}</Text> : null}
    </>
  );

  if (form) {
    const input = changeInput(form);
    const locked = data.project.boqLocked;
    const save = (send: boolean) => run(send ? 'send' : 'save', async () => {
      const v = await variationApi.create(id, { ...input!, ...(send ? { draft: false } : {}) });
      if (form.photo) await variationApi.addAttachment(id, v.id, form.photo);
      setForm(null); setMade(v.id);
    }, send ? 'The change is sent for approval.' : 'The change is saved as a draft. Send it for approval when it is ready.');
    const grow = wide ? undefined : { flex: 1 };
    const buttons = (
      <>
        <Button title="Save Draft" variant="outline" disabled={!input} loading={busy === 'save'} onPress={() => save(false)} style={grow} testID="variation-save" />
        {locked ? <Button title="Send For Approval" disabled={!input} loading={busy === 'send'} onPress={() => save(true)} style={grow} testID="variation-send" /> : null}
      </>
    );
    return (
      <AppScreen key="form" title="BOQ Change" help="Tell why the BOQ must change." onBack={() => setForm(null)} testID="variations-screen"
        right={wide ? <><Button title="Cancel" variant="outline" onPress={() => setForm(null)} testID="variation-close" />{buttons}</> : undefined} footer={wide ? undefined : buttons}>
        {notes}
        <ChangeForm value={form} onChange={setForm} lines={data.boq.lines} />
        <AskedAbove />
      </AppScreen>
    );
  }

  const sheet = data.revisions.find((r) => r.id === sheetId);
  if (sheet) {
    const n = sheet.changes.length;
    const correct = refused(sheet) && can(user, PERMS.BOQ_EDIT) ? <Button title={`Correct ${n} Rejected Line${n === 1 ? '' : 's'}`} icon="edit" onPress={back} style={wide ? undefined : { flex: 1 }} testID="boq-change-correct" /> : null;
    return (
      <AppScreen key={sheet.id} title={sheetChangeTitle(sheet)} help="The answer to your BOQ change, line by line. Rejected lines show the reason." onBack={() => setSheetId('')} testID="boq-change-screen"
        right={wide ? <><Button title="All Changes" variant="outline" onPress={() => setSheetId('')} testID="boq-change-all" />{correct}</> : undefined} footer={wide ? undefined : correct}>
        <SheetChange r={sheet} />
      </AppScreen>
    );
  }

  const chosen = data.variations.find((v) => v.id === (row.open || made));
  const detail = (v: Variation) => {
    const own = v.requestedBy?.id === user?.id;
    const decides = v.status === 'pending_approval' && Boolean(v.approvalRequestId && data.mine.has(v.approvalRequestId));
    return (
      <ChangeSide key={v.id} v={v} busy={busy === v.id} title={`Was ${was(v)}, Now ${now(v)}`}
        onOpenRequest={(reqId) => navigation.navigate('RequisitionDetail', { id: reqId })}
        fetchFile={(a) => variationApi.downloadAttachment(id, v.id, a.id)}
        onDecide={decides ? (action, note) => { void run(v.id, () => approvalApi.act(v.approvalRequestId!, action, note || undefined, undefined, v.revision), action === 'approve' ? 'The change is approved.' : 'The change is sent back.'); } : undefined}
        onReview={v.status === 'pending_approval' && !decides && !own && can(user, PERMS.APPROVAL_ACT) ? () => navigation.navigate('Approvals') : undefined}
        onSubmit={v.status === 'draft' && own ? () => { void run(v.id, () => variationApi.submit(id, v.id), 'The change is sent for approval.'); } : undefined}
        onResubmit={v.status === 'sent_back' && own && !v.requisition ? (q, why) => { void run(v.id, () => variationApi.resubmit(id, v.id, v.type === 'changed' ? { extraQty: v.extraQty, reason: why } : { revisedQty: q, reason: why }), 'The change is sent for approval again.'); } : undefined}
        onCancel={['draft', 'pending_approval', 'sent_back'].includes(v.status) && (own || manages) ? (why) => { void run(v.id, () => variationApi.cancel(id, v.id, why), 'The change is cancelled.'); } : undefined}
        onCreateMr={v.status === 'approved' && !v.requisition ? () => { void run(v.id, async () => { const mr = await projectFinanceApi.generateRequirement(id, { variationId: v.id }); navigation.navigate('RequisitionDetail', { id: mr.id }); }); } : undefined}
        onAttach={(own || manages) && !['cancelled', 'rejected'].includes(v.status) ? (f) => { void run(v.id, () => variationApi.addAttachment(id, v.id, f), 'The file is added.'); } : undefined}
      />
    );
  };

  if (chosen) {
    const close = () => { setMessage(''); setProblem(''); if (made) setMade(''); else row.hide(); };
    return (
      <AppScreen key={chosen.id} title={`Change ${changeNo(chosen.number)}`} help={`${chosen.serialNo} ${chosen.description}`} onBack={close} testID="variations-screen"
        right={wide && made ? <Button title="All Changes" variant="outline" onPress={close} testID="variation-all" /> : undefined}>
        {notes}
        {detail(chosen)}
      </AppScreen>
    );
  }

  const money = data.variations.some((v) => typeof v.amount === 'number');
  const cols: Column<Variation>[] = [
    { key: 'change', label: 'Change', width: 270, csv: (v) => `${changeNo(v.number)}, ${v.description}`, render: (v) => <Two title={`${changeNo(v.number)}, ${v.description}`} sub={v.name || v.reason} />, sort: (v) => v.number },
    { key: 'was', label: 'Was', width: 100, align: 'right', render: was },
    { key: 'now', label: 'Now', width: 100, align: 'right', render: now },
    { key: 'amount', label: 'Amount', width: 120, align: 'right', hidden: !money, render: (v) => (typeof v.amount === 'number' ? formatMoney(v.amount) : '—'), sort: (v) => v.amount, total: (rows) => formatMoney(approvedTotal(rows)) },
    { key: 'status', label: 'Status', width: 120, csv: (v) => VARIATION_STATUS[v.status].label, render: (v) => <StatusChip label={VARIATION_STATUS[v.status].label} tone={VARIATION_STATUS[v.status].tone} /> },
  ];
  const add = mayRaise ? <Button title="New Change" icon={wide ? 'plus' : undefined} variant={wide ? 'outline' : 'primary'} onPress={() => { setMessage(''); setProblem(''); setForm(emptyChange); }} style={wide ? undefined : { flex: 1 }} testID="variation-new" /> : null;
  const sheetCols: Column<(typeof data.revisions)[number]>[] = [
    { key: 'change', label: 'Change', width: 180, render: sheetChangeTitle },
    { key: 'lines', label: 'Lines', width: 80, align: 'right', render: (r) => String(r.changes.length), sort: (r) => r.changes.length },
    { key: 'date', label: 'Date', width: 120, render: (r) => formatDate(r.createdAt), sort: (r) => r.createdAt },
    { key: 'why', label: 'Why', width: 320, render: (r) => r.reason },
    { key: 'status', label: 'Status', width: 120, csv: (r) => SHEET_STATUS[r.status]?.label ?? r.status, render: (r) => <StatusChip label={SHEET_STATUS[r.status]?.label ?? r.status} tone={SHEET_STATUS[r.status]?.tone} /> },
  ];
  const main = (
    <>
      <DataTable
        columns={cols} rows={data.variations} keyOf={(v) => v.id} exportName={title} testID="variation-list" footLabel="Approved Changes" empty="No change is asked in this BOQ yet."
        rowTestID={(v) => `variation-${v.number}`} onRowPress={(v) => { setMessage(''); setProblem(''); row.show(v.id); }}
      />
      {data.variations.some((v) => v.requestedBy?.id === user?.id && ['draft', 'sent_back'].includes(v.status)) ? <AskedAbove testID="variation-asked" /> : null}
      {data.revisions.length ? (
        <>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }} accessibilityRole="header">Changes Typed In The BOQ Sheet</Text>
          <DataTable columns={sheetCols} rows={data.revisions} keyOf={(r) => r.id} testID="boq-changes" rowTestID={(r) => `boq-change-${r.revisionNo}`} onRowPress={(r) => setSheetId(r.id)} />
        </>
      ) : null}
    </>
  );
  return (
    <AppScreen title={title} onBack={back} testID="variations-screen" right={wide ? add : undefined} footer={wide ? undefined : add}>
      {notes}
      {main}
    </AppScreen>
  );
}
