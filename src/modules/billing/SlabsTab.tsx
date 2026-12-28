import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { parseNumber } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { StatusChip } from '../../shared/ui/StatusChip';
import { FormGrid, Panel, WideField } from '../../shared/ui/page';
import { TextField } from '../../shared/ui/TextField';
import { colors, radius } from '../../shared/designSystem';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, PERMS } from '../../shared/permissions';
import { projectApi } from '../project/api/projectApi';
import { useAction, useData } from '../inventory/ui';
import { rupees } from '../invoice/money';
import { billingApi, type SlabBase, type Stage } from './billingApi';
import { SlabCard } from './components/SlabCard';

type Draft = { id?: string; name: string; stage: Stage; basis: 'percent' | 'fixed'; value: string };
const DEFAULT: Draft[] = [
  { name: 'Advance', stage: 'advance', basis: 'percent', value: '10' }, { name: 'Main machines delivered', stage: 'high_side_delivery', basis: 'percent', value: '30' },
  { name: 'Installation', stage: 'installation', basis: 'percent', value: '40' }, { name: 'Testing', stage: 'testing_commissioning', basis: 'percent', value: '10' }, { name: 'Handover', stage: 'handover', basis: 'percent', value: '10' },
];
const BASE_LABEL: Record<SlabBase, string> = { contract_value: 'the full contract', high_side_value: 'main machines' };

