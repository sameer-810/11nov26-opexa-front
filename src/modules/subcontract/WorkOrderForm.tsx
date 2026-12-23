import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { parseNumber } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { TextField } from '../../shared/ui/TextField';
import { UnitField } from '../../shared/ui/UnitField';
import { projectApi } from '../project/api/projectApi';
import type { BoqItem } from '../project/types';
import { s } from '../inventory/ui';
import { STAGE_LABEL, subcontractApi, type Agreement, type WoLineIn, type WoStage } from './subcontractApi';

// Work order under an agreement: pick BOQ lines of that project and enter the agreed quantity and rate.
export function WorkOrderForm({ agreements, onSave, busy }: { agreements: Agreement[]; onSave: (fn: () => Promise<unknown>) => void; busy: boolean }) {
  const [agreementId, setAgreementId] = useState('');
  const [boq, setBoq] = useState<BoqItem[]>([]);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [stage, setStage] = useState<WoStage>('quotation'); // P4: starts as the subcontractor's quotation unless already agreed
  const [free, setFree] = useState({ description: '', unit: '', qty: '', rate: '' });
  const agreement = agreements.find((a) => a.id === agreementId);
  useEffect(() => { if (agreement) projectApi.boq(agreement.projectId).then(setBoq).catch(() => setBoq([])); }, [agreement]);
  const set = (k: string) => (v: string) => setVals((x) => ({ ...x, [k]: v }));
  const save = () => onSave(async () => {
    const lines: WoLineIn[] = boq.map((i) => ({ workOrderItemId: i.id, qty: parseNumber(vals[`q-${i.id}`] ?? '') ?? 0, rate: parseNumber(vals[`r-${i.id}`] ?? '') ?? 0 })).filter((l) => l.qty > 0);
    const fq = parseNumber(free.qty);
    if (free.description.trim() && fq) lines.push({ description: free.description.trim(), unit: free.unit.trim() || 'Lot', qty: fq, rate: parseNumber(free.rate) ?? 0 });
    await subcontractApi.createWorkOrder({ agreementId, stage, terms: vals.terms?.trim() || undefined, lines });
    setVals({}); setFree({ description: '', unit: '', qty: '', rate: '' });
  });
  return (
    <View style={s.form} testID="wo-form">
      <Text style={s.title}>New work order</Text>
      <ChoiceChips label="Agreement" options={agreements.filter((a) => a.status === 'active').map((a) => ({ value: a.id, label: `${a.number} ${a.title}` }))} value={agreementId} onChange={setAgreementId} testID="wo-agreement" />
      {boq.map((i) => (
        <View key={i.id} style={s.row}>
          <Text style={[s.muted, s.cell]}>S.No {i.serialNo} {i.description} ({i.quantity} {i.unit})</Text>
          <TextField label="Qty" value={vals[`q-${i.id}`] ?? ''} onChangeText={set(`q-${i.id}`)} keyboardType="decimal-pad" testID={`wo-qty-${i.serialNo}`} />
          <TextField label="Rate ₹" value={vals[`r-${i.id}`] ?? ''} onChangeText={set(`r-${i.id}`)} keyboardType="decimal-pad" testID={`wo-rate-${i.serialNo}`} />
        </View>
      ))}
      {agreementId ? (
        <>
          <View style={s.row}>
            <View style={s.cell}><TextField label="Free-text line (work with no BOQ item)" value={free.description} onChangeText={(v) => setFree({ ...free, description: v })} testID="wo-free-desc" /></View>
            <UnitField label="Unit" value={free.unit} onChangeText={(v) => setFree({ ...free, unit: v })} testID="wo-free-unit" />
            <TextField label="Qty" value={free.qty} onChangeText={(v) => setFree({ ...free, qty: v })} keyboardType="decimal-pad" testID="wo-free-qty" />
            <TextField label="Rate ₹" value={free.rate} onChangeText={(v) => setFree({ ...free, rate: v })} keyboardType="decimal-pad" testID="wo-free-rate" />
          </View>
          <TextField label="Terms and conditions (optional)" value={vals.terms ?? ''} onChangeText={set('terms')} testID="wo-terms" />
          <ChoiceChips label="Stage" options={(Object.keys(STAGE_LABEL) as WoStage[]).map((v) => ({ value: v, label: v === 'final' ? 'Final (send for approval)' : STAGE_LABEL[v] }))} value={stage} onChange={(v) => setStage(v as WoStage)} testID="wo-stage" />
          <Button title={stage === 'final' ? 'Create work order' : `Save ${STAGE_LABEL[stage].toLowerCase()}`} onPress={save} loading={busy} testID="wo-create" />
        </>
      ) : null}
    </View>
  );
}
