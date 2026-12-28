import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDate, parseNumber, todayLocal } from '../../../shared/format';
import { colors } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid, Lines } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { errText } from '../../inventory/ui';
import type { Project } from '../../project/types';
import { DateBox } from '../../team/components/DateBox';
import { PAY_TYPE_LABEL, payrollApi, type Employee, type PayType, rupees } from '../payrollApi';

type Props = { person: Employee; projects: Project[]; onClose: () => void; onSaved: (message: string) => void };
type Share = { projectId: string; pct: string };

// The pay of one person, and an advance given to them. A new pay keeps the older ones with their dates.
export function PayDialog({ person, projects, onClose, onSaved }: Props) {
  const p = person.profile;
  const [form, setForm] = useState({
    payType: (p?.payType ?? 'monthly') as PayType, rate: p ? String(p.rate) : '', otRatePerHour: String(p?.otRatePerHour ?? 0), fixedAllowance: String(p?.fixedAllowance ?? 0),
    employeeCode: p?.employeeCode ?? '', tallyLedger: p?.tallyLedger ?? '', effectiveFrom: p?.effectiveFrom ?? todayLocal(),
  });
  const [shares, setShares] = useState<Share[]>(p?.allocation.map((a) => ({ projectId: a.projectId, pct: String(a.pct) })) ?? []);
  const [adv, setAdv] = useState({ amount: '', date: todayLocal(), note: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const run = async (key: string, work: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try { await work(); onSaved(done); } catch (e) { setError(errText(e)); setBusy(''); }
  };
  const save = () => {
    setError('');
    const [rate, ot, allow] = [parseNumber(form.rate), parseNumber(form.otRatePerHour), parseNumber(form.fixedAllowance)];
    if (rate === null || rate < 0) return setError('Enter the pay');
    if (ot === null || allow === null) return setError('Enter 0 if there is no extra hour pay or allowance');
    const allocation = shares.filter((s) => s.projectId).map((s) => ({ projectId: s.projectId, pct: parseNumber(s.pct) ?? 0 }));
    if (allocation.some((a) => a.pct <= 0)) return setError('Enter how much of the pay goes to each project');
    if (allocation.reduce((t, a) => t + a.pct, 0) > 100) return setError('The projects add up to more than 100');
    return void run('save', () => payrollApi.setProfile(person.user.id, { payType: form.payType, rate, otRatePerHour: ot, fixedAllowance: allow, employeeCode: form.employeeCode.trim() || undefined, tallyLedger: form.tallyLedger.trim() || undefined, effectiveFrom: form.effectiveFrom || undefined, allocation }), `Pay of ${person.user.name} saved.`);
  };
  const giveAdvance = () => {
    setError('');
    const amount = parseNumber(adv.amount);
    if (!amount || amount <= 0) return setError('Enter the advance amount');
    return void run('adv', () => payrollApi.addAdvance({ userId: person.user.id, amount, date: adv.date, note: adv.note.trim() || undefined }), `Advance of ${rupees(amount)} saved. It is cut from the next pay.`);
  };

  return (
    <Dialog title={`Pay Of ${person.user.name}`} width={640} onClose={onClose} testID="pp-edit"
      footer={<><Button title="Cancel" variant="outline" onPress={onClose} /><Button title="Save Pay" onPress={save} loading={busy === 'save'} testID="pp-save" /></>}>
      {error ? <ErrorBanner message={error} testID="pp-error" /> : null}
      <FormGrid>
        <SelectField label="Paid By" value={form.payType} onChange={set('payType')} options={(Object.keys(PAY_TYPE_LABEL) as PayType[]).map((t) => ({ value: t, label: PAY_TYPE_LABEL[t].replace('Pay per', 'The') }))} testID="pp-type" />
        <TextField label={`${PAY_TYPE_LABEL[form.payType]} (₹)`} value={form.rate} onChangeText={set('rate')} inputMode="decimal" testID="pp-rate" />
        <TextField label="Extra Hour (₹)" value={form.otRatePerHour} onChangeText={set('otRatePerHour')} inputMode="decimal" testID="pp-ot" />
        <TextField label="Allowance In A Month (₹)" value={form.fixedAllowance} onChangeText={set('fixedAllowance')} inputMode="decimal" testID="pp-allow" />
        <DateBox label="From" value={form.effectiveFrom} onChange={set('effectiveFrom')} testID="pp-effective" />
        <TextField label="Employee Number" value={form.employeeCode} onChangeText={set('employeeCode')} testID="pp-code" />
        <TextField label="Name In Tally" value={form.tallyLedger} onChangeText={set('tallyLedger')} placeholder={person.user.name} testID="pp-ledger" />
      </FormGrid>
      <Text style={styles.heading}>Which Projects Pay This</Text>
      {shares.length ? null : <Text style={styles.muted}>By attendance: each project pays for the days worked there.</Text>}
      {shares.map((s, i) => (
        <FormGrid key={i}>
          <SelectField label="Project" value={s.projectId} onChange={(v) => setShares(shares.map((x, n) => (n === i ? { ...x, projectId: v } : x)))} placeholder="Choose" options={projects.map((x) => ({ value: x.id, label: x.name }))} testID={`pp-share-project-${i}`} />
          <View style={styles.row}>
            <View style={styles.grow}><TextField label="Out Of 100" value={s.pct} onChangeText={(v) => setShares(shares.map((x, n) => (n === i ? { ...x, pct: v } : x)))} inputMode="decimal" testID={`pp-share-pct-${i}`} /></View>
            <Button title="Remove" variant="outline" onPress={() => setShares(shares.filter((_, n) => n !== i))} testID={`pp-share-remove-${i}`} />
          </View>
        </FormGrid>
      ))}
      <Button title="Add Project" icon="plus" variant="outline" onPress={() => setShares([...shares, { projectId: '', pct: '' }])} style={styles.self} testID="pp-share-add" />
      {p?.history.length ? (
        <View testID="pp-history">
          <Text style={styles.heading}>Pay Before</Text>
          <Lines items={[...p.history].reverse().map((h) => ({ label: `From ${formatDate(h.effectiveFrom)}`, sub: [h.otRatePerHour ? `extra hour ${rupees(h.otRatePerHour)}` : '', h.fixedAllowance ? `allowance ${rupees(h.fixedAllowance)}` : ''].filter(Boolean).join(', '), value: `${rupees(h.rate)}, ${PAY_TYPE_LABEL[h.payType].toLowerCase().replace('pay ', '')}` }))} />
        </View>
      ) : null}
      <Text style={styles.heading}>Give An Advance</Text>
      <FormGrid columns={3}>
        <TextField label="Amount (₹)" value={adv.amount} onChangeText={(v) => setAdv({ ...adv, amount: v })} inputMode="decimal" testID="pp-adv-amount" />
        <DateBox label="Date" value={adv.date} onChange={(v) => setAdv({ ...adv, date: v })} testID="pp-adv-date" />
        <TextField label="Note" value={adv.note} onChangeText={(v) => setAdv({ ...adv, note: v })} testID="pp-adv-note" />
      </FormGrid>
      <Button title="Save Advance" variant="outline" onPress={giveAdvance} loading={busy === 'adv'} style={styles.self} testID="pp-adv-save" />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 16, fontWeight: '600', color: colors.text, marginTop: 6 },
  muted: { fontSize: 14, color: colors.textMuted },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  grow: { flex: 1 },
  self: { alignSelf: 'flex-start' },
});
