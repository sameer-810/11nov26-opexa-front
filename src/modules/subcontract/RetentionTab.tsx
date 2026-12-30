import { useCallback, useState } from 'react';
import { saveBlob } from '../../shared/download';
import { formatDate, parseNumber } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Lines, Panel, Row, Two } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { b, QtyBox, rupees } from '../inventory/blocks';
import { useAction, useData } from '../inventory/ui';
import { subcontractApi, type Agreement, type RegisterRow, type RetentionPosition, type RetentionRelease, type Subcontractor } from './subcontractApi';
import { billChip } from './words';
import { useIsOwner } from '../../shared/useIsOwner';

const ENTRY = { certificate: 'Bill', payment: 'Payment', retention_release: 'Kept money given back' } as const;
const formWidth = { width: '100%', maxWidth: 720 } as const;
const cash = (n: number) => (n ? rupees(n) : '');

// Money kept back from the bills: given back after the promised time (or earlier with a reason), and every bill and payment by date.
export function RetentionTab({ agreements, subs, pm, finance }: { agreements: Agreement[]; subs: Subcontractor[]; pm: boolean; finance: boolean }) {
  const owner = useIsOwner();
  const [subId, setSubId] = useState('');
  const { data, error, reload } = useData(useCallback(async () => ({ releases: await subcontractApi.releases(), register: await subcontractApi.register(subId) }), [subId]));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [asking, setAsking] = useState(false); // the form to give money back, on its own page
  const [agrId, setAgrId] = useState('');
  const [pos, setPos] = useState<RetentionPosition | null>(null);
  const [f, setF] = useState({ amount: '', basis: 'dlp_completed', reason: '', pay: {} as Record<string, string> });
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;
  const nameOf = (id: string) => subs.find((x) => x.id === id)?.name ?? '';
  const pick = (id: string) => { setAgrId(id); setPos(null); void run('pos', async () => setPos(await subcontractApi.retention(id))); };
  const excel = () => run('xlsx', async () => { if (!saveBlob(await subcontractApi.registerExcel(subId), 'contractor-payments.xlsx')) setProblem('Open this on the web to download the Excel file.'); });
  const release = async () => { if (await run('rel', () => subcontractApi.requestRelease({ agreementId: agrId, amount: parseNumber(f.amount) ?? 0, basis: f.basis === 'manual' ? 'manual' : 'dlp_completed', reason: f.reason || undefined }))) setAsking(false); };
  const { totals } = data.register;

  const given: Column<RetentionRelease>[] = [
    { key: 'number', label: 'Number', width: 110, render: (r) => r.number },
    { key: 'who', label: 'Contractor', width: 160, render: (r) => nameOf(r.subcontractorId) },
    { key: 'why', label: 'Why', width: 200, render: (r) => (r.basis === 'manual' ? `Early: ${r.reason}` : 'Promised time is over') },
    { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (r) => rupees(r.amount) },
    { key: 'paid', label: 'Paid', width: 110, align: 'right', render: (r) => rupees(r.paid) },
    { key: 'status', label: 'Status', width: 160, render: (r) => <StatusChip {...billChip({ status: r.status, paymentStatus: r.outstanding > 0 ? 'unpaid' : 'paid' })} /> },
    ...(finance ? [{ key: 'pay', label: 'Pay Now', width: 200, align: 'right', render: (r) => (r.outstanding > 0 ? (
      <Row><QtyBox label={`Amount to pay, ${r.number}`} value={f.pay[r.id] ?? ''} onChangeText={(t) => setF((x) => ({ ...x, pay: { ...x.pay, [r.id]: t } }))} testID={`rel-pay-${r.number}`} /><Button title="Pay" variant="outline" onPress={() => void run(`pay-${r.id}`, () => subcontractApi.payRelease(r.id, parseNumber(f.pay[r.id] ?? '') ?? 0))} testID={`rel-pay-save-${r.number}`} /></Row>
    ) : null) } as Column<RetentionRelease>] : []),
  ];
  const register: Column<RegisterRow>[] = [
    ...(subId ? [] : [{ key: 'who', label: 'Contractor', width: 150, render: (r) => r.subcontractor } as Column<RegisterRow>]),
    { key: 'entry', label: 'What', width: 170, render: (r) => <Two title={`${ENTRY[r.type]} ${r.reference}`} sub={formatDate(r.date)} /> },
    { key: 'gross', label: 'This Bill', width: 110, align: 'right', render: (r) => cash(r.gross) },
    { key: 'cuts', label: 'Cuts', width: 100, align: 'right', render: (r) => cash(r.deductions + r.advanceRecovery) },
    { key: 'kept', label: 'Kept Back', width: 100, align: 'right', render: (r) => cash(r.retention) },
    { key: 'payable', label: 'To Pay', width: 110, align: 'right', render: (r) => cash(r.payable), total: () => rupees(totals.payable) },
    { key: 'paid', label: 'Paid', width: 110, align: 'right', render: (r) => cash(r.paid), total: () => rupees(totals.paid) },
    { key: 'balance', label: 'Left', width: 110, align: 'right', render: (r) => rupees(r.balance), total: () => rupees(totals.balance) },
  ];
  const releases = <DataTable columns={given} rows={data.releases} keyOf={(r) => r.id} rowTestID={(r) => `rel-${r.number}`} empty="No kept money has been given back yet." testID="rel-list" />;
  if (asking) {
    return (
      <>
        {problem ? <ErrorBanner message={problem} testID="ret-problem" /> : null}
        <Panel title="Give Back Kept Money" style={formWidth}>
          <SelectField label="Contractor And Work" options={agreements.map((a) => ({ value: a.id, label: `${nameOf(a.subcontractorId)}, ${a.title}` }))} value={agrId} onChange={pick} testID="ret-agreement" />
          {pos ? <Lines testID="ret-position" items={[{ label: 'Kept back', value: rupees(pos.held) }, { label: 'Given back', value: rupees(pos.released) }, { label: 'Can be given', value: rupees(pos.available) }, { label: 'Keep until', value: pos.dlpEndsOn ? formatDate(pos.dlpEndsOn) : 'No date set' }]} /> : null}
          <ChoiceChips label="Why" options={[{ value: 'dlp_completed', label: 'Promised Time Is Over' }, { value: 'manual', label: 'Give Early' }]} value={f.basis} onChange={(basis) => setF({ ...f, basis })} testID="ret-basis" />
          <TextField label="Amount" value={f.amount} onChangeText={(amount) => setF({ ...f, amount })} keyboardType="decimal-pad" testID="ret-amount" />
          <TextField label={f.basis === 'manual' ? 'Reason' : 'Reason (If Any)'} value={f.reason} onChangeText={(reason) => setF({ ...f, reason })} testID="ret-reason" />
          <Button title={owner ? 'Approve' : 'Ask To Give Back'} loading={busy === 'rel'} testID="ret-save" onPress={() => void release()} style={b.self} />
          <Button title="Cancel" variant="ghost" onPress={() => { setProblem(''); setAsking(false); }} style={b.self} />
        </Panel>
      </>
    );
  }
  return (
    <>
      {problem ? <ErrorBanner message={problem} testID="ret-problem" /> : null}
      {pm ? <Button title="Give Back Kept Money" icon="plus" variant="outline" onPress={() => setAsking(true)} style={b.self} testID="ret-new" /> : null}
      {releases}
      <Panel title="Bills And Payments By Date" right={<Button title="Excel" icon="download" variant="outline" onPress={() => void excel()} loading={busy === 'xlsx'} testID="reg-excel" />}>
        <SelectField label="Contractor" options={[{ value: '', label: 'All Contractors' }, ...subs.map((x) => ({ value: x.id, label: x.name }))]} value={subId} onChange={setSubId} testID="reg-sub" />
      </Panel>
      <DataTable columns={register} rows={data.register.rows} keyOf={(r) => `${r.type}-${r.reference}-${r.date}-${r.paid}`} footLabel="Total" empty="No bills or payments yet." testID="reg-list" />
    </>
  );
}
