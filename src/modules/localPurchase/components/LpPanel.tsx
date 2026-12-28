import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { openBlob } from '../../../shared/download';
import { formatDate, formatNumber } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { Lines, Panel } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { approvalApi, type ApprovalAction } from '../../approval/api/approvalApi';
import { errorText, styles } from '../../procurement/ui';
import { rupees } from '../../purchaseOrder/where';
import { localPurchaseApi } from '../localPurchaseApi';
import { lpChip, PAYMENT_METHOD, PAYMENT_STATUS, type LocalPurchase } from '../types';

// The approvals of local purchases waiting for this person: purchase number -> approval.
export const myLpApprovals = async (): Promise<Record<string, string>> =>
  Object.fromEntries((await approvalApi.pending().catch(() => [])).filter((a) => a.transactionType === 'local_purchase').map((a) => [a.transactionNumber, a.id]));

type Props = { lp: LocalPurchase; approvalId?: string; onDone: () => void; onOpen?: () => void };

// One purchase beside the list: the bill figures, and approve or send back for the person who may decide.
export function LpPanel({ lp, approvalId, onDone, onOpen }: Props) {
  const [asking, setAsking] = useState<'send_back' | 'reject' | null>(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const chip = lpChip(lp);
  const bill = lp.attachments.find((a) => a.kind === 'bill') ?? lp.attachments[0];
  const act = async (action: ApprovalAction) => {
    if (!approvalId) return;
    setBusy(action); setProblem('');
    try { await approvalApi.act(approvalId, action, comment.trim() || undefined); setAsking(null); setComment(''); onDone(); } catch (e) { setProblem(errorText(e)); } finally { setBusy(''); }
  };
  const seeBill = async () => {
    try { if (!openBlob(await localPurchaseApi.document(lp.id, bill.id))) setProblem('Open this on a computer to see the bill.'); } catch { setProblem('Could not open the bill'); }
  };
  return (
    <Panel title={lp.description} right={<StatusChip label={chip.label} tone={chip.tone} testID="lpd-status" />} testID="lp-panel">
      {problem ? <ErrorBanner message={problem} /> : null}
      <Lines items={[
        { label: 'Quantity', value: `${formatNumber(lp.qty)} ${lp.unit}`, sub: lp.billable ? undefined : 'Not in the BOQ', testID: 'lpd-qty' },
        ...(lp.amount !== undefined ? [{ label: 'Rate', value: rupees(lp.rate ?? 0) }, { label: 'Total', value: rupees(lp.amount), testID: 'lpd-amount' }] : []),
        { label: 'Bill', value: lp.billNo, sub: formatDate(lp.purchaseDate), testID: 'lpd-bill' },
        { label: 'Paid by', value: [PAYMENT_METHOD[lp.paymentMethod], lp.purchasedBy?.name].filter(Boolean).join(', '), sub: lp.paymentStatus === 'paid' ? undefined : PAYMENT_STATUS[lp.paymentStatus], testID: 'lpd-payment' },
        { label: 'At site', value: lp.qtyReceived == null ? 'Not yet' : lp.qtyReceived === lp.qty ? 'Yes' : `${formatNumber(lp.qtyReceived)} ${lp.unit}`, testID: 'lpd-atsite' },
      ]} />
      <Text style={styles.text}>{lp.reason}</Text>
      {lp.overBy ? <Text style={styles.warn}>{formatNumber(lp.overBy)} {lp.unit} more than the BOQ</Text> : null}
      {lp.decisionNote ? <Text style={styles.warn}>Reply: {lp.decisionNote}</Text> : null}
      {bill ? <Button title="See Bill Photo" variant="outline" onPress={() => void seeBill()} testID="lp-see-bill" /> : <Text style={styles.muted}>No bill photo yet.</Text>}
      {onOpen ? <Button title="Open" variant="outline" onPress={onOpen} testID="lp-open" /> : null}
      {approvalId ? (
        <>
          <Button title="Send Back" variant="outline" onPress={() => setAsking('send_back')} testID="lp-send-back" />
          <Button title="Approve" icon="check" onPress={() => void act('approve')} loading={busy === 'approve'} testID="lp-approve" />
          <Button title="Reject" variant="ghost" onPress={() => setAsking('reject')} style={st.self} testID="lp-reject" />
        </>
      ) : null}
      {asking ? (
        <Dialog title={asking === 'reject' ? 'Reject This Purchase?' : 'Send Back This Purchase?'} onClose={() => setAsking(null)}
          footer={<><Button title="Close" variant="outline" onPress={() => setAsking(null)} /><Button title={asking === 'reject' ? 'Reject' : 'Send Back'} disabled={comment.trim().length < 3} loading={busy === asking} onPress={() => void act(asking)} testID="lp-decide" /></>}>
          {problem ? <ErrorBanner message={problem} /> : null}
          <TextField label={asking === 'reject' ? 'Why?' : 'What Should Be Corrected?'} value={comment} onChangeText={setComment} maxLength={500} testID="lp-comment" />
        </Dialog>
      ) : null}
    </Panel>
  );
}

const st = StyleSheet.create({ self: { alignSelf: 'center' } });
