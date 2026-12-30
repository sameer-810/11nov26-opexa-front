import { useState } from 'react';
import { formatNumber, parseNumber, todayLocal } from '../../shared/format';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { Dialog } from '../../shared/ui/Dialog';
import { FormGrid, Panel } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { TextField } from '../../shared/ui/TextField';
import { DateBox, QtyBox, rupees } from '../inventory/blocks';
import { useAction } from '../inventory/ui';
import type { PickedFile } from '../requisition/api/requisitionApi';
import { AttachmentPicker } from '../requisition/components/Attachments';
import { PAY_MODE, subcontractApi, type CertificateDetail, type Payment, type WoLine, type WorkOrder } from './subcontractApi';
import { useIsOwner } from '../../shared/useIsOwner';

type FormProps = { onClose: () => void; onDone: () => void };
const text = (v: string) => v.trim() || undefined;

// What the contractor fixed on a day, to be checked by someone else.
export function WorkDoneForm({ order, onClose, onDone }: FormProps & { order: WorkOrder }) {
  const open = order.lines.filter((l) => l.enteredQty < l.qty);
  const [f, setF] = useState({ line: open[0]?.id ?? '', qty: '', date: todayLocal(), people: '', place: '', note: '' });
  const [photos, setPhotos] = useState<PickedFile[]>([]);
  const { busy, problem, run, setProblem } = useAction(() => undefined);
  const line = open.find((l) => l.id === f.line);
  const save = async () => {
    const qty = parseNumber(f.qty);
    if (!qty) return setProblem('Write how much is done');
    if (await run('work', async () => {
      const entry = await subcontractApi.addProgress({ workOrderId: order.id, lineId: f.line, date: f.date, qty, labourCount: parseNumber(f.people) ?? undefined, location: text(f.place), remarks: text(f.note) });
      for (const p of photos) await subcontractApi.addProgressPhoto(entry.id, p);
    })) onDone();
  };
  return (
    <Dialog title="Add Work Done" onClose={onClose} testID="wo-work" footer={<><Button title="Cancel" variant="outline" onPress={onClose} /><Button title="Save Work" onPress={save} loading={busy === 'work'} testID="wo-work-save" /></>}>
      {problem ? <ErrorBanner message={problem} testID="wo-work-problem" /> : null}
      {open.length > 1 ? <SelectField label="Work" options={open.map((l) => ({ value: l.id, label: l.description }))} value={f.line} onChange={(v) => setF({ ...f, line: v })} testID="wo-work-line" /> : null}
      <FormGrid>
        <TextField label={line ? `Done (${formatNumber(line.qty - line.enteredQty)} ${line.unit} Left)` : 'Done'} value={f.qty} onChangeText={(qty) => setF({ ...f, qty })} keyboardType="decimal-pad" testID="wo-work-qty" />
        <DateBox label="Date" value={f.date} onChange={(date) => setF({ ...f, date })} testID="wo-work-date" />
        <TextField label="Place" value={f.place} onChangeText={(place) => setF({ ...f, place })} placeholder="First Floor" testID="wo-work-place" />
        <TextField label="People At Work" value={f.people} onChangeText={(people) => setF({ ...f, people })} keyboardType="number-pad" testID="wo-work-people" />
      </FormGrid>
      <TextField label="Note (If Any)" value={f.note} onChangeText={(note) => setF({ ...f, note })} testID="wo-work-note" />
      <AttachmentPicker picked={photos} onPick={setPhotos} />
    </Dialog>
  );
}

// The next bill takes all checked work that is on no bill yet.
export function MakeBillForm({ orderId, name, onClose, onDone }: FormProps & { orderId: string; name: string }) {
  const [f, setF] = useState({ gst: '', tds: '', no: '', date: '', extra: '', amount: '' });
  const { busy, problem, run } = useAction(() => undefined);
  const save = async () => {
    const amount = parseNumber(f.amount);
    const extra = text(f.extra) && amount ? [{ description: f.extra.trim(), amount }] : undefined;
    if (await run('bill', () => subcontractApi.certify({ workOrderId: orderId, gstPct: parseNumber(f.gst) ?? undefined, tdsPct: parseNumber(f.tds) ?? undefined, invoiceNo: text(f.no), invoiceDate: text(f.date), extraLines: extra, allowNoWork: Boolean(extra) }))) onDone();
  };
  return (
    <Dialog title={`Make ${name}`} help="All checked work that is not billed yet goes on this bill." onClose={onClose} testID="certify-form" footer={<><Button title="Cancel" variant="outline" onPress={onClose} /><Button title="Make Bill" onPress={save} loading={busy === 'bill'} testID="certify-save" /></>}>
      {problem ? <ErrorBanner message={problem} testID="certify-problem" /> : null}
      <FormGrid>
        <TextField label="Contractor Bill Number" value={f.no} onChangeText={(no) => setF({ ...f, no })} testID="certify-inv" />
        <DateBox label="Bill Date" value={f.date} onChange={(date) => setF({ ...f, date })} testID="certify-invd" />
        <TextField label="GST %" value={f.gst} onChangeText={(gst) => setF({ ...f, gst })} keyboardType="decimal-pad" testID="certify-gst" />
        <TextField label="TDS %" value={f.tds} onChangeText={(tds) => setF({ ...f, tds })} keyboardType="decimal-pad" testID="certify-tds" />
        <TextField label="Fixed Amount For (If Any)" value={f.extra} onChangeText={(extra) => setF({ ...f, extra })} testID="certify-extra-desc" />
        <TextField label="Amount" value={f.amount} onChangeText={(v) => setF({ ...f, amount: v })} keyboardType="decimal-pad" testID="certify-extra-amount" />
      </FormGrid>
    </Dialog>
  );
}

