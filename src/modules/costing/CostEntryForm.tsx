import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { formatMoney, parseNumber, todayLocal } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../shared/ui/Banner';
import { TextField } from '../../shared/ui/TextField';
import { UnitField } from '../../shared/ui/UnitField';
import { AttachmentList, AttachmentPicker } from '../requisition/components/Attachments';
import type { PickedFile } from '../requisition/api/requisitionApi';
import { errText, s } from '../inventory/ui';
import { LEDGER_CATEGORY, ledgerApi, type CostEntry, type CostEntryInput, type LedgerCategory } from './costingApi';

type Props = { projectId: string; entryId: string | null; onDone: () => void; onCancel: () => void };
const blank = { date: todayLocal(), serialNo: '', description: '', category: 'other' as LedgerCategory, qty: '', unit: '', rate: '', amount: '', billNo: '', note: '' };

// P3: a manual cost row (new, or a draft / submitted one being corrected). Amount = qty x rate when both are given.
export function CostEntryForm({ projectId, entryId, onDone, onCancel }: Props) {
  const [f, setF] = useState(blank);
  const [entry, setEntry] = useState<CostEntry | null>(null);
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!entryId) { setEntry(null); setF(blank); return; }
    ledgerApi.entry(projectId, entryId).then((e) => { setEntry(e); setF({ date: e.date, serialNo: e.serialNo ?? '', description: e.description, category: e.category, qty: e.qty != null ? String(e.qty) : '', unit: e.unit ?? '', rate: e.rate != null ? String(e.rate) : '', amount: e.qty != null && e.rate != null ? '' : String(e.amount), billNo: e.billNo ?? '', note: e.note ?? '' }); }).catch((e) => setError(errText(e)));
  }, [projectId, entryId]);
  const qty = parseNumber(f.qty); const rate = parseNumber(f.rate);
  const computed = qty && rate ? qty * rate : parseNumber(f.amount);
  const set = (k: keyof typeof blank) => (v: string) => setF({ ...f, [k]: v });
  const save = async () => {
    setError('');
    if (f.description.trim().length < 2) return setError('Describe the cost');
    if (!computed || computed <= 0) return setError('Enter the amount, or a quantity and rate');
    const body: CostEntryInput = { date: f.date, serialNo: f.serialNo.trim() || undefined, description: f.description.trim(), category: f.category, qty: qty || null, unit: f.unit.trim() || undefined, rate: rate || null, amount: qty && rate ? undefined : computed, billNo: f.billNo.trim() || undefined, note: f.note.trim() || undefined };
    setBusy(true);
    try {
      let e = entryId ? await ledgerApi.update(projectId, entryId, body) : await ledgerApi.create(projectId, body);
      for (const p of picked) e = await ledgerApi.addAttachment(projectId, e.id, p);
      onDone();
    } catch (err) { setError(errText(err)); }
    setBusy(false);
  };
  if (entryId && !entry && !error) return <ActivityIndicator />;
  return (
    <View style={s.form} testID="ce-form">
      <Text style={s.title}>{entry ? `${entry.number} · edit` : 'New cost row'}</Text>
      <ChoiceChips label="Category" value={f.category} onChange={(v) => setF({ ...f, category: v as LedgerCategory })} options={Object.entries(LEDGER_CATEGORY).map(([value, label]) => ({ value, label }))} testID="ce-cat" />
      <View style={s.row}>
        <View style={s.cell}><TextField label="Date (YYYY-MM-DD)" value={f.date} onChangeText={set('date')} testID="ce-date" /></View>
        <View style={s.cell}><TextField label="BOQ S.No (optional)" value={f.serialNo} onChangeText={set('serialNo')} testID="ce-sr" /></View>
        <View style={s.cell}><TextField label="Bill no." value={f.billNo} onChangeText={set('billNo')} testID="ce-bill" /></View>
      </View>
      <TextField label="Description" value={f.description} onChangeText={set('description')} testID="ce-desc" />
      <View style={s.row}>
        <View style={s.cell}><TextField label="Qty" value={f.qty} onChangeText={set('qty')} testID="ce-qty" /></View>
        <View style={s.cell}><UnitField label="Unit" value={f.unit} onChangeText={set('unit')} testID="ce-unit" /></View>
        <View style={s.cell}><TextField label="Rate ₹" value={f.rate} onChangeText={set('rate')} testID="ce-rate" /></View>
        <View style={s.cell}><TextField label="Amount ₹ (if no qty x rate)" value={f.amount} onChangeText={set('amount')} editable={!(qty && rate)} testID="ce-amount" /></View>
      </View>
      <Text style={s.muted} testID="ce-total">Total: {formatMoney(computed || 0)}</Text>
      <TextField label="Note" value={f.note} onChangeText={set('note')} testID="ce-note" />
      <AttachmentPicker picked={picked} onPick={setPicked} existing={entry?.attachments ?? []} />
      {entry?.attachments.length ? <AttachmentList items={entry.attachments} onError={setError} fetchFile={(a) => ledgerApi.attachment(projectId, entry.id, a.id)} /> : null}
      {error ? <ErrorBanner message={error} /> : null}
      <View style={s.row}>
        <Button title={entry ? 'Save changes' : 'Save as draft'} onPress={save} loading={busy} testID="ce-save" />
        <Button title="Cancel" variant="ghost" onPress={onCancel} />
      </View>
    </View>
  );
}
