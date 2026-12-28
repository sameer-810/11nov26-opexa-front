import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { brandFile } from '../../shared/brand';
import { colors } from '../../shared/designSystem';
import { saveBlob } from '../../shared/download';
import { brandName, formatDate } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorState } from '../../shared/ui/ErrorState';
import { FormGrid, Lines, Panel, Row, Split, Tabs, Two } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { useAction, useData } from '../inventory/ui';
import { Fill } from '../invoice/components/Fill';
import { DateField } from '../invoice/components/DateField';
import { rupees } from '../invoice/money';
import { projectApi } from '../project/api/projectApi';
import { receiptsApi, type Ledger, type LedgerRow, type Reconciliation, type ReconRow } from './receivablesApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ClientLedger'>;

const money = <T,>(key: string, label: string, f: (r: T) => number): Column<T> => ({ key, label, width: 110, align: 'right', render: (r) => (f(r) ? rupees(f(r)) : ''), csv: f, sort: f, total: (rs: T[]) => rupees(rs.reduce((t, r) => t + f(r), 0)) });
const TYPE: Record<string, string> = { invoice: 'Bill', advance_recovery: 'Advance cut', receipt: 'Money received', tds: 'TDS cut by client', credit_note: 'Credit note', debit_note: 'Debit note' };
const typeOf = (r: LedgerRow) => TYPE[r.type] ?? r.type.replace(/_/g, ' ');
const ACCOUNT: Column<LedgerRow>[] = [
  { key: 'date', label: 'Date', width: 110, render: (r) => formatDate(r.date), csv: (r) => r.date },
  { key: 'narration', label: 'Particulars', width: 240, render: (r) => <Fill><Two title={typeOf(r)} sub={r.narration || r.ref} /></Fill>, csv: (r) => `${typeOf(r)} ${r.ref} ${r.narration}` },
  money<LedgerRow>('debit', 'Billed', (r) => r.debit),
  money<LedgerRow>('credit', 'Received', (r) => r.credit),
  { key: 'balance', label: 'To Come', width: 120, align: 'right', render: (r) => rupees(r.balance), csv: (r) => r.balance, textStyle: () => ({ fontWeight: '600' }) },
];
const CHECK: Column<ReconRow>[] = [
  { key: 'number', label: 'Bill', width: 190, render: (r) => <Fill><Two title={r.number} sub={r.project} /></Fill>, csv: (r) => `${r.number}, ${r.project}`, sort: (r) => r.number },
  money<ReconRow>('total', 'Bill', (r) => r.total),
  money<ReconRow>('notes', 'Corrections', (r) => r.debited - r.credited),
  money<ReconRow>('received', 'Received', (r) => r.receivedOnInvoice + r.allocated),
  money<ReconRow>('retention', 'Kept Back', (r) => r.retention),
  money<ReconRow>('advance', 'Advance Cut', (r) => r.advanceRecovery),
  money<ReconRow>('outstanding', 'To Come', (r) => r.outstanding),
  { key: 'flags', label: 'Look At This', width: 180, render: (r) => r.flags.join('; ') || 'Correct', textStyle: (r) => (r.flags.length ? { color: colors.danger, fontWeight: '600' } : { color: colors.success }), sort: (r) => r.flags.length },
];

