import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { FormGrid, List } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { parseNumber } from '../../../shared/format';
import { s } from '../../inventory/ui';
import { ALLOCATION_LABELS, settingsApi, type AllocationMethod, type CompanySettings, type PayHead } from '../settingsApi';

type Props = { data: CompanySettings; busy: string; run: (key: string, fn: () => Promise<unknown>) => Promise<boolean>; setProblem: (m: string) => void };
const METHODS = (Object.keys(ALLOCATION_LABELS) as AllocationMethod[]).map((value) => ({ value, label: ALLOCATION_LABELS[value] }));

// Fixed earnings and cuts used in every payroll month, and how the pay is shared between the projects.
export function PayrollPolicy({ data, busy, run, setProblem }: Props) {
  const [heads, setHeads] = useState<PayHead[]>(data.payroll.heads);
  const [method, setMethod] = useState<AllocationMethod>(data.payroll.allocationMethod);
  const [draft, setDraft] = useState({ code: '', name: '', kind: 'earning' as PayHead['kind'], calc: 'fixed' as PayHead['calc'], value: '' });
  useEffect(() => { setHeads(data.payroll.heads); setMethod(data.payroll.allocationMethod); }, [data]);

  const addHead = () => {
    const value = parseNumber(draft.value);
    const code = draft.code.trim().toUpperCase();
    if (code.length < 1 || draft.name.trim().length < 1) return setProblem('Enter the name and the short name');
    if (value == null || value < 0) return setProblem('Enter an amount of 0 or more');
    if (heads.some((h) => h.code === code)) return setProblem(`${code} is already there`);
    setHeads((h) => [...h, { code, name: draft.name.trim(), kind: draft.kind, calc: draft.calc, value }]);
    setDraft({ code: '', name: '', kind: 'earning', calc: 'fixed', value: '' });
    return undefined;
  };
  const describe = (h: PayHead) => (h.calc === 'fixed' ? `₹${h.value} each month` : `${h.value} of every 100 of the month pay`);
  const pick = (k: 'kind' | 'calc') => (v: string) => setDraft((d) => ({ ...d, [k]: v }));
  return (
    <View style={s.list} testID="settings-payroll">
      <List title="Fixed Earnings And Cuts" empty="None yet. The month pay and the allowance of each person still count." items={heads.map((h) => ({
        key: h.code, title: h.name, sub: `${h.code}, ${h.kind === 'earning' ? 'added' : 'cut'}, ${describe(h)}`, testID: `head-${h.code}`,
        right: <Button title="Remove" variant="outline" onPress={() => setHeads((x) => x.filter((y) => y.code !== h.code))} />,
      }))} />
      <FormGrid>
        <TextField label="Name" value={draft.name} onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))} maxLength={60} testID="head-name" />
        <TextField label="Short Name" value={draft.code} onChangeText={(v) => setDraft((d) => ({ ...d, code: v }))} maxLength={12} autoCapitalize="characters" testID="head-code" />
        <SelectField label="Type" value={draft.kind} onChange={pick('kind')} options={[{ value: 'earning', label: 'Added To The Pay' }, { value: 'deduction', label: 'Cut From The Pay' }]} testID="head-kind" />
        <SelectField label="Worked Out As" value={draft.calc} onChange={pick('calc')} options={[{ value: 'fixed', label: 'Same Amount Each Month' }, { value: 'percentOfBasic', label: 'Part Of The Month Pay' }]} testID="head-calc" />
        <TextField label={draft.calc === 'fixed' ? 'Amount (₹)' : 'Out Of 100'} value={draft.value} onChangeText={(v) => setDraft((d) => ({ ...d, value: v }))} inputMode="decimal" testID="head-value" />
      </FormGrid>
      <Button title="Add" icon="plus" variant="outline" onPress={addHead} style={s.self} testID="head-add" />
      <SelectField label="How The Pay Is Shared Between Projects" value={method} onChange={(v) => setMethod(v as AllocationMethod)} options={METHODS} testID="allocation-method" />
      <Button title="Save Payroll Rules" onPress={() => void run('payroll-policy', () => settingsApi.update({ payroll: { heads, allocationMethod: method } }))} loading={busy === 'payroll-policy'} testID="save-payroll" style={s.self} />
    </View>
  );
}
