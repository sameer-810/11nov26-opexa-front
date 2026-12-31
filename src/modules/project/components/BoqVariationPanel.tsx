import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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

// Under the BOQ sheet: every variation with its approval status; "Open" shows its history, files and what this person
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
  const [openId, setOpenId] = useState('');
  const rows = (data?.variations ?? []).filter((v) => !lineIds || lineIds.includes(v.workOrderItemId));
  if (!rows.length) return null;

  const mine = (v: Variation) => v.requestedBy?.id === user?.id;
  const drafts = rows.filter((v) => v.status === 'draft' && mine(v));
  const live = rows.filter((v) => v.status !== 'cancelled');
  const overall = live.some((v) => v.reapprovalRequired) ? variationChip({ status: 'pending_approval', reapprovalRequired: true })
    : live.some((v) => v.status === 'pending_approval') ? variationChip({ status: 'pending_approval' })
      : live.length && live.every((v) => v.status === 'approved') ? variationChip({ status: 'approved' }) : null;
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

  const side = (v: Variation) => {
    const own = mine(v);
    const manages = can(user, PERMS.PROJECT_MANAGE);
    const decides = v.status === 'pending_approval' && Boolean(v.approvalRequestId && data?.mayDecide.has(v.approvalRequestId));
    const act = (fn: () => Promise<unknown>) => { void run(v.id, fn); };
    return (
      <ChangeSide v={v} busy={busy === v.id} onOpenRequest={onOpenRequest}
        fetchFile={(a) => variationApi.downloadAttachment(projectId, v.id, a.id)}
        onDecide={decides ? (action, note) => act(() => approvalApi.act(v.approvalRequestId!, action, note || undefined, undefined, v.revision)) : undefined}
        onReview={v.status === 'pending_approval' && !decides && !own && can(user, PERMS.APPROVAL_ACT) ? onReview : undefined}
        onResubmit={v.status === 'sent_back' && own && !v.requisition ? (q, why) => act(() => variationApi.resubmit(projectId, v.id, v.type === 'changed' ? { extraQty: v.extraQty, reason: why } : { revisedQty: q, reason: why })) : undefined}
        onCancel={['draft', 'pending_approval', 'sent_back'].includes(v.status) && (own || manages) ? (why) => act(() => variationApi.cancel(projectId, v.id, why)) : undefined}
        onCreateMr={v.status === 'approved' && !v.requisition ? () => act(async () => { const mr = await projectFinanceApi.generateRequirement(projectId, { variationId: v.id }); onOpenRequest(mr.id); }) : undefined}
        onAttach={(own || manages) && !['cancelled', 'rejected'].includes(v.status) ? (f) => act(() => variationApi.addAttachment(projectId, v.id, f)) : undefined}
      />
    );
  };

  return (
    <View style={styles.wrap} testID="boq-variations">
      <Text style={styles.title}>Variations</Text>
      {problem ? <ErrorBanner message={problem} testID="boq-variations-problem" /> : null}
      {rows.map((v) => {
        const chip = variationChip(v);
        const mayEdit = REVISABLE.includes(v.status) && !v.requisition && (mine(v) || can(user, PERMS.PROJECT_MANAGE));
        const open = editing?.id === v.id;
        return (
          <View key={v.id} style={styles.item} testID={`boq-variation-${v.number}`}>
            <View style={styles.row}>
              <Text style={styles.ref}>{v.number}{(v.revision ?? 1) > 1 ? ` · Rev ${v.revision}` : ''} · Sr. {v.serialNo}</Text>
              <StatusChip label={chip.label} tone={chip.tone} />
            </View>
            <Text style={styles.name}>{v.description}</Text>
            <Text style={styles.qty}>{qtyText(v)}{v.type === 'changed' ? '' : `, new total ${formatNumber(totalOf(v))} ${v.unit}`}</Text>
            <Text style={styles.muted}>Reason: {v.reason}</Text>
            {v.approvedBy ? <Text style={styles.muted}>Approved by {v.approvedBy.name}</Text> : null}
            <View style={styles.row}>
              {mayEdit ? <Button title={open ? 'Close' : 'Edit'} variant="ghost" onPress={() => setEditing(open ? null : { id: v.id, qty: String(totalOf(v)), reason: v.reason, remarks: v.engineerRemarks ?? '' })} testID={`boq-variation-edit-${v.number}`} /> : null}
              <Button title={openId === v.id ? 'Hide Details' : 'Open'} variant="outline" onPress={() => setOpenId(openId === v.id ? '' : v.id)} testID={`boq-variation-open-${v.number}`} />
            </View>
            {openId === v.id ? side(v) : null}
            {open && editing ? (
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
      })}
      {drafts.length ? (
        <View style={styles.form} testID="boq-variation-send">
          <AskedAbove testID="boq-variation-asked" />
          <Button
            title={owner ? 'Approve' : 'Send for Approval'} loading={busy === 'send'} testID="boq-variation-send-btn"
            onPress={() => { void run('send', async () => { try { for (const v of drafts) await variationApi.submit(projectId, v.id); } finally { void reload(); } }); }}
          />
        </View>
      ) : overall ? (
        <View style={styles.row} testID="boq-variation-status"><Text style={styles.muted}>Variation approval</Text><StatusChip label={overall.label} tone={overall.tone} /></View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  item: { gap: spacing.xs, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, backgroundColor: '#FFFDF5' },
  ref: { fontSize: 12, fontWeight: '700', color: colors.textMuted, flexGrow: 1 },
  qty: { fontSize: 15, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  form: { gap: spacing.sm, maxWidth: 520 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  warn: { fontSize: 13, color: colors.warning, fontWeight: '600' },
});