// The account of one client (or one project): every bill and payment with the balance, and a check that all of them agree.
export function ClientLedgerScreen({ navigation }: Props) {
  const projects = useData(useCallback(() => projectApi.list(), []));
  const [scope, setScope] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tab, setTab] = useState('ledger');
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [recon, setRecon] = useState<Reconciliation | null>(null);
  const { busy, problem, run } = useAction(() => undefined);
  const back = () => navigation.navigate('ClientReceipts');
  const clients = [...new Set((projects.data ?? []).map((p) => p.clientName))];
  const chosen = scope || (clients[0] ? `client:${clients[0]}` : '');
  const at = chosen.indexOf(':');
  const value = chosen.slice(at + 1);
  const filter = { ...(chosen.startsWith('client') ? { client: value } : { projectId: value }), from: from || undefined, to: to || undefined };
  const key = chosen ? JSON.stringify(filter) : '';
  useEffect(() => {
    if (key) void run('load', async () => { const f = JSON.parse(key); if (tab === 'ledger') setLedger(await receiptsApi.ledger(f)); else setRecon(await receiptsApi.reconciliation(f)); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run is new on every render
  }, [key, tab]);
  if (projects.error) return <AppScreen title="Client Account" onBack={back}><ErrorState message={projects.error} onRetry={projects.reload} /></AppScreen>;
  const options = [...clients.map((c) => ({ value: `client:${c}`, label: brandName(c), hint: 'All projects' })), ...(projects.data ?? []).map((p) => ({ value: `project:${p.id}`, label: p.name, hint: 'One project' }))];
  const excel = tab === 'ledger' && chosen ? <Button title="Excel" icon="download" variant="outline" onPress={() => run('xlsx', async () => { saveBlob(await receiptsApi.ledgerXlsx(filter), brandFile('client-ledger.xlsx')); })} loading={busy === 'xlsx'} testID="cl-excel" /> : undefined;

  return (
    <AppScreen title="Client Account" onBack={back} right={excel} links={<Tabs label="View" value={tab} onChange={setTab} options={[{ value: 'ledger', label: 'Account' }, { value: 'recon', label: 'Check Bills' }]} testID="cl-tab" />} testID="client-ledger-screen">
      {problem ? <ErrorBanner message={problem} testID="cl-problem" /> : null}
      <Split width={300} side={(
        <Panel>
          <SelectField label="Client or project" value={chosen} onChange={setScope} options={options} testID="cl-scope" />
          {tab === 'ledger' ? <FormGrid columns={1}><DateField label="From" value={from} onChange={setFrom} testID="cl-from" /><DateField label="To" value={to} onChange={setTo} testID="cl-to" /></FormGrid> : null}
          {tab === 'ledger' && ledger ? <Lines items={[{ label: 'At the start', value: rupees(ledger.opening) }, { label: 'To come now', value: rupees(ledger.closing) }, { label: 'Kept back', value: rupees(ledger.retentionHeld) }, { label: 'Advance with us', value: rupees(ledger.onAccount) }]} /> : null}
          {tab === 'recon' && recon ? <Lines items={[{ label: 'Billed', value: rupees(recon.totals.invoiced) }, { label: 'Credit notes', value: rupees(recon.totals.credited) }, { label: 'Debit notes', value: rupees(recon.totals.debited) }, { label: 'Received', value: rupees(recon.totals.received) }, { label: 'To come', value: rupees(recon.totals.outstanding) }]} /> : null}
        </Panel>
      )} main={(
        <>
          {tab === 'ledger' && ledger ? <DataTable columns={ACCOUNT} rows={ledger.rows} keyOf={(r) => `${r.date}-${r.type}-${r.ref}-${r.balance}`} testID="cl-ledger-table" empty="Nothing in these dates." footLabel="Total"
            phoneRow={(r) => ({ title: `${typeOf(r)} ${r.ref}`, sub: `${formatDate(r.date)}, ${r.debit ? `billed ${rupees(r.debit)}` : `received ${rupees(r.credit)}`}`, right: rupees(r.balance) })} /> : null}
          {tab === 'recon' && recon ? (
            <>
              <Row><Text style={recon.mismatches ? styles.bad : styles.good}>{recon.mismatches ? `Look at ${recon.mismatches} ${recon.mismatches === 1 ? 'bill' : 'bills'} below.` : 'All bills, payments and notes agree.'}</Text></Row>
              <DataTable columns={CHECK} rows={recon.rows} keyOf={(r) => r.invoiceId} testID="cl-recon-table" rowTestID={(r) => `cl-recon-${r.number}`} empty="No bills yet." exportName="Client bill check" footLabel="Total"
                phoneRow={(r) => ({ title: `${r.number}, ${rupees(r.total)}`, sub: r.flags.join('; ') || r.project, right: rupees(r.outstanding) })} />
              {recon.unallocated.length ? <Panel title="Not Matched With A Bill"><Lines items={recon.unallocated.map((u) => ({ label: u.number, value: rupees(u.onAccount) }))} /></Panel> : null}
              {recon.onAccountNotes.length ? <Panel title="Notes Without A Bill"><Lines items={recon.onAccountNotes.map((n) => ({ label: n.number, value: rupees(n.total) }))} /></Panel> : null}
            </>
          ) : null}
        </>
      )} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({ bad: { fontSize: 15, fontWeight: '600', color: colors.danger }, good: { fontSize: 15, fontWeight: '600', color: colors.success } });
