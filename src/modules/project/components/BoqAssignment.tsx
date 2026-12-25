import { useCallback, useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { projectFinanceApi, type BoqHeader, type BoqHeaderDetail, type BoqPerson } from '../../projectFinance/projectFinanceApi';
import { variationApi } from '../../variation/variationApi';
import type { Variation } from '../../variation/types';
import { ROLE_LABEL } from '../../team/types';
import type { Project } from '../types';

type Props = { project: Project; boq: BoqHeader; onChanged: () => void };
const roleOf = (p: BoqPerson) => (p ? ROLE_LABEL[p.role as keyof typeof ROLE_LABEL] ?? p.role : '');
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

// An approved BOQ: who it is assigned to, the Assign BOQ action (owner and project managers), and the variation
// quantities its assignee (or the owner) enters. The server decides every one of these again.
export function BoqAssignment({ project, boq, onChanged }: Props) {
  const { user } = useAuth();
  const mayAssign = user?.role === 'owner' || can(user, PERMS.PROJECT_MANAGE);
  const mayVary = user?.role === 'owner' || boq.assignedTo?.id === user?.id;
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<NonNullable<BoqPerson>[]>([]);
  const [userId, setUserId] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  if (boq.status !== 'approved') return null;

  const show = async () => {
    setProblem(''); setUserId(boq.assignedTo?.id ?? ''); setOpen(true);
    try { setPeople(await projectFinanceApi.assignableUsers(project.id, boq.id)); } catch (e) { setProblem(message(e, 'Could not load the team')); }
  };
  const save = async (to: string | null) => {
    setBusy(true); setProblem('');
    try { await projectFinanceApi.assignBoq(project.id, boq.id, to); setOpen(false); onChanged(); } catch (e) { setProblem(message(e, 'Could not assign the BOQ')); } finally { setBusy(false); }
  };
  const chosen = people.find((p) => p.id === userId);

  return (
    <View style={styles.wrap} testID="boq-assignment">
      <View style={styles.row}>
        <Text style={styles.text} testID="boq-assigned-to">{boq.assignedTo ? `Assigned to ${boq.assignedTo.name} (${roleOf(boq.assignedTo)})${boq.assignedBy ? ` by ${boq.assignedBy.name}` : ''}${boq.assignedAt ? ` on ${boq.assignedAt.slice(0, 10)}` : ''}` : 'Not assigned to anyone'}</Text>
        {mayAssign ? <Button title={boq.assignedTo ? 'Change assignment' : 'Assign BOQ'} variant="outline" onPress={show} testID="boq-assign" /> : null}
        {mayAssign && boq.assignedTo ? <Button title="Revoke" variant="ghost" loading={busy && !open} onPress={() => save(null)} testID="boq-assign-revoke" /> : null}
      </View>
      {problem && !open ? <ErrorBanner message={problem} /> : null}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.scrim}>
          <View style={styles.sheet} accessibilityViewIsModal testID="boq-assign-modal">
            <Text style={styles.title} accessibilityRole="header">Assign BOQ</Text>
            <Text style={styles.text}>{boq.number} · {boq.name}</Text>
            <Text style={styles.muted}>{project.code} {project.name}</Text>
            <SelectField label="Assign to" placeholder="Search an employee" options={people.map((p) => ({ value: p.id, label: p.name, hint: roleOf(p) }))} value={userId} onChange={setUserId} testID="boq-assign-user" />
            {chosen ? <Text style={styles.muted} testID="boq-assign-chosen">{chosen.name} · {roleOf(chosen)}</Text> : null}
            {problem ? <ErrorBanner message={problem} testID="boq-assign-error" /> : null}
            <View style={styles.row}>
              <Button title="Assign" disabled={!userId || busy} loading={busy} onPress={() => save(userId)} testID="boq-assign-save" />
              <Button title="Cancel" variant="ghost" onPress={() => setOpen(false)} testID="boq-assign-cancel" />
            </View>
          </View>
        </View>
      </Modal>
      {mayVary ? <VariationQuantities project={project} boq={boq} /> : null}
    </View>
  );
}

type Line = BoqHeaderDetail['items'][number];

