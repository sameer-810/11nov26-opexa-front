import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, spacing } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { FormGrid, Panel, WideField } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { pickAttachment } from '../../requisition/components/Attachments';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { whenText } from '../../reminder/when';
import { projectApi } from '../api/projectApi';
import type { ClosureCheck } from '../types';
import { useIsOwner } from '../../../shared/useIsOwner';

const STATUS = { pending_approval: { label: 'Waiting', tone: 'warning' }, approved: { label: 'Approved', tone: 'success' }, rejected: { label: 'Rejected', tone: 'danger' }, sent_back: { label: 'Sent Back', tone: 'warning' } } as const;

// Closure exception: close although material / tools remain. What is left (with where and with whom) is attached
// automatically; the manager gives the reason, who is responsible, remarks and documents; the PM / MD approves.
export function ClosureExceptionPanel({ check, onDone }: { check: ClosureCheck; onDone: () => void }) {
  const owner = useIsOwner();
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
    <Panel title="Close With Material Left" testID="closing-exception">
      {ex ? (
        <View style={styles.gap} testID="closing-exception-status">
          <View style={styles.row}><Text style={styles.strong}>{ex.number}</Text><StatusChip label={STATUS[ex.status].label} tone={STATUS[ex.status].tone} /></View>
          <Text style={styles.text}>Reason: {ex.reason}{ex.remarks ? `, ${ex.remarks}` : ''}</Text>
          <Text style={styles.muted}>{ex.responsible?.name ?? 'Nobody'} looks after it. Asked by {ex.requestedBy?.name ?? 'someone'}, {whenText(ex.createdAt)}. {ex.leftovers.length} {ex.leftovers.length === 1 ? 'item' : 'items'}, {ex.documents} {ex.documents === 1 ? 'document' : 'documents'}.</Text>
          {ex.approvedBy ? <Text style={styles.muted}>Approved by {ex.approvedBy.name}{ex.approvedAt ? `, ${whenText(ex.approvedAt)}` : ''}{ex.decisionNote ? `. ${ex.decisionNote}` : ''}</Text> : null}
          {check.exceptionOutdated ? <Text style={styles.warn} testID="closing-exception-outdated">The material left has changed after the approval. {owner ? 'Approve it again.' : 'Ask again.'}</Text> : null}
        </View>
      ) : <Text style={styles.muted}>Use this only when the material cannot be returned or moved. The material stays in the records.</Text>}
      {mayAsk && !open ? <Button title={owner ? 'Close With Material Left' : 'Ask To Close With Material Left'} variant="outline" onPress={() => setOpen(true)} testID="closing-exception-open" style={styles.self} /> : null}
      {open ? (
        <View style={styles.gap} testID="closing-exception-form">
          <FormGrid>
          <WideField><TextField label="Why Is The Project Closing With Material Left?" value={reason} onChangeText={setReason} placeholder="Client keeps the spare units" testID="closing-ex-reason" /></WideField>
          <SelectField label="Who Will Look After It" value={responsible} onChange={setResponsible} options={people.map((p) => ({ value: p.id, label: p.name }))} testID="closing-ex-responsible" />
          <TextField label="Note" value={remarks} onChangeText={setRemarks} placeholder="Where it is kept, when it comes back" testID="closing-ex-remarks" />
          </FormGrid>
          {docs.map((d, i) => <Text key={`${d.name}-${i}`} style={styles.text}>Document: {d.name}</Text>)}
          <Button title="Add A File" variant="ghost" onPress={async () => { const p = await pickAttachment(); if (p) setDocs((x) => [...x, p]); }} testID="closing-ex-attach" style={styles.self} />
          {owner ? null : <Text style={styles.muted}>All levels above get the message, one of them approves.</Text>}
          <View style={styles.row}>
            <Button title={owner ? 'Approve' : 'Send For Approval'} onPress={() => void submit()} loading={busy} testID="closing-ex-submit" />
            <Button title="Cancel" variant="outline" onPress={() => setOpen(false)} />
          </View>
        </View>
      ) : null}
      {error ? <ErrorBanner message={error} testID="closing-ex-error" /> : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  strong: { fontSize: 15, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted },
  warn: { fontSize: 14, color: colors.warning, fontWeight: '600' },
  self: { alignSelf: 'flex-start' },
});
