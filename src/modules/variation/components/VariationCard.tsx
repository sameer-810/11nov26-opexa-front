import { useState } from 'react';
import { Text, View } from 'react-native';
import { formatDate, formatDateTime, formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { AttachmentList, pickAttachment } from '../../requisition/components/Attachments';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import type { Attachment } from '../../requisition/types';
import { s } from '../../inventory/ui';
import { VARIATION_STATUS, type Variation } from '../types';

type Props = {
  v: Variation; mayCancel: boolean; mayResubmit: boolean; maySubmit?: boolean; mayCreateMr?: boolean; busy: boolean;
  onCancel: (reason: string) => void; onResubmit: (extraQty: number, reason: string) => void; onOpenRequest: (id: string) => void;
  mayAttach?: boolean; onAttach?: (file: PickedFile) => void; onSubmit?: () => void; onCreateMr?: () => void; mayReview?: boolean; onReview?: () => void; fetchFile?: (a: Attachment) => Promise<Blob>;
};

// One variation: what extra was asked for and why, where it stands, who decided, the full history; cancel / resubmit when allowed.
export function VariationCard({ v, mayCancel, mayResubmit, maySubmit, mayCreateMr, busy, onCancel, onResubmit, onOpenRequest, mayAttach, onAttach, onSubmit, onCreateMr, mayReview, onReview, fetchFile }: Props) {
  const [fileError, setFileError] = useState('');
  const [mode, setMode] = useState<'' | 'cancel' | 'resubmit' | 'history'>('');
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(String(v.extraQty));
  const st = VARIATION_STATUS[v.status];
  const extra = parseNumber(qty);
  return (
    <View style={s.card} testID={`variation-${v.number}`}>
      {v.approver ? <Text style={s.muted}>Assigned approver: {v.approver.name}{v.approver.role ? ` · ${v.approver.role === 'owner' ? 'Owner / MD' : v.approver.role.replace('_', ' ')}` : ''}</Text> : null}
      <View style={s.row}>
        <Text style={s.number}>{v.number}</Text>
        <StatusChip label={st.label} tone={st.tone} />
        <Text style={s.title}>{v.name ? `${v.name} · ` : ''}S.No {v.serialNo} · {v.type === 'changed' ? `changed ${formatNumber(v.changedQty ?? 0)} ${v.unit}` : `${v.extraQty > 0 ? '+' : ''}${formatNumber(v.extraQty)} ${v.unit}`}</Text>
      </View>
      <Text style={s.muted}>{v.description} · BOQ {formatNumber(v.boqQty)}{v.approvedBefore ? ` · approved extra before ${formatNumber(v.approvedBefore)}` : ''}{typeof v.amount === 'number' ? ` · value ${formatMoney(v.amount)}` : ''}</Text>
      <Text style={s.muted}>Why: {v.reason}</Text>
      {v.type ? <Text style={s.muted} testID={`variation-detail-${v.number}`}>{v.boqNumber ?? 'BOQ-001'} · {v.type === 'changed' ? `rate ${typeof v.originalRate === 'number' ? formatMoney(v.originalRate) : ''} to ${typeof v.revisedRate === 'number' ? formatMoney(v.revisedRate) : ''}` : `original ${formatNumber(v.originalQty ?? v.boqQty)} → revised ${formatNumber(v.revisedQty ?? v.boqQty + v.extraQty)}`}{v.engineerRemarks ? ` · engineer: ${v.engineerRemarks}` : ''}</Text> : null}
      {v.attachments?.length && fetchFile ? <AttachmentList items={v.attachments} onError={setFileError} fetchFile={fetchFile} /> : null}
      {fileError ? <Text style={s.muted}>{fileError}</Text> : null}
      <Text style={s.muted}>
        Raised by {v.requestedBy?.name ?? '—'} on {formatDate(v.createdAt)}
        {v.approvedBy ? ` · approved by ${v.approvedBy.name} ${formatDate(v.approvedAt)}` : ''}{v.decisionNote ? ` · "${v.decisionNote}"` : ''}
      </Text>
      <View style={s.row}>
        {v.requisition ? <Button title={`From ${v.requisition.number}`} variant="ghost" onPress={() => onOpenRequest(v.requisition!.id)} testID={`variation-mr-${v.number}`} /> : null}
        {maySubmit && onSubmit ? <Button title="Ask for approval" variant="outline" loading={busy} onPress={onSubmit} testID={`variation-submit-${v.number}`} /> : null}
        {mayCreateMr && onCreateMr ? <Button title="Create material request" variant="outline" loading={busy} onPress={onCreateMr} testID={`variation-create-mr-${v.number}`} /> : null}
        {mayReview && onReview ? <Button title="Review approval" variant="outline" onPress={onReview} testID={`variation-review-${v.number}`} /> : null}
        <Button title={mode === 'history' ? 'Hide history' : 'History'} variant="ghost" onPress={() => setMode(mode === 'history' ? '' : 'history')} testID={`variation-history-${v.number}`} />
        {mayResubmit ? <Button title="Correct and resubmit" variant="outline" onPress={() => setMode('resubmit')} testID={`variation-resubmit-${v.number}`} /> : null}
        {mayAttach && onAttach ? <Button title="Add document" variant="ghost" onPress={async () => { const f = await pickAttachment(); if (f) onAttach(f); }} testID={`variation-attach-${v.number}`} /> : null}
        {mayCancel ? <Button title="Cancel" variant="ghost" onPress={() => setMode('cancel')} testID={`variation-cancel-${v.number}`} /> : null}
      </View>
      {mode === 'history' ? v.history.map((h, i) => (
        <Text key={`${h.action}-${i}`} style={s.muted}>{formatDateTime(h.at)} · {h.action.replace('_', ' ')} · {h.by?.name ?? 'System'}{h.from ? ` (${h.from.replace('_', ' ')} → ${h.to.replace('_', ' ')})` : ''}{h.note ? ` · ${h.note}` : ''}</Text>
      )) : null}
      {mode === 'cancel' ? (
        <View style={s.form}>
          <TextField label="Why cancel?" value={note} onChangeText={setNote} testID={`variation-cancel-reason-${v.number}`} />
          <Button title="Cancel variation" variant="outline" disabled={note.trim().length < 3} loading={busy} onPress={() => onCancel(note.trim())} testID={`variation-cancel-save-${v.number}`} />
        </View>
      ) : null}
      {mode === 'resubmit' ? (
        <View style={s.form}>
          <TextField label={`Variation quantity (${v.unit}): minus to reduce`} value={qty} onChangeText={setQty} keyboardType="decimal-pad" testID={`variation-resubmit-qty-${v.number}`} />
          <TextField label="Why more is needed" value={note || v.reason} onChangeText={setNote} testID={`variation-resubmit-reason-${v.number}`} />
          <Button title="Send for approval again" disabled={!extra && v.type !== 'changed'} loading={busy} onPress={() => onResubmit(extra ?? 0, (note || v.reason).trim())} testID={`variation-resubmit-save-${v.number}`} />
        </View>
      ) : null}
    </View>
  );
}
