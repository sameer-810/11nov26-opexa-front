import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDateTime } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { pickAttachment } from '../../requisition/components/Attachments';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { projectApi } from '../api/projectApi';
import type { ClosureCheck } from '../types';

const STATUS = { pending_approval: { label: 'Waiting for approval', tone: 'warning' }, approved: { label: 'Approved', tone: 'success' }, rejected: { label: 'Rejected', tone: 'danger' }, sent_back: { label: 'Sent back', tone: 'warning' } } as const;

// Closure exception: close although material / tools remain. What is left (with where and with whom) is attached
// automatically; the manager gives the reason, who is responsible, remarks and documents; the PM / MD approves.
export function ClosureExceptionPanel({ check, onDone }: { check: ClosureCheck; onDone: () => void }) {
  const ex = check.exception;
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [responsible, setResponsible] = useState('');
  const [docs, setDocs] = useState<PickedFile[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) projectApi.assignableUsers().then((u) => setPeople(u.map((x) => ({ id: x.id, name: x.name })))).catch(() => setPeople([])); }, [open]);
  const mayAsk = check.mayClose && !check.clean && check.project.status !== 'closed' && (!ex || ex.status !== 'pending_approval') && !check.exceptionCovers;

  const submit = async () => {
    setError('');
    if (reason.trim().length < 5) return setError('Say why the project closes with material left');
    if (!responsible) return setError('Choose who is responsible for what is left');
    setBusy(true);
    try {
      const made = await projectApi.requestClosureException(check.project.id, { reason: reason.trim(), responsibleUserId: responsible, remarks: remarks.trim() || undefined });
      let failed = 0;
      for (const d of docs) await projectApi.addClosureDocument(check.project.id, made.id, d).catch(() => { failed += 1; });
      if (failed) setError(`${failed} document(s) could not be uploaded`);
      setOpen(false);
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send the request');
    }
    setBusy(false);
  };

  return (
    <View style={styles.box} testID="closing-exception">
      <Text style={styles.title}>Closure exception</Text>
      {ex ? (
        <View style={styles.gap} testID="closing-exception-status">
          <View style={styles.row}><Text style={styles.strong}>{ex.number}</Text><StatusChip label={STATUS[ex.status].label} tone={STATUS[ex.status].tone} /></View>
          <Text style={styles.text}>Reason: {ex.reason}{ex.remarks ? ` · ${ex.remarks}` : ''}</Text>
          <Text style={styles.muted}>Responsible: {ex.responsible?.name ?? '—'} · asked by {ex.requestedBy?.name ?? '—'} on {formatDateTime(ex.createdAt)} · {ex.leftovers.length} item(s) · {ex.documents} document(s)</Text>
          {ex.approvedBy ? <Text style={styles.muted}>Approved by {ex.approvedBy.name}{ex.approvedAt ? ` on ${formatDateTime(ex.approvedAt)}` : ''}{ex.decisionNote ? ` · ${ex.decisionNote}` : ''}</Text> : null}
          {check.exceptionOutdated ? <Text style={styles.warn} testID="closing-exception-outdated">What is left has changed since it was approved: request a new exception.</Text> : null}
        </View>
      ) : <Text style={styles.muted}>Only when material cannot be returned or transferred before closing. Nothing is written off: stock and custody stay on record.</Text>}
      {mayAsk && !open ? <Button title="Request closure exception" variant="outline" onPress={() => setOpen(true)} testID="closing-exception-open" style={styles.self} /> : null}
      {open ? (
        <View style={styles.gap} testID="closing-exception-form">
          <TextField label="Why does the project close with material left?" value={reason} onChangeText={setReason} placeholder="e.g. client keeps the spare units for phase 2" testID="closing-ex-reason" />
          <ChoiceChips label="Responsible person" value={responsible} onChange={setResponsible} options={people.map((p) => ({ value: p.id, label: p.name }))} testID="closing-ex-responsible" />
          <TextField label="Remarks (optional)" value={remarks} onChangeText={setRemarks} placeholder="Where it is kept, handover note, return date" testID="closing-ex-remarks" />
          {docs.map((d, i) => <Text key={`${d.name}-${i}`} style={styles.text}>Document: {d.name}</Text>)}
          <Button title="Attach supporting document" variant="ghost" onPress={async () => { const p = await pickAttachment(); if (p) setDocs((x) => [...x, p]); }} testID="closing-ex-attach" style={styles.self} />
          <Text style={styles.muted}>Goes to the project manager for approval (to the MD when the PM asks).</Text>
          <View style={styles.row}>
            <Button title="Send for approval" onPress={() => void submit()} loading={busy} testID="closing-ex-submit" />
            <Button title="Cancel" variant="ghost" onPress={() => setOpen(false)} />
          </View>
        </View>
      ) : null}
      {error ? <ErrorBanner message={error} testID="closing-ex-error" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  title: { fontSize: 17, fontWeight: '800', color: colors.text },
  gap: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  strong: { fontSize: 15, fontWeight: '800', color: colors.text },
  text: { fontSize: 14, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  warn: { fontSize: 14, color: colors.warning, fontWeight: '700' },
  self: { alignSelf: 'flex-start' },
});