export function PayForm({ bill, name, onClose, onDone }: FormProps & { bill: CertificateDetail; name: string }) {
  const [f, setF] = useState({ amount: String(bill.outstanding), reference: '', mode: 'bank' as Payment['mode'] });
  const { busy, problem, run, setProblem } = useAction(() => undefined);
  const save = async () => {
    const amount = parseNumber(f.amount);
    if (!amount || amount <= 0) return setProblem('Write the amount');
    if (await run('pay', () => subcontractApi.pay(bill.id, amount, text(f.reference), f.mode))) onDone();
  };
  return (
    <Dialog title={`Pay ${name}`} help={`${rupees(bill.outstanding)} is left to pay.`} onClose={onClose} testID="cert-payform" footer={<><Button title="Cancel" variant="outline" onPress={onClose} /><Button title="Save Payment" onPress={save} loading={busy === 'pay'} testID="cert-pay-save" /></>}>
      {problem ? <ErrorBanner message={problem} testID="cert-pay-problem" /> : null}
      <ChoiceChips label="Paid By" options={(Object.keys(PAY_MODE) as Payment['mode'][]).map((m) => ({ value: m, label: PAY_MODE[m] }))} value={f.mode} onChange={(v) => setF({ ...f, mode: v as Payment['mode'] })} testID="cert-pay-mode" />
      <TextField label="Amount" value={f.amount} onChangeText={(amount) => setF({ ...f, amount })} keyboardType="decimal-pad" testID="cert-pay-amount" />
      <TextField label="Payment Or Cheque Number" value={f.reference} onChangeText={(reference) => setF({ ...f, reference })} testID="cert-pay-ref" />
    </Dialog>
  );
}

// While the price is being agreed: new rates with the reason, saved as a round or sent for approval.
export function PriceForm({ order, onDone }: { order: WorkOrder; onDone: () => void }) {
  const owner = useIsOwner();
  const [rates, setRates] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const { busy, problem, run, setProblem } = useAction(onDone);
  const save = async (stage: 'negotiated' | 'final') => {
    if (reason.trim().length < 3) return setProblem('Write what was agreed');
    if (await run(stage, () => subcontractApi.negotiate(order.id, { stage, reason: reason.trim(), lines: order.lines.map((l) => ({ lineId: l.id, rate: parseNumber(rates[l.id] ?? '') ?? l.rate })) }))) { setRates({}); setReason(''); }
  };
  const columns: Column<WoLine>[] = [
    { key: 'work', label: 'Work', width: 240, render: (l) => l.description },
    { key: 'first', label: 'First Price', width: 110, align: 'right', render: (l) => (l.quotedRate == null ? '' : rupees(l.quotedRate)) },
    { key: 'rate', label: 'Rate Now', width: 110, align: 'right', render: (l) => <QtyBox label={`Rate, ${l.description}`} value={rates[l.id] ?? String(l.rate)} onChangeText={(v) => setRates({ ...rates, [l.id]: v })} testID={`wo-neg-rate-${l.serialNo}`} /> },
  ];
  return (
    <Panel title="Agree The Price" testID="wo-negotiate" footer={<><Button title="Save, Still Talking" variant="outline" onPress={() => save('negotiated')} loading={busy === 'negotiated'} testID="wo-neg-save" /><Button title={owner ? 'Approve' : 'Send For Approval'} onPress={() => save('final')} loading={busy === 'final'} testID="wo-neg-final" /></>}>
      {problem ? <ErrorBanner message={problem} testID="wo-neg-problem" /> : null}
      <DataTable columns={columns} rows={order.lines} keyOf={(l) => l.id} testID="wo-neg-lines" />
      <TextField label="What Was Agreed" value={reason} onChangeText={setReason} testID="wo-neg-reason" />
    </Panel>
  );
}
