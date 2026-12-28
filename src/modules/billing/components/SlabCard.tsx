import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatDate, formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { FormGrid, Lines, Panel, Row, WideField } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { DateField } from '../../invoice/components/DateField';
import { rupees } from '../../invoice/money';
import { pickAttachment } from '../../requisition/components/Attachments';
import { billingApi, type PositionMilestone } from '../billingApi';

type Props = {
  projectId: string; m: PositionMilestone; approved: boolean; busy: string;
  run: (key: string, fn: () => Promise<unknown>) => Promise<boolean>; onInvoice: (id: string) => void;
};

// One payment term: how much is billed, what is really delivered or fixed, when it was complete (with proof), and
// billing it. Billing before it is complete, or more than the work supports, needs a reason (Q24).
export function SlabCard({ projectId, m, approved, busy, run, onInvoice }: Props) {
  const computed = m.computedAmount ?? m.unbilled;
  const [amount, setAmount] = useState(String(computed));
  const [reason, setReason] = useState('');
  const [doneOn, setDoneOn] = useState(todayLocal());
  const value = parseNumber(amount) ?? computed;
  const early = m.eligible === false;
  const above = value > computed + 0.005;
  const done = m.completion;
  const doneWord = m.trackBy === 'installed' ? 'fixed' : 'delivered';
  const bill = () => run(`inv-${m.id}`, async () => {
    const x = await billingApi.milestoneInvoice(projectId, { milestoneId: m.id, invoiceDate: todayLocal(), amount: Math.abs(value - computed) < 0.005 ? undefined : value, reason: reason.trim() || undefined });
    onInvoice(x.id);
  });
  return (
    <Panel testID={`slab-pos-${m.name}`} title={`${m.name}${m.contractPct != null ? ` (${m.contractPct}%)` : ''}`}
      right={<Row style={styles.gap}>
        {m.billedAheadOfDelivery ? <StatusChip label={`Billed Before ${m.trackBy === 'installed' ? 'Fixing' : 'Delivery'}`} tone="warning" /> : null}
        {done ? <StatusChip label={`Complete ${formatDate(done.completedOn)}`} tone="success" /> : null}
      </Row>}>
      <Lines items={[
        { label: 'Amount', value: rupees(m.amount) }, { label: 'Billed', value: rupees(m.billed) }, { label: 'Not billed yet', value: rupees(m.unbilled) },
        ...(m.linkedTotalQty ? [{ label: `Quantity ${doneWord}`, value: `${formatNumber(m.linkedDoneQty)} of ${formatNumber(m.linkedTotalQty)} (${m.deliveredPct}%)` }] : []),
      ]} />
      {m.remainingObligation ? <Text style={styles.warn} testID={`slab-obligation-${m.name}`}>{rupees(m.remainingObligation)} is billed but not yet {doneWord}</Text> : null}
      {m.pending.map((p) => <Text key={p.serialNo} style={styles.warn}>Still to come: {p.serialNo} {p.description}, {formatNumber(p.pendingQty)} {p.unit}</Text>)}
      {done ? <Text style={styles.muted}>{[done.note, done.linkedTotalQty ? `${formatNumber(done.linkedDoneQty ?? 0)} of ${formatNumber(done.linkedTotalQty)} done that day` : '', `${done.documentIds.length} files of proof`].filter(Boolean).join(', ')}</Text> : null}
      {approved && m.stage !== 'advance' && done ? <Button title="Add Proof" icon="upload" variant="outline" onPress={() => run(`ev-${m.id}`, async () => { const f = await pickAttachment(); if (f) await billingApi.addSlabEvidence(projectId, m.id, f); })} loading={busy === `ev-${m.id}`} style={styles.self} testID={`slab-evidence-${m.name}`} /> : null}
      {approved && m.stage !== 'advance' && !done ? (
        <FormGrid>
          <DateField label="Completed on" value={doneOn} onChange={setDoneOn} testID={`slab-done-on-${m.name}`} />
          <Button title="Mark Complete" variant="outline" onPress={() => run(`done-${m.id}`, () => billingApi.completeSlab(projectId, m.id, { completedOn: doneOn }))} loading={busy === `done-${m.id}`} style={styles.low} testID={`slab-complete-${m.name}`} />
        </FormGrid>
      ) : null}
      {approved && m.unbilled > 0 ? (
        <>
          {early ? <Text style={styles.warn} testID={`slab-early-${m.name}`}>Not marked complete yet. Billing it now needs a reason and approval. All levels above get the message, and one of them approves.</Text> : null}
          {above ? <Text style={styles.warn} testID={`slab-above-${m.name}`}>{rupees(value)} is more than the {rupees(computed)} for the quantity {doneWord}. Your reason is kept with the bill.</Text> : null}
          <FormGrid>
            <TextField label="Amount to bill" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" inputMode="decimal" testID={`slab-amount-${m.name}`} />
            <Button title="Make Bill" variant="outline" onPress={bill} loading={busy === `inv-${m.id}`} style={styles.low} testID={`slab-bill-${m.name}`} />
            {early || above ? <WideField><TextField label="Reason" value={reason} onChangeText={setReason} testID={`slab-reason-${m.name}`} /></WideField> : null}
          </FormGrid>
        </>
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  self: { alignSelf: 'flex-start' },
  low: { alignSelf: 'flex-start', marginTop: 26 },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  warn: { fontSize: 14, lineHeight: 19, color: '#8A3F0C' },
});
