import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatDate, formatDateTime, formatNumber, parseNumber } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Panel, Steps, type Step } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { AttachmentList, pickAttachment } from '../../requisition/components/Attachments';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import type { Attachment } from '../../requisition/types';
import { changeNo, type Variation } from '../types';
import { Blockers } from '../../../shared/ui/Blockers';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = {
  v: Variation; busy: boolean; title?: string;
  onOpenRequest: (id: string) => void; fetchFile: (a: Attachment) => Promise<Blob>;
  // Each one is given only to a person who may do it.
  onCancel?: (reason: string) => void; onResubmit?: (revisedQty: number, reason: string) => void; onSubmit?: () => void; onCreateMr?: () => void;
  onAttach?: (file: PickedFile) => void; onReview?: () => void; onDecide?: (action: 'approve' | 'send_back', note: string) => void;
  // The history is already open when the change is shown.
  history?: boolean;
};

function stepsOf(v: Variation, owner: boolean): Step[] {
  const found: Step = { state: 'done', label: 'Site Found It', sub: v.requestedBy?.name, right: formatDate(v.createdAt).replace(/ \d{4}$/, '') };
  const at = v.approvedAt ? formatDate(v.approvedAt).replace(/ \d{4}$/, '') : undefined;
  if (v.status === 'approved') return [found, { state: 'done', label: 'Approved', sub: v.approvedBy?.name, right: at }, { state: 'done', label: 'BOQ Updated', right: at }];
  if (v.status === 'rejected' || v.status === 'cancelled') return [found, { state: 'now', label: v.status === 'rejected' ? 'Rejected' : 'Cancelled' }];
  const waiting: Step = v.status === 'draft' ? { state: 'now', label: 'Not Sent Yet', sub: owner ? 'Approve it' : 'Send it for approval' }
    : v.status === 'sent_back' ? { state: 'now', label: 'Sent Back', sub: owner ? 'Correct it and approve it' : 'Correct it and send it again' } : { state: 'now', label: 'Waiting For Approval', sub: owner ? undefined : 'Sent to all levels above' };
  return [found, waiting, { state: 'later', label: 'BOQ Updated' }];
}

