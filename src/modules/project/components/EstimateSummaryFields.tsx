import { StyleSheet, Text } from 'react-native';
import { formatMoney, parseNumber } from '../../../shared/format';
import { TextField } from '../../../shared/ui/TextField';
import { FormGrid, Panel } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { LUMP_CATS, type LumpCat, type LumpSum } from '../../projectFinance/projectFinanceApi';

export type EstimateDraft = { contractValue: string } & Record<LumpCat, string>;
export const emptyEstimate: EstimateDraft = { contractValue: '', material: '', installation: '', subcontract: '', labour: '', transport: '', other: '' };
const LABEL: Record<LumpCat, string> = { material: 'Material', installation: 'Installation', subcontract: 'Contractor', labour: 'Labour', transport: 'Transport', other: 'Other' };

// What the create form sends: nothing when the estimate is left empty (it stays optional).
export function estimateBody(d: EstimateDraft): { contractValue?: number; estimateLumpSum?: Partial<LumpSum> } {
  const lump = Object.fromEntries(LUMP_CATS.filter((c) => d[c].trim()).map((c) => [c, parseNumber(d[c]) ?? 0])) as Partial<LumpSum>;
  const contractValue = parseNumber(d.contractValue);
  return { ...(contractValue !== null ? { contractValue } : {}), ...(Object.keys(lump).length ? { estimateLumpSum: lump } : {}) };
}

// Q22: optional estimate summary on project create; refined per BOQ line later on the Estimate screen.
export function EstimateSummaryFields({ value, onChange }: { value: EstimateDraft; onChange: (v: EstimateDraft) => void }) {
  const cost = LUMP_CATS.reduce((s, c) => s + (parseNumber(value[c]) ?? 0), 0);
  const revenue = parseNumber(value.contractValue) ?? 0;
  const profit = revenue - cost;
  return (
    <Panel title="Planned Cost (Optional)" note="A first guess of the cost. You can correct it item by item after the BOQ is added." testID="pf-estimate-summary">
      <FormGrid columns={4}>
        <TextField label="Contract Value (₹)" value={value.contractValue} onChangeText={(t) => onChange({ ...value, contractValue: t })} keyboardType="decimal-pad" testID="pf-est-contract" />
        {LUMP_CATS.map((c) => <TextField key={c} label={`${LABEL[c]} (₹)`} value={value[c]} onChangeText={(t) => onChange({ ...value, [c]: t })} keyboardType="decimal-pad" testID={`pf-est-${c}`} />)}
      </FormGrid>
      <Text style={[styles.text, profit < 0 && styles.bad]} testID="pf-est-result">
        Total cost {formatMoney(cost)}, contract {formatMoney(revenue)}, profit {formatMoney(profit)}{revenue ? ` (${Math.round((profit / revenue) * 1000) / 10}%)` : ''}
      </Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 15, color: colors.text, fontWeight: '600' },
  bad: { color: colors.danger },
});