// Payment terms: write them, approve, then bill each one; what is really delivered stays visible.
export function SlabsTab({ projectId, onInvoice }: { projectId: string; onInvoice: (id: string) => void }) {
  const fetcher = useCallback(async () => ({ plan: await billingApi.plan(projectId), position: await billingApi.position(projectId), boq: await projectApi.boq(projectId) }), [projectId]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => void reload());
  const [draft, setDraft] = useState<Draft[] | null>(null);
  const [highSide, setHighSide] = useState<string[] | null>(null);
  const [retention, setRetention] = useState('');
  const [base, setBase] = useState<SlabBase | null>(null);
  const [recovery, setRecovery] = useState('');
  const [reason, setReason] = useState('');
  const [changing, setChanging] = useState(false);
  const md = can(useAuth().user, PERMS.INVOICE_EDIT);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <ActivityIndicator />;
  const plan = data.plan;
  const rows = draft ?? (plan ? plan.milestones.map((m) => ({ id: m.id, name: m.name, stage: m.stage, basis: m.basis, value: String(m.basis === 'percent' ? m.percent : m.fixedAmount) })) : DEFAULT);
  const hs = highSide ?? plan?.highSideItemIds ?? data.boq.filter((i) => plan?.milestones.some((m) => m.linkedItemIds.includes(i.id))).map((i) => i.id);
  const slabBase = base ?? plan?.slabBase ?? 'contract_value';
  const approved = plan?.status === 'approved';
  // An approved plan changes only with the billing-edit right and a reason; a billed term keeps its % / amount (and
  // the base, once a % term is billed). The server enforces the same.
  const editable = !plan || plan.status === 'draft' || (approved && md && changing);
  const billedOf = (id?: string) => plan?.milestones.find((m) => m.id === id)?.billed ?? 0;
  const baseLocked = approved && Boolean(plan?.milestones.some((m) => m.basis === 'percent' && m.billed > 0));
  const save = () => run('save', async () => {
    await billingApi.savePlan(projectId, {
      retentionPct: parseNumber(retention) ?? plan?.retentionPct ?? 0, advanceRecoveryPct: parseNumber(recovery) ?? plan?.advanceRecoveryPct ?? 0, slabBase, highSideItemIds: hs, ...(approved ? { reason: reason.trim() } : {}),
      milestones: rows.map((r) => ({ id: r.id, name: r.name, stage: r.stage, basis: r.basis, percent: r.basis === 'percent' ? parseNumber(r.value) ?? 0 : 0, fixedAmount: r.basis === 'fixed' ? parseNumber(r.value) ?? 0 : 0, linkedItemIds: r.stage === 'high_side_delivery' ? hs : [] })),
    });
    setChanging(false); setDraft(null);
  });
  const pos = data.position;

  const setRow = (i: number, patch: Partial<Draft>) => setDraft(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <View style={styles.gap} testID="slabs-tab">
      {problem ? <ErrorBanner message={problem} testID="slab-problem" /> : null}
      <Panel title="Payment Terms" right={<StatusChip label={!plan ? 'Not Made Yet' : approved ? 'Approved' : 'Not Approved Yet'} tone={approved ? 'success' : 'warning'} />}
        footer={approved && md && !changing ? <Button title="Change Terms" variant="outline" onPress={() => setChanging(true)} style={styles.self} testID="slab-change" /> : undefined}>
        {plan ? <Text style={styles.muted} testID="slab-base-value">{pos.slabBase ? `Counted on ${BASE_LABEL[pos.slabBase]} ${rupees(pos.baseValue ?? 0)}. ` : ''}Main machines {rupees(pos.highSideValue)}.</Text> : null}
        {pos.remainingObligation ? <Text style={styles.warn} testID="slab-total-obligation">{rupees(pos.remainingObligation)} is billed but not yet delivered or fixed.</Text> : null}
        {editable ? (
          <>
            {baseLocked ? <Text style={styles.muted}>The % is counted on {BASE_LABEL[slabBase]}. It cannot change now, because one term is already billed.</Text> : <ChoiceChips label="Count % on" value={slabBase} onChange={(v) => setBase(v as SlabBase)} options={[{ value: 'contract_value', label: 'Full Contract' }, { value: 'high_side_value', label: 'Main Machines' }]} testID="slab-base" />}
            {rows.map((r, i) => {
              const locked = approved && billedOf(r.id) > 0;
              return (
                <View key={`${i}`} style={styles.row}>
                  <View style={styles.name}><TextField label="Term" value={r.name} onChangeText={(name) => setRow(i, { name })} testID={`slab-name-${i}`} /></View>
                  <View style={styles.value}><TextField label={r.basis === 'percent' ? 'Percent' : 'Amount'} value={r.value} editable={!locked} onChangeText={(value) => setRow(i, { value })} keyboardType="decimal-pad" testID={`slab-${i}`} /></View>
                  {locked ? <Text style={styles.muted}>Billed {rupees(billedOf(r.id))}</Text> : <Button title={r.basis === 'percent' ? 'Use Amount' : 'Use %'} variant="ghost" onPress={() => setRow(i, { basis: r.basis === 'percent' ? 'fixed' : 'percent' })} />}
                </View>
              );
            })}
            <FormGrid>
              <TextField label="Kept back %" value={retention || String(plan?.retentionPct ?? '')} onChangeText={setRetention} keyboardType="decimal-pad" testID="slab-retention" />
              <TextField label="Advance cut from each bill %" value={recovery || String(plan?.advanceRecoveryPct ?? '')} onChangeText={setRecovery} keyboardType="decimal-pad" testID="slab-recovery" />
              {approved ? <WideField><TextField label="Reason for change" value={reason} onChangeText={setReason} testID="slab-reason" /></WideField> : null}
            </FormGrid>
            <Text style={styles.text}>Main machines, billed by these terms. Other items are billed by measurement.</Text>
            <View style={styles.row}>
              {data.boq.map((i) => {
                const on = hs.includes(i.id);
                return <Pressable key={i.id} accessibilityRole="checkbox" aria-checked={on} accessibilityState={{ checked: on }} onPress={() => setHighSide(on ? hs.filter((x) => x !== i.id) : [...hs, i.id])} style={[styles.pick, on && styles.on]} testID={`hs-${i.serialNo}`}><Text style={styles.text}>{on ? '✓ ' : ''}{i.serialNo} {i.description}</Text></Pressable>;
              })}
            </View>
            <View style={styles.row}>
              <Button title="Save Terms" variant="outline" onPress={save} loading={busy === 'save'} testID="slab-save" />
              {plan && !approved ? <Button title="Approve Terms" variant="outline" icon="check" onPress={() => run('approve', () => billingApi.approvePlan(projectId))} testID="slab-approve" /> : null}
              {changing ? <Button title="Do Not Change" variant="ghost" onPress={() => { setChanging(false); setDraft(null); }} /> : null}
            </View>
          </>
        ) : null}
      </Panel>
      {pos.milestones.map((m) => <SlabCard key={m.id} projectId={projectId} m={m} approved={plan?.status === 'approved'} busy={busy} run={run} onInvoice={onInvoice} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 },
  name: { flexGrow: 1, flexBasis: 180 },
  value: { width: 120 },
  self: { alignSelf: 'flex-start' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  warn: { fontSize: 14, lineHeight: 19, color: '#8A3F0C' },
  pick: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface },
  on: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
});