// One "variation qty" box per line: plus adds to the line, minus reduces it. Saving keeps each as a draft variation
// (or corrects this person's draft); nothing counts until it is sent and approved in Variation BOQ.
function VariationQuantities({ project, boq }: { project: Project; boq: BoqHeader }) {
  const { user } = useAuth();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [drafts, setDrafts] = useState<Variation[]>([]);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState('');
  const nav = useEnterNav();

  const load = useCallback(async () => {
    try {
      const [detail, variations] = await Promise.all([projectFinanceApi.boq(project.id, boq.id), variationApi.list(project.id, 'open')]);
      const mine = variations.filter((v) => v.status === 'draft' && v.type !== 'changed' && v.requestedBy?.id === user?.id && !v.requisition);
      setLines(detail.items); setDrafts(mine);
      setTyped(Object.fromEntries(mine.map((v) => [v.workOrderItemId, String(v.extraQty)])));
    } catch (e) { setProblem(message(e, 'Could not load the BOQ lines')); }
  }, [project.id, boq.id, user?.id]);
  useEffect(() => { void load(); }, [load]);
  if (!lines) return problem ? <ErrorBanner message={problem} /> : null;

  const draftOf = (line: Line) => drafts.find((v) => v.workOrderItemId === line.id);
  const changed = lines.filter((l) => { const t = (typed[l.id] ?? '').trim(); return t !== '' && Number(t) !== (draftOf(l)?.extraQty ?? NaN); });
  const bad = changed.find((l) => !Number.isFinite(Number(typed[l.id])) || Number(typed[l.id]) === 0);
  const save = async () => {
    setBusy(true); setProblem(''); setSaved('');
    try {
      for (const l of changed) {
        const extraQty = Number(typed[l.id]);
        const draft = draftOf(l);
        if (draft) await variationApi.revise(project.id, draft.id, { extraQty, reason: reason.trim() });
        else await variationApi.create(project.id, { workOrderItemId: l.id, extraQty, reason: reason.trim() });
      }
      setSaved(`${changed.length} variation ${changed.length === 1 ? 'quantity' : 'quantities'} saved as draft. Send them for approval from Variation BOQ.`);
      setReason(''); await load();
    } catch (e) { setProblem(message(e, 'Could not save the variation quantities')); await load(); } finally { setBusy(false); }
  };

  return (
    <View style={styles.wrap} testID="boq-variation-entry">
      <Text style={styles.title}>Variation quantities</Text>
      <Text style={styles.muted}>Plus adds to a line, minus reduces it. The BOQ quantity and rate do not change; a variation counts only after approval.</Text>
      {lines.map((l, n) => (
        <View key={l.id} style={styles.line}>
          <Text style={styles.serial}>{l.serialNo}</Text>
          <Text style={styles.desc} numberOfLines={2}>{l.description}</Text>
          <Text style={styles.qty}>{formatNumber(l.quantity)} {l.unit}</Text>
          <TextInput {...nav.cell(n, 0)} style={styles.input} value={typed[l.id] ?? ''} onChangeText={(t) => setTyped((v) => ({ ...v, [l.id]: t }))} keyboardType="numbers-and-punctuation" placeholder="0"
            accessibilityLabel={`Variation quantity for S.No ${l.serialNo}`} testID={`boq-var-qty-${l.serialNo}`} />
        </View>
      ))}
      {!lines.length ? <Text style={styles.muted}>This BOQ has no lines.</Text> : null}
      <TextField label="Reason for the change" value={reason} onChangeText={setReason} placeholder="e.g. Two more units asked by the client" testID="boq-var-reason" />
      {bad ? <Text style={styles.warn} testID="boq-var-bad">S.No {bad.serialNo}: enter a number other than 0 (plus to add, minus to reduce).</Text> : null}
      {problem ? <ErrorBanner message={problem} testID="boq-var-error" /> : null}
      {saved ? <Text style={styles.muted} testID="boq-var-saved">{saved}</Text> : null}
      <View style={styles.row}>
        <Button title="Save variation quantities" disabled={!changed.length || Boolean(bad) || reason.trim().length < 5 || busy} loading={busy} onPress={save} testID="boq-var-save" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  text: { fontSize: 14, color: colors.text, flexShrink: 1 },
  muted: { fontSize: 13, color: colors.textMuted },
  warn: { fontSize: 13, color: colors.danger },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  scrim: { flex: 1, backgroundColor: 'rgba(17,24,39,0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  sheet: { width: '100%', maxWidth: 440, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 6 },
  serial: { width: 56, fontSize: 13, color: colors.text },
  desc: { flex: 1, fontSize: 13, color: colors.text },
  qty: { width: 90, fontSize: 13, color: colors.textMuted, textAlign: 'right' },
  input: { width: 96, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 6, fontSize: 14, color: colors.text, textAlign: 'right', backgroundColor: colors.surface },
});
