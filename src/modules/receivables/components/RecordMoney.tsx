import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { brandName, formatMoney, formatShortMoney, parseNumber, todayLocal } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DateField } from '../../invoice/components/DateField';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { errText } from '../../inventory/ui';
import { receiptsApi, type OpenInvoice } from '../receivablesApi';
import { Allocator, allocationsOf, oldestFirst, type Shares } from './Allocator';

const MODES = [['neft', 'Bank'], ['cheque', 'Cheque'], ['upi', 'UPI'], ['rtgs', 'RTGS'], ['cash', 'Cash'], ['other', 'Other']].map(([value, label]) => ({ value, label }));
const OLDEST = 'oldest', SHARE = 'share', ADVANCE = 'advance';
const blank = () => ({ date: todayLocal(), mode: 'neft', reference: '', amount: '', tds: '' });

type Props = {
  projects?: { id: string; name: string; clientName: string }[]; // choose the client here; left out when the bill is known
  projectId?: string;
  billId?: string;
  onSaved: () => void;
};

// Write down money a client has paid: how much, the TDS the client cut, and the bill it is for.
export function RecordMoney({ projects, projectId: startProject = '', billId = '', onSaved }: Props) {
  const [projectId, setProjectId] = useState(startProject);
  const [bills, setBills] = useState<OpenInvoice[]>([]);
  const [target, setTarget] = useState(billId || OLDEST);
  const [shares, setShares] = useState<Shares>({});
  const [f, setF] = useState(blank);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!projectId) { setBills([]); return undefined; }
    let live = true;
    receiptsApi.openInvoices({ projectId }).then((r) => { if (live) setBills(r); }).catch((e) => { if (live) setProblem(errText(e)); });
    return () => { live = false; };
  }, [projectId]);

  const gross = (parseNumber(f.amount) ?? 0) + (parseNumber(f.tds) ?? 0);
  const one = bills.find((b) => b.id === target);
  const parts = target === ADVANCE ? {} : target === SHARE ? shares : oldestFirst(one ? [one] : bills, gross);
  const used = allocationsOf(parts).reduce((t, a) => t + a.amount, 0);

  const save = async () => {
    setProblem('');
    if (!projectId) return setProblem('Choose the client');
    if (!(parseNumber(f.amount) ?? 0)) return setProblem('Write the amount received');
    if (used > gross + 0.005) return setProblem('The bills add up to more than the money received');
    setBusy(true);
    try {
      await receiptsApi.create({ projectId, date: f.date, mode: f.mode, reference: f.reference.trim() || undefined, amount: parseNumber(f.amount) ?? 0, tds: parseNumber(f.tds) ?? 0, allocations: allocationsOf(parts) });
      setF(blank());
      setShares({});
      onSaved();
    } catch (e) { setProblem(errText(e)); }
    setBusy(false);
  };

  return (
    <View style={styles.form} testID="rc-form">
      {projects ? <SelectField label="Client" value={projectId} onChange={(v) => { setProjectId(v); setTarget(OLDEST); setShares({}); }} placeholder="Choose the client" options={projects.map((p) => ({ value: p.id, label: brandName(p.clientName), hint: p.name }))} testID="rc-project" /> : null}
      <TextField label="Amount received" value={f.amount} onChangeText={set('amount')} keyboardType="decimal-pad" inputMode="decimal" testID="rc-amount" />
      <TextField label="TDS cut by client" value={f.tds} onChangeText={set('tds')} keyboardType="decimal-pad" inputMode="decimal" testID="rc-tds" />
      <DateField label="Date" value={f.date} onChange={set('date')} testID="rc-date" />
      <ChoiceChips label="Paid by" value={f.mode} onChange={set('mode')} options={MODES} testID="rc-mode" />
      {f.mode === 'cash' ? null : <TextField label="Payment number" value={f.reference} onChangeText={set('reference')} placeholder="Cheque number or bank number" testID="rc-reference" />}
      <SelectField label="For bill" value={target} onChange={setTarget} testID="rc-bill"
        options={[{ value: OLDEST, label: 'Oldest bill first' }, ...bills.map((b) => ({ value: b.id, label: `${b.number}, ${formatShortMoney(b.outstanding)} to come` })), ...(bills.length > 1 ? [{ value: SHARE, label: 'Share between bills' }] : []), { value: ADVANCE, label: 'No bill, keep as advance' }]} />
      {target === SHARE ? <Allocator bills={bills} shares={shares} onChange={setShares} /> : null}
      {gross > used + 0.005 && projectId ? <Text style={styles.note} testID="rc-split">{formatMoney(gross - used)} is kept as advance.</Text> : null}
      {problem ? <ErrorBanner message={problem} testID="rc-problem" /> : null}
      <Button title="Save" onPress={() => void save()} loading={busy} testID="rc-save" />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: 14 }, note: { fontSize: 14, lineHeight: 19, color: colors.textMuted } });
