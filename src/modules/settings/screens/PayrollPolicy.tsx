import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { parseNumber } from '../../../shared/format';
import { s } from '../../inventory/ui';
import { ALLOCATION_LABELS, settingsApi, type AllocationMethod, type CompanySettings, type PayHead } from '../settingsApi';

type Props = { data: CompanySettings; busy: string; run: (key: string, fn: () => Promise<unknown>) => Promise<boolean>; setProblem: (m: string) => void };
const METHODS = (Object.keys(ALLOCATION_LABELS) as AllocationMethod[]).map((value) => ({ value, label: ALLOCATION_LABELS[value] }));

// Payroll policy: earning/deduction heads (used by payroll runs) and how a salary is shared across projects in costing.
export function PayrollPolicy({ data, busy, run, setProblem }: Props) {
  const [heads, setHeads] = useState<PayHead[]>(data.payroll.heads);
  const [method, setMethod] = useState<AllocationMethod>(data.payroll.allocationMethod);
  const [draft, setDraft] = useState({ code: '', name: '', kind: 'earning' as PayHead['kind'], calc: 'fixed' as PayHead['calc'], value: '' });
  useEffect(() => { setHeads(data.payroll.heads); setMethod(data.payroll.allocationMethod); }, [data]);

  const addHead = () => {
    const value = parseNumber(draft.value);
    const code = draft.code.trim().toUpperCase();
    if (code.length < 1 || draft.name.trim().length < 1) return setProblem('Head needs a code and a name');
    if (value == null || value < 0) return setProblem('Head value must be 0 or more');
    if (heads.some((h) => h.code === code)) return setProblem(`Head ${code} already exists`);
    setHeads((h) => [...h, { code, name: draft.name.trim(), kind: draft.kind, calc: draft.calc, value }]);
    setDraft({ code: '', name: '', kind: 'earning', calc: 'fixed', value: '' });
    return undefined;
  };
  const describe = (h: PayHead) => (h.calc === 'fixed' ? `₹${h.value} fixed` : `${h.value}% of basic`);
  return (
    <View style={s.card} testID="settings-payroll">
      <Text style={s.title}>Payroll policy</Text>
      {heads.length === 0 ? <Text style={s.muted}>No earning or deduction heads yet. Basic pay and the fixed allowance on each person still apply.</Text> : null}
      {heads.map((h) => (
        <View key={h.code} style={s.row} testID={`head-${h.code}`}>
          <Text style={s.title}>{h.code}</Text><Text style={s.muted}>{h.name}</Text>
          <StatusChip label={h.kind === 'earning' ? 'Earning' : 'Deduction'} tone={h.kind === 'earning' ? 'success' : 'warning'} />
          <Text style={s.muted}>{describe(h)}</Text>
          <Button title="Remove" variant="ghost" onPress={() => setHeads((x) => x.filter((y) => y.code !== h.code))} />
        </View>
      ))}
      <View style={s.row}>
        <View style={s.cell}><TextField label="Code" value={draft.code} onChangeText={(v) => setDraft((d) => ({ ...d, code: v }))} maxLength={12} autoCapitalize="characters" testID="head-code" /></View>
        <View style={s.cell}><TextField label="Name" value={draft.name} onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))} maxLength={60} testID="head-name" /></View>
        <View style={s.cell}><TextField label={draft.calc === 'fixed' ? 'Amount (₹)' : 'Percent of basic'} value={draft.value} onChangeText={(v) => setDraft((d) => ({ ...d, value: v }))} keyboardType="decimal-pad" testID="head-value" /></View>
      </View>
      <View style={s.row}>
        <ChoiceChips label="Type" value={draft.kind} onChange={(v) => setDraft((d) => ({ ...d, kind: v as PayHead['kind'] }))} options={[{ value: 'earning', label: 'Earning' }, { value: 'deduction', label: 'Deduction' }]} />
        <ChoiceChips label="Calculated" value={draft.calc} onChange={(v) => setDraft((d) => ({ ...d, calc: v as PayHead['calc'] }))} options={[{ value: 'fixed', label: 'Fixed amount' }, { value: 'percentOfBasic', label: '% of basic' }]} />
        <Button title="Add head" variant="outline" onPress={addHead} testID="head-add" />
      </View>
      <ChoiceChips label="Salary shared across projects" value={method} onChange={(v) => setMethod(v as AllocationMethod)} options={METHODS} testID="allocation-method" />
      <Button title="Save payroll policy" onPress={() => void run('payroll-policy', () => settingsApi.update({ payroll: { heads, allocationMethod: method } }))} loading={busy === 'payroll-policy'} testID="save-payroll" style={s.self} />
    </View>
  );
}
