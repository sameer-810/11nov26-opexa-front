import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatNumber, parseNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { AskedAbove } from '../../../shared/ui/AskedAbove';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { useAction, useData } from '../../inventory/ui';
import { variationChip, type Variation } from '../../variation/types';
import { ChangeSide } from '../../variation/components/ChangeSide';
import { approvalApi } from '../../approval/api/approvalApi';
import { variationApi } from '../../variation/variationApi';
import { projectFinanceApi } from '../../projectFinance/projectFinanceApi';
import { useIsOwner } from '../../../shared/useIsOwner';

// lineIds: the lines of the BOQ on screen; only their variations are listed (all of the project's without it).
// onData: every variation of the project, each time it is read.
interface Props { projectId: string; lineIds?: string[]; onData?: (all: Variation[]) => void; onChanged: () => void; onReview: () => void; onOpenRequest: (id: string) => void }

const REVISABLE = ['draft', 'pending_approval', 'approved'];
// The line's total with this variation: what is typed here, as in the sheet.
const totalOf = (v: Variation) => v.revisedQty ?? v.boqQty + v.approvedBefore + v.extraQty;
const qtyText = (v: Variation) => (v.type === 'changed' ? `changed ${formatNumber(v.changedQty ?? 0)} ${v.unit}` : `${v.extraQty > 0 ? '+' : ''}${formatNumber(v.extraQty)} ${v.unit}`);

