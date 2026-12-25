import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDateTime, formatNumber, parseNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { useAction, useData } from '../../inventory/ui';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import type { ApproverOption } from '../../requisition/types';
import { variationChip, type Variation } from '../../variation/types';
import { variationApi } from '../../variation/variationApi';

interface Props { projectId: string; onChanged: () => void; onReview: () => void; onOpenAll: () => void }

const REVISABLE = ['draft', 'pending_approval', 'approved'];
const qtyText = (v: Variation) => (v.type === 'changed' ? `changed ${formatNumber(v.changedQty ?? 0)} ${v.unit}` : `${v.extraQty > 0 ? '+' : ''}${formatNumber(v.extraQty)} ${v.unit}`);

// Under the BOQ sheet: every variation with its approval status, approver and history; "Send for Approval" sits after
// the last variation row. A change made while one waits for approval, or after it, goes back to the approver as a new revision.
export function BoqVariationPanel({ projectId, onChanged, onReview, onOpenAll }: Props) {
  const { user } = useAuth();
  const fetcher = useCallback(async () => {
    const [variations, approvers] = await Promise.all([variationApi.list(projectId), requisitionApi.approvers(projectId).catch((): ApproverOption[] => [])]);
    return { variations: variations.filter((v) => v.status !== 'cancelled'), approvers };
  }, [projectId]);
  const { data, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => { void reload(); onChanged(); });
  const [approverId, setApproverId] = useState('');
  const [editing, setEditing] = useState<{ id: string; qty: string; reason: string; remarks: string } | null>(null);
  const [history, setHistory] = useState('');
  const rows = data?.variations ?? [];
  if (!rows.length) return null;

  const mine = (v: Variation) => v.requestedBy?.id === user?.id;
  const drafts = rows.filter((v) => v.status === 'draft' && mine(v));
  const overall = rows.some((v) => v.reapprovalRequired) ? variationChip({ status: 'pending_approval', reapprovalRequired: true })
    : rows.some((v) => v.status === 'pending_approval') ? variationChip({ status: 'pending_approval' })
      : rows.every((v) => v.status === 'approved') ? variationChip({ status: 'approved' }) : null;
  const save = (v: Variation) => {
    if (!editing) return;
    const qty = parseNumber(editing.qty);
    void run(`edit-${v.id}`, async () => {
      await variationApi.revise(projectId, v.id, { ...(v.type === 'changed' || qty === null ? {} : { extraQty: qty }), reason: editing.reason.trim(), engineerRemarks: editing.remarks.trim() });
      setEditing(null);
    });
  };

  return (
    <View style={styles.wrap} testID="boq-variations">
      <View style={styles.row}>
        <Text style={styles.title}>Variations</Text>
        <Button title="All variations" variant="ghost" onPress={onOpenAll} testID="boq-variations-all" />
      </View>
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
            <Text style={styles.qty}>{qtyText(v)}</Text>
            <Text style={styles.muted}>Reason: {v.reason}</Text>
            {v.approver || v.approvedBy ? <Text style={styles.muted}>{[v.approver ? `Approver: ${v.approver.name}` : '', v.approvedBy ? `Approved by ${v.approvedBy.name}` : ''].filter(Boolean).join(' · ')}</Text> : null}
            <View style={styles.row}>
              {mayEdit ? <Button title={open ? 'Close' : 'Edit'} variant="ghost" onPress={() => setEditing(open ? null : { id: v.id, qty: String(v.extraQty), reason: v.reason, remarks: v.engineerRemarks ?? '' })} testID={`boq-variation-edit-${v.number}`} /> : null}
              <Button title={history === v.id ? 'Hide history' : 'History'} variant="ghost" onPress={() => setHistory(history === v.id ? '' : v.id)} testID={`boq-variation-history-${v.number}`} />
              {v.status === 'pending_approval' && v.approver?.id === user?.id ? <Button title="Review approval" variant="outline" onPress={onReview} testID={`boq-variation-review-${v.number}`} /> : null}
            </View>
            {history === v.id ? v.history.map((h, i) => (
              <Text key={`${h.action}-${i}`} style={styles.muted}>{formatDateTime(h.at)} · {h.revision && h.revision > 1 ? `Rev ${h.revision} · ` : ''}{h.action.replace('_', ' ')} · {h.by?.name ?? 'System'}{h.note ? ` · ${h.note}` : ''}</Text>
            )) : null}
            {open && editing ? (
              <View style={styles.form}>
                {v.type !== 'changed' ? <TextField label={`Variation quantity (${v.unit}): minus to reduce`} value={editing.qty} onChangeText={(qty) => setEditing({ ...editing, qty })} keyboardType="decimal-pad" testID={`boq-variation-qty-${v.number}`} /> : null}
                <TextField label="Reason" value={editing.reason} onChangeText={(reason) => setEditing({ ...editing, reason })} testID={`boq-variation-reason-${v.number}`} />
                <TextField label="Remarks" value={editing.remarks} onChangeText={(remarks) => setEditing({ ...editing, remarks })} testID={`boq-variation-remarks-${v.number}`} />
                {v.status !== 'draft' ? <Text style={styles.warn}>Saving a change makes revision {(v.revision ?? 1) + 1} and sends it to {v.approver?.name ?? 'the approver'} for approval again. The earlier approval no longer counts.</Text> : null}
                <Button title={v.status === 'draft' ? 'Save' : 'Save and send for reapproval'} disabled={editing.reason.trim().length < 3} loading={busy === `edit-${v.id}`} onPress={() => save(v)} testID={`boq-variation-save-${v.number}`} />
              </View>
            ) : null}
          </View>
        );
      })}
      {drafts.length ? (
        <View style={styles.form} testID="boq-variation-send">
          <SelectField label="Approver" placeholder="Search Owner/MD or Project Manager" options={data?.approvers.map((a) => ({ value: a.id, label: a.name, hint: a.label })) ?? []} value={approverId} onChange={setApproverId} testID="boq-variation-approver" />
          <Button
            title="Send for Approval" disabled={!approverId} loading={busy === 'send'} testID="boq-variation-send-btn"
            onPress={() => { void run('send', async () => { try { for (const v of drafts) await variationApi.submit(projectId, v.id, approverId); } finally { void reload(); } }); }}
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
  title: { fontSize: 17, fontWeight: '700', color: colors.text, flexGrow: 1 },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  warn: { fontSize: 13, color: colors.warning, fontWeight: '600' },
});
