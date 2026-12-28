import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { formatNumber, parseNumber, todayLocal } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { FormGrid, WideField } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { ErrorBanner } from '../../shared/ui/Banner';
import { TextField } from '../../shared/ui/TextField';
import { UnitField } from '../../shared/ui/UnitField';
import { AttachmentList, AttachmentPicker } from '../requisition/components/Attachments';
import type { PickedFile } from '../requisition/api/requisitionApi';
import { colors } from '../../shared/designSystem';
import { errText } from '../inventory/ui';
import { DateBox } from '../team/components/DateBox';
import { LEDGER_CATEGORY, ledgerApi, type CostEntry, type CostEntryInput, type LedgerCategory, rupees } from './costingApi';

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
  const footer = <><Button title="Cancel" variant="outline" onPress={onCancel} /><Button title={entry ? 'Save' : 'Save As Draft'} onPress={save} loading={busy} testID="ce-save" /></>;
  return (
    <Dialog title={entry ? `Change ${entry.number}` : 'Add A Cost Line'} help="A bill that has no other record in the app. It counts after it is approved." width={680} onClose={onCancel} footer={footer} testID="ce-form">
      {entryId && !entry && !error ? <ActivityIndicator /> : null}
      {error ? <ErrorBanner message={error} /> : null}
      <FormGrid>
        <WideField><TextField label="What Is It" value={f.description} onChangeText={set('description')} testID="ce-desc" /></WideField>
        <SelectField label="Type" value={f.category} onChange={set('category')} options={Object.entries(LEDGER_CATEGORY).map(([value, label]) => ({ value, label }))} testID="ce-cat" />
        <DateBox label="Date" value={f.date} onChange={set('date')} testID="ce-date" />
        <TextField label="Quantity" value={f.qty} onChangeText={set('qty')} inputMode="decimal" testID="ce-qty" />
        <UnitField label="Unit" value={f.unit} onChangeText={set('unit')} testID="ce-unit" />
        <TextField label="Rate (₹)" value={f.rate} onChangeText={set('rate')} inputMode="decimal" testID="ce-rate" />
        <TextField label="Amount (₹)" value={qty && rate ? formatNumber(qty * rate, 2) : f.amount} onChangeText={set('amount')} editable={!(qty && rate)} inputMode="decimal" testID="ce-amount" />
        <TextField label="BOQ Item Number, If Any" value={f.serialNo} onChangeText={set('serialNo')} testID="ce-sr" />
        <TextField label="Bill Number" value={f.billNo} onChangeText={set('billNo')} testID="ce-bill" />
        <WideField><TextField label="Note" value={f.note} onChangeText={set('note')} testID="ce-note" /></WideField>
      </FormGrid>
      <Text style={styles.total} testID="ce-total">Total {rupees(computed || 0)}</Text>
      <AttachmentPicker picked={picked} onPick={setPicked} existing={entry?.attachments ?? []} />
      {entry?.attachments.length ? <AttachmentList items={entry.attachments} onError={setError} fetchFile={(a) => ledgerApi.attachment(projectId, entry.id, a.id)} /> : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({ total: { fontSize: 16, fontWeight: '600', color: colors.text } });
