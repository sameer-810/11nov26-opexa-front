import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { ErrorBanner } from '../../shared/ui/Banner';
import { formatDate, parseNumber, todayLocal } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { Dialog } from '../../shared/ui/Dialog';
import { ErrorState } from '../../shared/ui/ErrorState';
import { FormGrid, Lines, Panel, Two } from '../../shared/ui/page';
import { TextField } from '../../shared/ui/TextField';
import { useAction, useData } from '../inventory/ui';
import { DateField } from '../invoice/components/DateField';
import { rupees } from '../invoice/money';
import { billingApi, type Receivable } from './billingApi';

const COLS: Column<Receivable>[] = [
  { key: 'bill', label: 'Bill', width: 170, render: (r) => <Two title={r.number} sub={`${formatDate(r.invoiceDate)}, ${r.ageDays} days ago`} />, sort: (r) => r.invoiceDate },
  { key: 'total', label: 'Billed', width: 110, align: 'right', render: (r) => rupees(r.total) },
  { key: 'kept', label: 'Kept Back', width: 100, align: 'right', render: (r) => (r.retention ? rupees(r.retention) : 'None') },
  { key: 'received', label: 'Received', width: 120, align: 'right', render: (r) => <View style={{ alignItems: 'flex-end', flex: 1 }}><Two title={r.received ? rupees(r.received) : 'None'} sub={r.tds ? `TDS ${rupees(r.tds)}` : null} /></View> },
  { key: 'left', label: 'To Come', width: 110, align: 'right', render: (r) => rupees(r.outstanding), textStyle: () => ({ fontWeight: '600' }), total: (rs) => rupees(rs.reduce((n, r) => n + r.outstanding, 0)) },
];

// Money still to come on the bills of this project, and writing what the client paid on one of them.
export function MoneyToComeTab({ projectId }: { projectId: string }) {
  const { data, error, reload } = useData(useCallback(() => billingApi.receivables(projectId), [projectId]));
  const { busy, problem, run } = useAction(() => void reload());
  const [bill, setBill] = useState<Receivable | null>(null);
  const [paid, setPaid] = useState({ amount: '', tds: '', date: todayLocal() });
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <ActivityIndicator />;
  const open = (r: Receivable) => { setPaid({ amount: String(r.outstanding), tds: '', date: todayLocal() }); setBill(r); };
  const act = (r: Receivable) => <Button title="Record Money" variant="outline" onPress={() => open(r)} testID={`rcpt-${r.number}`} />;
  const save = async () => {
    if (bill && await run('pay', () => billingApi.receipt(bill.invoiceId, { amount: parseNumber(paid.amount) ?? 0, tds: parseNumber(paid.tds) ?? 0, date: paid.date }))) setBill(null);
  };
  return (
    <>
      <DataTable columns={[...COLS, { key: 'act', label: '', width: 160, noExport: true, render: act }]} rows={data.rows} keyOf={(r) => r.invoiceId} testID="recv-tab" empty="No money is to come on this project." footLabel="All Bills"
        phoneRow={(r) => ({ title: `${r.number}, ${rupees(r.outstanding)}`, sub: `${formatDate(r.invoiceDate)}, billed ${rupees(r.total)}`, extra: act(r) })} />
      {data.rows.length ? <Panel title="How Old Is It"><Lines items={data.byBucket.map((b) => ({ label: `${b.bucket} days`, value: rupees(b.amount) }))} /></Panel> : null}
      {bill ? (
        <Dialog title="Money Received" help={`For ${bill.number}, ${rupees(bill.outstanding)} to come`} onClose={() => setBill(null)} testID="rcpt-dialog"
          footer={<><Button title="Close" variant="outline" onPress={() => setBill(null)} /><Button title="Save" onPress={() => void save()} loading={busy === 'pay'} testID="rcpt-save" /></>}>
          <FormGrid>
            <TextField label="Amount received" value={paid.amount} onChangeText={(amount) => setPaid({ ...paid, amount })} keyboardType="decimal-pad" inputMode="decimal" testID="rcpt-amount" />
            <TextField label="TDS cut by client" value={paid.tds} onChangeText={(tds) => setPaid({ ...paid, tds })} keyboardType="decimal-pad" inputMode="decimal" testID="rcpt-tds" />
            <DateField label="Date" value={paid.date} onChange={(date) => setPaid({ ...paid, date })} testID="rcpt-date" />
          </FormGrid>
          {problem ? <ErrorBanner message={problem} /> : null}
        </Dialog>
      ) : null}
    </>
  );
}