// The chosen change: how far it is, why it is asked, its papers and what this person can do with it.
export function ChangeSide({ v, busy, title, onOpenRequest, fetchFile, onCancel, onResubmit, onSubmit, onCreateMr, onAttach, onReview, onDecide, history }: Props) {
  const owner = useIsOwner();
  const [fileError, setFileError] = useState('');
  const [mode, setMode] = useState<'' | 'cancel' | 'resubmit' | 'history' | 'back'>(history ? 'history' : '');
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(String(v.revisedQty ?? v.boqQty + v.approvedBefore + v.extraQty));
  const id = v.number;
  const total = parseNumber(qty);
  const form = (children: React.ReactNode) => <View style={styles.gap}>{children}</View>;
  return (
    <Panel title={title ?? `Change ${changeNo(v.number)}`} testID="variation-side">
      {v.extraQty > 0 && !['approved', 'rejected', 'cancelled'].includes(v.status) ? <Blockers items={[{ level: 'warning', message: `${formatNumber(v.extraQty)} ${v.unit} more than the BOQ` }]} testID={`variation-blockers-${id}`} /> : null}
      <Steps items={stepsOf(v, owner)} />
      <Text style={styles.text}>{v.reason}</Text>
      {v.engineerRemarks ? <Text style={styles.small}>Site: {v.engineerRemarks}</Text> : null}
      {v.decisionNote ? <Text style={styles.b} testID={`variation-note-${id}`}>Reason from the approver: {v.decisionNote}</Text> : null}
      {v.attachments?.length ? <AttachmentList items={v.attachments} onError={setFileError} fetchFile={fetchFile} /> : null}
      {fileError ? <ErrorBanner message={fileError} /> : null}

      {mode === 'history' ? v.history.map((h, i) => (
        <Text key={`${h.action}-${i}`} style={styles.small}>{formatDateTime(h.at)}, {h.revision && h.revision > 1 ? `Rev ${h.revision}, ` : ''}{h.action.replace('_', ' ')} by {h.by?.name ?? 'System'}{h.note ? `: ${h.note}` : ''}</Text>
      )) : null}
      {mode === 'cancel' && onCancel ? form(
        <>
          <TextField label="Why Cancel" value={note} onChangeText={setNote} testID={`variation-cancel-reason-${id}`} />
          <Button title="Cancel This Change" variant="outline" disabled={note.trim().length < 3} loading={busy} onPress={() => onCancel(note.trim())} testID={`variation-cancel-save-${id}`} />
        </>,
      ) : null}
      {mode === 'resubmit' && onResubmit ? form(
        <>
          {v.type !== 'changed' ? <TextField label={`New Total Quantity (${v.unit})`} value={qty} onChangeText={setQty} keyboardType="decimal-pad" testID={`variation-resubmit-qty-${id}`} /> : null}
          <TextField label="Why" value={note || v.reason} onChangeText={setNote} testID={`variation-resubmit-reason-${id}`} />
          <Button title={owner ? 'Approve' : 'Send Again'} disabled={total === null && v.type !== 'changed'} loading={busy} onPress={() => onResubmit(total ?? 0, (note || v.reason).trim())} testID={`variation-resubmit-save-${id}`} />
        </>,
      ) : null}
      {mode === 'back' && onDecide ? form(
        <>
          <TextField label="What Must Be Corrected" value={note} onChangeText={setNote} testID={`variation-back-reason-${id}`} />
          <Button title="Send Back" variant="outline" disabled={note.trim().length < 3} loading={busy} onPress={() => onDecide('send_back', note.trim())} testID={`variation-back-save-${id}`} />
        </>,
      ) : null}

      <View style={styles.gap}>
        {onDecide && mode !== 'back' ? <Button title="Send Back" variant="outline" onPress={() => { setNote(''); setMode('back'); }} testID={`variation-back-${id}`} /> : null}
        {onDecide ? <Button title="Approve" icon="check" loading={busy} onPress={() => onDecide('approve', '')} testID={`variation-approve-${id}`} /> : null}
        {onReview ? <Button title="Open Approvals" variant="outline" onPress={onReview} testID={`variation-review-${id}`} /> : null}
        {onSubmit ? <Button title={owner ? 'Approve' : 'Send For Approval'} loading={busy} onPress={onSubmit} testID={`variation-submit-${id}`} /> : null}
        {onResubmit && mode !== 'resubmit' ? <Button title={owner ? 'Correct And Approve' : 'Correct And Send Again'} onPress={() => { setNote(''); setMode('resubmit'); }} testID={`variation-resubmit-${id}`} /> : null}
        {onCreateMr ? <Button title="Ask For This Material" variant="outline" loading={busy} onPress={onCreateMr} testID={`variation-create-mr-${id}`} /> : null}
        {v.requisition ? <Button title={`Open ${v.requisition.number}`} variant="outline" onPress={() => onOpenRequest(v.requisition!.id)} testID={`variation-mr-${id}`} /> : null}
        <View style={styles.row}>
          <Button title={mode === 'history' ? 'Hide History' : 'History'} variant="ghost" onPress={() => setMode(mode === 'history' ? '' : 'history')} testID={`variation-history-${id}`} />
          {onAttach ? <Button title="Add Photo Or File" variant="ghost" onPress={async () => { const f = await pickAttachment(); if (f) onAttach(f); }} testID={`variation-attach-${id}`} /> : null}
          {onCancel && mode !== 'cancel' ? <Button title="Cancel Change" variant="ghost" onPress={() => { setNote(''); setMode('cancel'); }} testID={`variation-cancel-${id}`} /> : null}
        </View>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