// Under the BOQ sheet, folded into one bar: opened, it lists each variation on one row; pressing a row shows its lines,
// history, files and what this person
// can do with it (approve, send back, correct, cancel, ask for material). "Send for Approval" sits after the last row. A change made while one waits for approval, or after it, goes back to the approver as a new revision.
export function BoqVariationPanel({ projectId, lineIds, onData, onChanged, onReview, onOpenRequest }: Props) {
  const owner = useIsOwner();
  const { user } = useAuth();
  const fetcher = useCallback(async () => {
    const [variations, waiting] = await Promise.all([variationApi.list(projectId), approvalApi.pending(projectId).catch(() => [])]);
    return { variations, mayDecide: new Set(waiting.map((a) => a.id)) };
  }, [projectId]);
  const { data, reload } = useData(fetcher);
  useEffect(() => { if (data) onData?.(data.variations); }, [data, onData]);
  const { busy, problem, run } = useAction(() => { void reload(); onChanged(); });
  const [editing, setEditing] = useState<{ id: string; qty: string; reason: string; remarks: string } | null>(null);
  const [listed, setListed] = useState(false);
  const [openNo, setOpenNo] = useState('');
  const rows = (data?.variations ?? []).filter((v) => !lineIds || lineIds.includes(v.workOrderItemId));
  if (!rows.length) return null;

  const mine = (v: Variation) => v.requestedBy?.id === user?.id;
  const drafts = rows.filter((v) => v.status === 'draft' && mine(v));
  const live = rows.filter((v) => v.status !== 'cancelled');
  const overall = live.some((v) => v.reapprovalRequired) ? variationChip({ status: 'pending_approval', reapprovalRequired: true })
    : live.some((v) => v.status === 'pending_approval') ? variationChip({ status: 'pending_approval' })
      : live.length && live.every((v) => v.status === 'approved') ? variationChip({ status: 'approved' }) : null;
  // Lines sent together carry one number: they are one variation, listed once.
  const groups = new Map<string, Variation[]>();
  for (const v of rows) groups.set(v.number, [...(groups.get(v.number) ?? []), v]);
  const save = (v: Variation) => {
    if (!editing) return;
    const qty = parseNumber(editing.qty);
    void run(`edit-${v.id}`, async () => {
      // Only a quantity that was typed over is sent: the server turns the new total into the change.
      const change = { ...(v.type === 'changed' || qty === null || qty === totalOf(v) ? {} : { revisedQty: qty }), reason: editing.reason.trim(), engineerRemarks: editing.remarks.trim() };
      await variationApi.revise(projectId, v.id, change);
      setEditing(null);
    });
  };

  const side = (v: Variation, grouped: boolean) => {
    const own = mine(v);
    const manages = can(user, PERMS.PROJECT_MANAGE);
    const decides = v.status === 'pending_approval' && Boolean(v.approvalRequestId && data?.mayDecide.has(v.approvalRequestId));
    const act = (fn: () => Promise<unknown>) => { void run(v.id, fn); };
    return (
      <ChangeSide v={v} busy={busy === v.id} onOpenRequest={onOpenRequest} history
        fetchFile={(a) => variationApi.downloadAttachment(projectId, v.id, a.id)}
        onDecide={decides ? (action, note) => act(() => approvalApi.act(v.approvalRequestId!, action, note || undefined, undefined, v.revision)) : undefined}
        onReview={v.status === 'pending_approval' && !decides && !own && can(user, PERMS.APPROVAL_ACT) ? onReview : undefined}
        onResubmit={v.status === 'sent_back' && own && !v.requisition && !grouped ? (q, why) => act(() => variationApi.resubmit(projectId, v.id, v.type === 'changed' ? { extraQty: v.extraQty, reason: why } : { revisedQty: q, reason: why })) : undefined}
        onCancel={['draft', 'pending_approval', 'sent_back'].includes(v.status) && (own || manages) ? (why) => act(() => variationApi.cancel(projectId, v.id, why)) : undefined}
        onCreateMr={v.status === 'approved' && !v.requisition && !grouped ? () => act(async () => { const mr = await projectFinanceApi.generateRequirement(projectId, { variationId: v.id }); onOpenRequest(mr.id); }) : undefined}
        onAttach={(own || manages) && !['cancelled', 'rejected'].includes(v.status) ? (f) => act(() => variationApi.addAttachment(projectId, v.id, f)) : undefined}
      />
    );
  };

  return (
    <View style={styles.wrap} testID="boq-variations">
      <Pressable style={styles.row} onPress={() => setListed(!listed)} accessibilityRole="button" accessibilityState={{ expanded: listed }} testID="boq-variations-toggle">
        <Text style={styles.title}>{listed ? '▾' : '▸'} Variations ({groups.size})</Text>
        {!drafts.length && overall ? <View testID="boq-variation-status"><StatusChip label={overall.label} tone={overall.tone} /></View> : null}
      </Pressable>
      {problem ? <ErrorBanner message={problem} testID="boq-variations-problem" /> : null}
      {listed ? (
        <ScrollView style={styles.list} nestedScrollEnabled>
          {[...groups].map(([number, lines]) => {
            const first = lines[0];
            const grouped = lines.length > 1;
            const open = openNo === number;
            const chip = variationChip(first);
            return (
              <View key={number} style={styles.item} testID={`boq-variation-${number}`}>
                <Pressable style={styles.row} onPress={() => { setOpenNo(open ? '' : number); setEditing(null); }} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={`boq-variation-open-${number}`}>
                  <Text style={styles.ref}>{open ? '▾' : '▸'} {number}{(first.revision ?? 1) > 1 ? ` · Rev ${first.revision}` : ''} · {grouped ? `${lines.length} lines` : `Sr. ${first.serialNo} ${first.description}`}</Text>
                  {grouped ? null : <Text style={styles.qty}>{qtyText(first)}</Text>}
                  <StatusChip label={chip.label} tone={chip.tone} />
                </Pressable>
                {open ? [...lines].sort((x, y) => x.serialNo.localeCompare(y.serialNo, undefined, { numeric: true })).map((v) => {
                  const mayEdit = !grouped && REVISABLE.includes(v.status) && !v.requisition && (mine(v) || can(user, PERMS.PROJECT_MANAGE));
                  const form = editing?.id === v.id;
                  return (
                    <View key={v.id} style={styles.line}>
                      {grouped ? <Text style={styles.name}>Sr. {v.serialNo} {v.description}</Text> : null}
                      <Text style={styles.muted}>{qtyText(v)}{v.type === 'changed' ? '' : `, new total ${formatNumber(totalOf(v))} ${v.unit}`} · Reason: {v.reason}{v.approvedBy ? ` · Approved by ${v.approvedBy.name}` : ''}</Text>
                      {mayEdit ? <View style={styles.row}><Button title={form ? 'Close' : 'Edit'} variant="ghost" onPress={() => setEditing(form ? null : { id: v.id, qty: String(totalOf(v)), reason: v.reason, remarks: v.engineerRemarks ?? '' })} testID={`boq-variation-edit-${v.number}`} /></View> : null}
                      {grouped && v.status === 'approved' && !v.requisition ? <View style={styles.row}><Button title="Ask For This Material" variant="ghost" loading={busy === v.id} onPress={() => { void run(v.id, async () => { const mr = await projectFinanceApi.generateRequirement(projectId, { variationId: v.id }); onOpenRequest(mr.id); }); }} testID={`boq-variation-mr-${v.number}-${v.serialNo}`} /></View> : null}
                      {form && editing ? (
                        <View style={styles.form}>
                          {v.type !== 'changed' ? <TextField label={`New total quantity (${v.unit})`} value={editing.qty} onChangeText={(qty) => setEditing({ ...editing, qty })} keyboardType="decimal-pad" testID={`boq-variation-qty-${v.number}`} /> : null}
                          <TextField label="Reason" value={editing.reason} onChangeText={(reason) => setEditing({ ...editing, reason })} testID={`boq-variation-reason-${v.number}`} />
                          <TextField label="Remarks" value={editing.remarks} onChangeText={(remarks) => setEditing({ ...editing, remarks })} testID={`boq-variation-remarks-${v.number}`} />
                          {v.status !== 'draft' ? <Text style={styles.warn}>Saving a change makes revision {(v.revision ?? 1) + 1} {owner ? 'and approves it' : 'and sends it for approval again'}. The earlier approval no longer counts.</Text> : null}
                          <Button title={v.status === 'draft' ? 'Save' : owner ? 'Save And Approve' : 'Save and send for reapproval'} disabled={editing.reason.trim().length < 3} loading={busy === `edit-${v.id}`} onPress={() => save(v)} testID={`boq-variation-save-${v.number}`} />
                        </View>
                      ) : null}
                    </View>
                  );
                }) : null}
                {open && grouped && first.status === 'sent_back' ? <Text style={styles.warn}>To correct it, type the new quantities on the BOQ and send again.</Text> : null}
                {open ? side(first, grouped) : null}
              </View>
            );
          })}
        </ScrollView>
      ) : null}
      {drafts.length ? (
        <View style={styles.form} testID="boq-variation-send">
          <AskedAbove testID="boq-variation-asked" />
          <Button
            title={owner ? 'Approve' : 'Send for Approval'} loading={busy === 'send'} testID="boq-variation-send-btn"
            onPress={() => { void run('send', async () => { try { for (const v of drafts) await variationApi.submit(projectId, v.id); } finally { void reload(); } }); }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  list: { maxHeight: 640 },
  item: { gap: spacing.xs, borderTopWidth: 1, borderColor: colors.border, paddingVertical: spacing.sm },
  line: { gap: spacing.xs, paddingLeft: spacing.md },
  ref: { fontSize: 13, fontWeight: '700', color: colors.text, flexGrow: 1, flexShrink: 1 },
  qty: { fontSize: 14, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  form: { gap: spacing.sm, maxWidth: 520 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  warn: { fontSize: 13, color: colors.warning, fontWeight: '600' },
});
