import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors, glass } from '../../../shared/designSystem';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { expenseApi } from '../../expense/expenseApi';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import { AttachmentList } from '../../requisition/components/Attachments';
import { StockAvailabilityPanel } from '../../stockPlan/StockAvailabilityPanel';
import type { PendingApproval } from '../api/approvalApi';
import type { Decision } from '../useDecision';
import { statusOf } from '../words';
import { ApprovalDetails } from './ApprovalDetails';
import { ApprovalHistory } from './ApprovalHistory';
import { BoqOnApproval, isBoqApproval } from './BoqOnApproval';
import { ForwardApproval } from './ForwardApproval';
import { RequisitionLineDecisions } from './RequisitionLineDecisions';
import { Blockers } from '../../../shared/ui/Blockers';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = { item: PendingApproval; x: Decision; canDecide: boolean; phone: boolean; onGoesUp: () => void; onOpenMr: (id: string) => void; onOpenLp: (id: string) => void; onForwarded: () => void };

// What the opened request asks for, line by line, and below it the rarely used parts.
export function ApprovalBody({ item, x, canDecide: waiting, phone, onGoesUp, onOpenMr, onOpenLp, onForwarded }: Props) {
  const owner = useIsOwner();
  const [more, setMore] = useState(false);
  const { detail, problem } = x;
  const d = detail?.details ?? null;
  const [status, tone] = statusOf(item.status);
  const requisitionId = d?.kind === 'requisition' ? d.requisitionId : undefined;
  const history = <ApprovalHistory items={detail?.history ?? item.history ?? []} testID={`history-${item.id}`} />;
  return (
    <>
      {!detail && !problem ? <ActivityIndicator /> : null}
      <Blockers items={detail?.blockers} testID="approval-blockers" />
      {waiting ? null : <View style={styles.row}><StatusChip label={status} tone={tone} /></View>}
      {d?.parent ? <Text style={styles.text} testID="approval-additional">More material for {d.parent.number}{d.additionalReason ? `. Why: ${d.additionalReason}` : ''}</Text> : null}
      {d?.lines ? <RequisitionLineDecisions lines={d.lines} drafts={x.drafts} onChange={x.setDraft} plan={x.plan} readOnly={!waiting} boq={d.kind === 'boq_baseline'} /> : null}
      {d && isBoqApproval(d.kind) && detail?.projectId ? <BoqOnApproval projectId={detail.projectId} d={d} /> : null}
      <ApprovalDetails d={d} onOpenLp={onOpenLp} />
      {waiting && (d?.lines?.length ?? 0) > 1 && !phone ? <Text style={styles.text}>Press Approve or Reject on one line, or use the button below for all lines together. A rejected line needs a reason.</Text> : null}
      {d?.requisitionId && d.attachments?.length ? <AttachmentList items={d.attachments} onError={x.setProblem} fetchFile={(a) => requisitionApi.downloadAttachment(d.requisitionId ?? '', a)} /> : null}
      {d?.expenseId && d.attachments?.length ? <AttachmentList items={d.attachments} onError={x.setProblem} fetchFile={(a) => expenseApi.downloadAttachment(d.expenseId ?? '', a)} /> : null}
      {waiting ? null : history}
      {detail ? (
        <View style={styles.links}>
          {owner ? null : <Button title="How It Goes Up" variant="ghost" onPress={onGoesUp} testID="approval-goes-up" />}
          {requisitionId ? <Button title="Open Request" variant="ghost" onPress={() => onOpenMr(requisitionId)} testID="approval-open-mr" /> : null}
          {waiting ? <Button title={more ? 'Less' : 'More'} variant="ghost" onPress={() => setMore(!more)} testID="approval-more" /> : null}
        </View>
      ) : null}
      {waiting && more ? (
        <View style={styles.more}>
          <View style={styles.row}>
            <Button title="Send Back For Changes" variant="outline" onPress={() => { x.setProblem(''); x.setAsking('send_back'); }} testID={`send-back-${item.id}`} />
          </View>
          {owner ? null : <ForwardApproval approvalId={item.id} onDone={onForwarded} />}
          {x.asking ? null : <TextField label="Comment" value={x.comment} onChangeText={x.setComment} placeholder="Optional" testID="approval-comment" />}
          {requisitionId ? <StockAvailabilityPanel requisitionId={requisitionId} /> : null}
          {history}
        </View>
      ) : null}
    </>
  );
}

// Reject All | Approve All, or the reason when all of it is rejected or sent back.
export function DecisionButtons({ item, x }: { item: PendingApproval; x: Decision }) {
  const loading = !x.detail;
  return (
    <View style={styles.foot}>
      {x.problem ? <ErrorBanner message={x.problem} testID="approval-problem" /> : null}
      {x.asking ? <TextField label={x.asking === 'reject' ? 'Why Reject All' : 'What Should Be Changed'} value={x.comment} onChangeText={x.setComment} testID="approval-comment" /> : null}
      <View style={styles.pair}>
        {x.asking ? (
          <>
            <Button title="Cancel" variant="outline" onPress={() => { x.setAsking(''); x.setProblem(''); }} style={styles.one} testID="approval-ask-cancel" />
            <Button title={x.asking === 'reject' ? 'Reject All' : 'Send Back'} onPress={() => void x.act(x.asking || 'reject')} loading={Boolean(x.acting)} style={styles.two} testID="approval-ask-send" />
          </>
        ) : (
          <>
            <Button title="Reject All" variant="outline" onPress={() => { x.setProblem(''); x.setAsking('reject'); }} disabled={loading} style={styles.one} testID={`reject-${item.id}`} />
            <Button title={x.approveTitle} icon="check" onPress={() => void x.act('approve')} loading={Boolean(x.acting)} disabled={loading} style={styles.two} testID={`approve-${item.id}`} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, borderTopWidth: 1, borderColor: glass.line, paddingTop: 6 },
  more: { gap: 12 },
  foot: { flex: 1, gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  one: { flex: 2 }, two: { flex: 3 },
});
