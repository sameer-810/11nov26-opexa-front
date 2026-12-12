import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { saveBlob } from '../../shared/download';
import { formatDate, formatMoney } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { TextField } from '../../shared/ui/TextField';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { projectApi } from '../project/api/projectApi';
import { s, useAction, useData } from '../inventory/ui';
import { receiptsApi, type Ledger, type LedgerRow, type Reconciliation, type ReconRow } from './receivablesApi';
import { brandFile } from '../../shared/brand';

type Props = NativeStackScreenProps<RootStackParamList, 'ClientLedger'>;

const money = <T,>(key: string, label: string, f: (r: T) => number, total = true): Column<T> => ({ key, label, width: 120, align: 'right', render: (r) => (f(r) ? formatMoney(f(r)) : '—'), csv: f, sort: f, ...(total ? { total: (rs: T[]) => formatMoney(rs.reduce((t, r) => t + f(r), 0)) } : {}) });
const LEDGER_COLS: Column<LedgerRow>[] = [
  { key: 'date', label: 'Date', width: 110, render: (r) => formatDate(r.date), csv: (r) => r.date },
  { key: 'type', label: 'Type', width: 110, render: (r) => r.type },
  { key: 'ref', label: 'Ref.', width: 130, render: (r) => r.ref },
  { key: 'narration', label: 'Narration', width: 280, render: (r) => r.narration },
  money<LedgerRow>('debit', 'Debit', (r) => r.debit),
  money<LedgerRow>('credit', 'Credit', (r) => r.credit),
  { key: 'balance', label: 'Balance', width: 130, align: 'right', render: (r) => formatMoney(r.balance), csv: (r) => r.balance, textStyle: () => ({ fontWeight: '700' }) },
];
const RECON_COLS: Column<ReconRow>[] = [
  { key: 'number', label: 'Invoice no.', width: 120, render: (r) => r.number, sort: (r) => r.number },
  { key: 'project', label: 'Project', width: 170, render: (r) => r.project, sort: (r) => r.project },
  { key: 'status', label: 'Status', width: 100, render: (r) => r.status },
  money<ReconRow>('total', 'Total', (r) => r.total),
  money<ReconRow>('credited', 'Credit notes', (r) => r.credited),
  money<ReconRow>('debited', 'Debit notes', (r) => r.debited),
  money<ReconRow>('received', 'Received', (r) => r.receivedOnInvoice + r.allocated),
  money<ReconRow>('retention', 'Retention', (r) => r.retention),
  money<ReconRow>('advance', 'Advance recovered', (r) => r.advanceRecovery),
  money<ReconRow>('outstanding', 'Outstanding', (r) => r.outstanding),
  { key: 'flags', label: 'Needs a look', width: 260, render: (r) => r.flags.join('; ') || '—', textStyle: (r) => (r.flags.length ? { color: '#B91C1C', fontWeight: '600' } : undefined), sort: (r) => r.flags.length },
];

// 4G: statement per client (or one project) with a running balance and Excel; reconciliation of invoices,
// receipts and notes, money on account and anything that disagrees.
export function ClientLedgerScreen({ navigation }: Props) {
  const projects = useData(useCallback(() => projectApi.list(), []));
  const [scope, setScope] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tab, setTab] = useState('ledger');
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [recon, setRecon] = useState<Reconciliation | null>(null);
  const { busy, problem, run } = useAction(() => undefined);
  if (projects.error) return <AppScreen title="Client ledger" onBack={() => navigation.navigate('ClientReceipts')}><ErrorState message={projects.error} onRetry={projects.reload} /></AppScreen>;
  const [kind, value] = scope.split(':');
  const filter = { ...(kind === 'client' ? { client: value } : { projectId: value }), from: from || undefined, to: to || undefined };
  const clients = [...new Set((projects.data ?? []).map((p) => p.clientName))];
  const options = [...clients.map((c) => ({ value: `client:${c}`, label: `${c} (all projects)` })), ...(projects.data ?? []).map((p) => ({ value: `project:${p.id}`, label: `${p.code} ${p.name}` }))];
  const load = () => run('load', async () => { if (tab === 'ledger') setLedger(await receiptsApi.ledger(filter)); else setRecon(await receiptsApi.reconciliation(filter)); });

  return (
    <AppScreen title="Client ledger" subtitle="Invoices, credit / debit notes, receipts, TDS and advances with a running balance" onBack={() => navigation.navigate('ClientReceipts')} testID="client-ledger-screen">
      {problem ? <ErrorBanner message={problem} testID="cl-problem" /> : null}
      <ChoiceChips label="Client or project" value={scope} onChange={setScope} options={options} testID="cl-scope" />
      <ChoiceChips label="View" value={tab} onChange={setTab} options={[{ value: 'ledger', label: 'Ledger' }, { value: 'recon', label: 'Reconciliation' }]} testID="cl-tab" />
      <View style={s.row}>
        {tab === 'ledger' ? <><View style={s.cell}><TextField label="From (YYYY-MM-DD)" value={from} onChangeText={setFrom} /></View><View style={s.cell}><TextField label="To (YYYY-MM-DD)" value={to} onChangeText={setTo} /></View></> : null}
        <Button title="Show" onPress={load} loading={busy === 'load'} disabled={!scope} testID="cl-show" />
        {tab === 'ledger' && scope ? <Button title="Excel" variant="outline" onPress={() => run('xlsx', async () => { saveBlob(await receiptsApi.ledgerXlsx(filter), brandFile('client-ledger.xlsx')); })} loading={busy === 'xlsx'} testID="cl-excel" /> : null}
      </View>
      {tab === 'ledger' && ledger ? (
        <View style={s.list} testID="cl-ledger">
          <Text style={s.title}>Opening {formatMoney(ledger.opening)} · closing {formatMoney(ledger.closing)} · retention held {formatMoney(ledger.retentionHeld)} · on account {formatMoney(ledger.onAccount)}</Text>
          <DataTable columns={LEDGER_COLS} rows={ledger.rows} keyOf={(r) => `${r.date}-${r.type}-${r.ref}-${r.balance}`} serial testID="cl-ledger-table" empty="Nothing in this period." footLabel="Total" />
        </View>
      ) : null}
      {tab === 'recon' && recon ? (
        <View style={s.list} testID="cl-recon">
          <Text style={s.title}>Invoiced {formatMoney(recon.totals.invoiced)} · credit notes {formatMoney(recon.totals.credited)} · debit notes {formatMoney(recon.totals.debited)} · received {formatMoney(recon.totals.received)} · outstanding {formatMoney(recon.totals.outstanding)}</Text>
          <Text style={recon.mismatches ? s.danger : s.muted}>{recon.mismatches ? `${recon.mismatches} invoice(s) need a look` : 'Invoices, receipts and notes agree'}</Text>
          <DataTable columns={RECON_COLS} rows={recon.rows} keyOf={(r) => r.invoiceId} serial testID="cl-recon-table" rowTestID={(r) => `cl-recon-${r.number}`} empty="No invoices." exportName="Client reconciliation" footLabel="Total" />
          {recon.unallocated.length ? <Text style={s.warn}>On account, not yet allocated: {recon.unallocated.map((u) => `${u.number} ${formatMoney(u.onAccount)}`).join(', ')}</Text> : null}
          {recon.onAccountNotes.length ? <Text style={s.muted}>Notes on account: {recon.onAccountNotes.map((n) => `${n.number} ${formatMoney(n.total)}`).join(', ')}</Text> : null}
        </View>
      ) : null}
    </AppScreen>
  );
}
