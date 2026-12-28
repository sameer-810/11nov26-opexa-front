import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatDate, parseNumber, todayLocal } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { Dialog } from '../../../shared/ui/Dialog';
import { FormGrid, Lines } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { useAction, useData } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { rupees } from '../../invoice/money';
import { commitmentsApi, type Base, type Kept } from '../commitmentsApi';

// Money one client keeps back: ask for it, mark it received, and the terms of this project.
export function KeptMoneyDialog({ row: r, onClose, onDone }: { row: Kept; onClose: () => void; onDone: () => void }) {
  const code = r.projectCode;
  const { data, error, reload } = useData(useCallback(() => commitmentsApi.keptOf(r.projectId), [r.projectId]));
  const { busy, problem, run } = useAction(() => { void reload(); onDone(); });
  const [claim, setClaim] = useState({ amount: r.outstanding > r.claimedOpen ? String(r.outstanding - r.claimedOpen) : '', reference: '' });
  const [terms, setTerms] = useState({ handover: '', months: '', pct: '', base: r.retentionBase });
  const [got, setGot] = useState<Record<string, string>>({});
  const ask = () => run('claim', () => commitmentsApi.claim(r.projectId, { amount: parseNumber(claim.amount) ?? 0, claimedOn: todayLocal(), reference: claim.reference }));
  // Only what was changed here is changed: the rest keeps the terms already saved.
  const saveTerms = () => run('terms', () => commitmentsApi.setTerms(r.projectId, { ...(terms.handover ? { handoverDate: terms.handover } : {}), dlpMonths: parseNumber(terms.months) ?? r.dlpMonths ?? 12, retentionPct: terms.pct ? parseNumber(terms.pct) : r.retentionPct, retentionBase: terms.base }));

  return (
    <Dialog title={r.projectName} help={`Money kept back by ${r.client}`} onClose={onClose} width={720} testID="ret-dialog" footer={<Button title="Close" variant="outline" onPress={onClose} testID="ret-close" />}>
      {problem || error ? <ErrorBanner message={problem || error} testID="cm-problem" /> : null}
      <Lines items={[{ label: 'Kept back', value: rupees(r.held) }, { label: 'Received', value: rupees(r.released) }, ...(r.claimedOpen ? [{ label: 'Asked, still to come', value: rupees(r.claimedOpen) }] : []), { label: 'Can ask from', value: r.releaseDueDate ? formatDate(r.releaseDueDate) : 'Handover date not set' }]} />
      {(data?.batches ?? []).length ? <><Text style={styles.h2}>From These Bills</Text><Lines items={(data?.batches ?? []).map((b) => ({ label: b.number, sub: `${b.retentionPct}% of the bill, ask from ${formatDate(b.expectedRelease)}`, value: rupees(b.retention) }))} /></> : null}
      {(data?.claims ?? []).map((c) => (
        <View key={c.id} style={styles.claim} testID={`ret-asked-${c.reference}`}>
          <Lines items={[{ label: `Asked by letter ${c.reference}`, value: rupees(c.amount), sub: c.status === 'submitted' ? 'Waiting for the client' : c.releasedAmount ? `Received ${rupees(c.releasedAmount)}` : c.status }]} />
          {c.status === 'submitted' ? (
            <FormGrid>
              <TextField label="Payment number" value={got[c.id] ?? ''} onChangeText={(v) => setGot((x) => ({ ...x, [c.id]: v }))} testID={`ret-got-${c.reference}`} />
              <Button title="Money Received" variant="outline" onPress={() => run(`r-${c.id}`, () => commitmentsApi.released(r.projectId, c.id, got[c.id] ?? ''))} loading={busy === `r-${c.id}`} style={styles.low} testID={`ret-got-save-${c.reference}`} />
            </FormGrid>
          ) : null}
        </View>
      ))}
      <Text style={styles.h2}>Ask Client</Text>
      <FormGrid>
        <TextField label="Amount" value={claim.amount} onChangeText={(amount) => setClaim({ ...claim, amount })} keyboardType="decimal-pad" inputMode="decimal" testID={`ret-claim-${code}`} />
        <TextField label="Letter number" value={claim.reference} onChangeText={(reference) => setClaim({ ...claim, reference })} testID={`ret-ref-${code}`} />
      </FormGrid>
      <Button title="Ask Client" onPress={ask} loading={busy === 'claim'} style={styles.self} testID={`ret-claim-save-${code}`} />
      <Text style={styles.h2}>Terms Of This Project</Text>
      <FormGrid>
        <DateField label="Handover date" value={terms.handover || (r.handoverDate ?? '').slice(0, 10)} onChange={(handover) => setTerms({ ...terms, handover })} testID={`ret-handover-${code}`} />
        <TextField label="Warranty months" value={terms.months} placeholder={String(r.dlpMonths ?? 12)} onChangeText={(months) => setTerms({ ...terms, months })} keyboardType="number-pad" testID={`ret-months-${code}`} />
        <TextField label="Kept back %" value={terms.pct} placeholder={r.retentionPct == null ? 'As in the payment terms' : String(r.retentionPct)} onChangeText={(pct) => setTerms({ ...terms, pct })} keyboardType="decimal-pad" testID={`ret-pct-${code}`} />
        <ChoiceChips label="Counted on" value={terms.base} onChange={(v) => setTerms({ ...terms, base: v as Base })} options={[{ value: 'taxable', label: 'Before GST' }, { value: 'gross', label: 'With GST' }]} testID={`ret-base-${code}`} />
      </FormGrid>
      <Button title="Save Terms" variant="outline" onPress={saveTerms} loading={busy === 'terms'} style={styles.self} testID={`ret-terms-${code}`} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text, marginTop: 4 },
  claim: { gap: 8 },
  low: { alignSelf: 'flex-start', marginTop: 26 },
  self: { alignSelf: 'flex-start' },
});
