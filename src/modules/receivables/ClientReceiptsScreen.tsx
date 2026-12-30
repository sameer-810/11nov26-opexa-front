import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { colors } from '../../shared/designSystem';
import { brandName, formatDate } from '../../shared/format';
import { useRowPage } from '../../shared/hooks/useRowPage';
import { can, PERMS } from '../../shared/permissions';
import { useAuth } from '../../shared/store/useAuthStore';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { Dialog } from '../../shared/ui/Dialog';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { HubTabs } from '../../shared/ui/HubTabs';
import { Bar, Lines, Panel, Row, SearchBox, Two, useWide } from '../../shared/ui/page';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { useAction, useData } from '../inventory/ui';
import { billName, daysWord, lateDays, stageOf } from '../invoice/bills';
import { ReceivedBar } from '../invoice/components/ReceivedBar';
import { invoiceApi, type Invoice } from '../invoice/invoiceApi';
import { rupees, shortRupees } from '../invoice/money';
import { projectApi } from '../project/api/projectApi';
import { Allocator, allocationsOf, oldestFirst, type Shares } from './components/Allocator';
import { RecordMoney } from './components/RecordMoney';
import { receiptsApi, type ClientReceipt, type OpenInvoice } from './receivablesApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ClientReceipts'>;
type ProjectMoney = { id: string; name: string; billed: number; received: number; toCome: number; late: number };

// Every bill sent, added up for each project. Received has the TDS the client cut in it.
function byProject(bills: Invoice[]): ProjectMoney[] {
  const all = new Map<string, ProjectMoney>();
  for (const i of bills.filter((x) => x.status === 'issued')) {
    const p = all.get(i.project.id) ?? { id: i.project.id, name: i.project.name ?? '', billed: 0, received: 0, toCome: 0, late: 0 };
    p.billed += i.total;
    p.received += (i.received ?? 0) + (i.allocated ?? 0);
    p.toCome += i.outstanding ?? 0;
    if (stageOf(i) === 'waiting') p.late = Math.max(p.late, lateDays(i));
    all.set(i.project.id, p);
  }
  return [...all.values()].sort((a, b) => b.toCome - a.toCome);
}
const add = (rs: ProjectMoney[], k: 'billed' | 'received' | 'toCome') => rs.reduce((n, r) => n + r[k], 0);
const PROJECTS: Column<ProjectMoney>[] = [
  { key: 'project', label: 'Project', width: 180, render: (r) => <Two title={r.name} />, sort: (r) => r.name },
  { key: 'bar', label: 'Received Of Billed', width: 230, noExport: true, render: (r) => <ReceivedBar received={r.received} toCome={r.toCome} />, total: (rs) => <ReceivedBar received={add(rs, 'received')} toCome={add(rs, 'toCome')} /> },
  { key: 'billed', label: 'Billed', width: 105, align: 'right', render: (r) => shortRupees(r.billed), sort: (r) => r.billed, total: (rs) => shortRupees(add(rs, 'billed')) },
  { key: 'received', label: 'Received', width: 105, align: 'right', render: (r) => shortRupees(r.received), sort: (r) => r.received, total: (rs) => shortRupees(add(rs, 'received')) },
  { key: 'toCome', label: 'To Come', width: 105, align: 'right', render: (r) => shortRupees(r.toCome), textStyle: (r) => (r.late > 0 ? { color: colors.danger, fontWeight: '600' } : undefined), sort: (r) => r.toCome, total: (rs) => shortRupees(add(rs, 'toCome')) },
];

const MODE: Record<string, string> = { neft: 'Bank', cheque: 'Cheque', upi: 'UPI', rtgs: 'RTGS', cash: 'Cash', other: 'Other' };
const live = (r: ClientReceipt) => r.status !== 'cancelled';
const state = (r: ClientReceipt) => (!live(r) ? 'Cancelled' : r.onAccount > 0.005 ? `Advance ${rupees(r.onAccount)}` : 'Matched');
const State = ({ r }: { r: ClientReceipt }) => <StatusChip label={state(r)} tone={!live(r) ? 'neutral' : r.onAccount > 0.005 ? 'warning' : 'success'} />;
const total = (rs: ClientReceipt[], f: (r: ClientReceipt) => number) => rupees(rs.filter(live).reduce((t, r) => t + f(r), 0));
const RECEIPTS: Column<ClientReceipt>[] = [
  { key: 'client', label: 'Client', width: 200, render: (r) => <Two title={brandName(r.clientName)} sub={r.projectName} />, csv: (r) => `${r.clientName}, ${r.projectName ?? ''}`, sort: (r) => r.clientName, search: (r) => `${r.clientName} ${r.projectName ?? ''}` },
  { key: 'date', label: 'Date', width: 110, render: (r) => formatDate(r.date), sort: (r) => r.date },
  { key: 'mode', label: 'Paid By', width: 130, render: (r) => <Two title={MODE[r.mode] ?? r.mode} sub={r.reference} />, csv: (r) => `${MODE[r.mode] ?? r.mode} ${r.reference ?? ''}`.trim(), search: (r) => r.reference },
  { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (r) => rupees(r.amount), csv: (r) => r.amount, sort: (r) => r.amount, total: (rs) => total(rs, (r) => r.amount) },
  { key: 'tds', label: 'TDS', width: 90, align: 'right', render: (r) => (r.tds ? rupees(r.tds) : 'None'), csv: (r) => r.tds, total: (rs) => total(rs, (r) => r.tds) },
  { key: 'bills', label: 'For Bills', width: 190, render: (r) => (r.cancelled ? `Cancelled: ${r.cancelled.reason}` : r.allocations.map((a) => `${a.invoiceNumber} ${rupees(a.amount)}`).join(', ') || 'No bill yet') },
  { key: 'status', label: 'Status', width: 150, render: (r) => <State r={r} />, csv: state, search: state, sort: state },
];

const billState = (i: Invoice) => (stageOf(i) !== 'waiting' ? 'Paid' : lateDays(i) > 0 ? daysWord(lateDays(i)) : 'Waiting');
const BILLS: Column<Invoice>[] = [
  { key: 'bill', label: 'Bill', width: 200, render: (i) => <Two title={billName(i)} sub={i.number} />, csv: (i) => `${billName(i)} ${i.number ?? ''}`.trim(), sort: billName },
  { key: 'date', label: 'Date', width: 120, render: (i) => formatDate(i.invoiceDate), sort: (i) => i.invoiceDate },
  { key: 'billed', label: 'Billed', width: 120, align: 'right', render: (i) => rupees(i.total), csv: (i) => i.total, sort: (i) => i.total, total: (is) => rupees(is.reduce((t, i) => t + i.total, 0)) },
  { key: 'toCome', label: 'To Come', width: 120, align: 'right', render: (i) => rupees(i.outstanding ?? 0), csv: (i) => i.outstanding ?? 0, total: (is) => rupees(is.reduce((t, i) => t + (i.outstanding ?? 0), 0)) },
  { key: 'status', label: 'Status', width: 140, render: (i) => <StatusChip label={billState(i)} tone={billState(i) === 'Paid' ? 'success' : billState(i) === 'Waiting' ? 'info' : 'danger'} />, csv: billState },
];

// Money clients have paid, and what is still to come from each project.
export function ClientReceiptsScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const write = can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT);
  const md = can(user, PERMS.INVOICE_EDIT);
  const { data, error, reload } = useData(useCallback(async () => {
    const [projects, receipts, bills] = await Promise.all([projectApi.list(), receiptsApi.list(), invoiceApi.list()]);
    return { projects, receipts, bills, money: byProject(bills) };
  }, []));
  const { busy, problem, run } = useAction(() => void reload());
  const [recording, setRecording] = useState(false);
  const [all, setAll] = useState(false);
  const [matching, setMatching] = useState<{ receipt: ClientReceipt; bills: OpenInvoice[]; shares: Shares } | null>(null);
  const [cancelling, setCancelling] = useState<ClientReceipt | null>(null);
  const [why, setWhy] = useState('');
  const [q, setQ] = useState('');
  const { open, show, hide } = useRowPage(navigation, route);
  // A match or cancel made on a record's own page shows here on coming back.
  useEffect(() => navigation.addListener?.('focus', () => { void reload(); }), [navigation, reload]);
  const back = () => navigation.navigate('Dashboard');
  const title = 'Money From Clients';
  if (error) return <AppScreen title={title} onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;

  const done = () => { setRecording(false); void reload(); };
  const match = (r: ClientReceipt) => run(`adj-${r.id}`, async () => {
    const bills = await receiptsApi.openInvoices(r.projectId ? { projectId: r.projectId } : { client: r.clientName });
    setMatching({ receipt: r, bills, shares: oldestFirst(bills, r.onAccount) });
  });
  const actions = (r: ClientReceipt) => (live(r) ? (
    <View style={styles.row}>
      {write && r.onAccount > 0.005 ? <Button title="Match" variant="outline" onPress={() => match(r)} loading={busy === `adj-${r.id}`} testID={`rc-adjust-${r.number}`} /> : null}
      {md ? <Button title="Cancel" variant="ghost" onPress={() => { setWhy(''); setCancelling(r); }} testID={`rc-cancel-${r.number}`} /> : null}
    </View>
  ) : null);
  const record = write ? <Button title="Record Money" icon="plus" onPress={() => setRecording(true)} testID="rc-new" style={phone ? styles.flex : undefined} /> : null;
  const note = <Button title="Credit Note" variant="outline" onPress={() => navigation.navigate('Notes', undefined)} testID="rc-notes" />;
  const receipts = (rows: ClientReceipt[]) => (
    <DataTable columns={write || md ? [...RECEIPTS, { key: 'act', label: '', width: 180, noExport: true, render: actions }] : RECEIPTS} rows={rows} keyOf={(r) => r.id} testID="rc-table" rowTestID={(r) => `rc-${r.number}`} onRowPress={(r) => show(`r:${r.id}`)}
      search={q} toolbar={rows.length > 8 ? <Bar><SearchBox value={q} onChange={setQ} placeholder="Client, project or payment number" testID="rc-search" /></Bar> : undefined}
      phoneRow={(r) => ({ title: `${brandName(r.clientName)}, ${rupees(r.amount)}`, sub: `${formatDate(r.date)}, ${MODE[r.mode] ?? r.mode} ${r.reference ?? ''}`.trim(), right: <State r={r} />, extra: actions(r) })}
      empty={write ? 'No money is written yet. Use Record Money when a client pays.' : 'Money got from clients will appear here.'} exportName="Money from clients" footLabel="Total" />
  );
  const windows = (
    <>
      {matching ? (
        <Dialog title="Match With Bills" help={`${matching.receipt.number} has ${rupees(matching.receipt.onAccount)} that is not matched with a bill.`} onClose={() => setMatching(null)} testID="rc-adjust"
          footer={<><Button title="Close" variant="outline" onPress={() => setMatching(null)} /><Button title="Save" onPress={() => run('adjust', async () => { await receiptsApi.allocate(matching.receipt.id, allocationsOf(matching.shares)); setMatching(null); })} loading={busy === 'adjust'} testID="rc-adjust-save" /></>}>
          <Allocator bills={matching.bills} shares={matching.shares} onChange={(shares) => setMatching({ ...matching, shares })} />
          {problem ? <ErrorBanner message={problem} /> : null}
        </Dialog>
      ) : null}
      {cancelling ? (
        <Dialog title={`Cancel ${cancelling.number}`} help={`${rupees(cancelling.amount)} from ${brandName(cancelling.clientName)}. It stays on record as cancelled.`} onClose={() => setCancelling(null)} testID="rc-cancel"
          footer={<><Button title="Close" variant="outline" onPress={() => setCancelling(null)} /><Button title="Cancel This Entry" onPress={() => run('cancel', async () => { await receiptsApi.cancel(cancelling.id, why.trim()); setCancelling(null); })} loading={busy === 'cancel'} testID="rc-cancel-save" /></>}>
          <TextField label="Why?" value={why} onChangeText={setWhy} testID="rc-cancel-reason" />
          {problem ? <ErrorBanner message={problem} /> : null}
        </Dialog>
      ) : null}
    </>
  );

  if (open) {
    const receipt = open.startsWith('r:') ? data?.receipts.find((r) => `r:${r.id}` === open) : undefined;
    const money = open.startsWith('p:') ? data?.money.find((r) => `p:${r.id}` === open) : undefined;
    return (
      <AppScreen title={money?.name ?? (receipt ? `${receipt.number}, ${brandName(receipt.clientName)}` : title)} subtitle={receipt?.projectName ?? undefined} onBack={hide} testID="client-receipts-screen">
        {problem && !matching && !cancelling ? <ErrorBanner message={problem} testID="rc-problem" /> : null}
        {money && data ? (
          <>
            <Panel testID="rc-project">
              <Lines items={[{ label: 'Billed', value: rupees(money.billed) }, { label: 'Received', value: rupees(money.received) }, { label: 'To Come', value: rupees(money.toCome), bad: money.late > 0, sub: money.late > 0 ? daysWord(money.late) : undefined }]} />
              <ReceivedBar received={money.received} toCome={money.toCome} />
            </Panel>
            <DataTable columns={BILLS} rows={data.bills.filter((i) => i.status === 'issued' && i.project.id === money.id)} keyOf={(i) => i.id} testID="rc-bills" rowTestID={(i) => `rc-bill-${i.number}`}
              onRowPress={write ? (i) => navigation.navigate('InvoiceDetail', { id: i.id }) : undefined} empty="No bill is sent for this project." footLabel="Total" />
            {receipts(data.receipts.filter((r) => r.projectId === money.id))}
          </>
        ) : receipt ? (
          <Panel testID="rc-receipt">
            <Lines items={[
              { label: 'Amount', value: rupees(receipt.amount) },
              { label: 'TDS', value: receipt.tds ? rupees(receipt.tds) : 'None' },
              { label: 'Date', value: formatDate(receipt.date) },
              { label: 'Paid By', value: `${MODE[receipt.mode] ?? receipt.mode} ${receipt.reference ?? ''}`.trim() },
              { label: 'Client', value: brandName(receipt.clientName) },
              { label: 'Project', value: receipt.projectName ?? 'No project' },
              { label: 'Status', value: <State r={receipt} /> },
              ...(receipt.cancelled ? [{ label: 'Why Cancelled', value: receipt.cancelled.reason }] : []),
              ...receipt.allocations.map((a) => ({ label: `For Bill ${a.invoiceNumber ?? ''}`.trim(), value: rupees(a.amount), sub: `Matched ${formatDate(a.at)}` })),
            ]} />
            {actions(receipt)}
          </Panel>
        ) : data ? <EmptyState title="Not Found" body="It is not on this list any more." /> : <ActivityIndicator />}
        {windows}
      </AppScreen>
    );
  }
  return (
    <AppScreen title={title} onBack={back} right={phone ? undefined : <>{note}{record}</>} footer={phone ? record : undefined} testID="client-receipts-screen">
      <HubTabs hub="finance" />
      {problem ? <ErrorBanner message={problem} testID="rc-problem" /> : null}
      {!data ? <ActivityIndicator /> : (
        <>
            <DataTable columns={PROJECTS} rows={data.money} keyOf={(r) => r.id} testID="rc-projects" onRowPress={(r) => show(`p:${r.id}`)} footLabel="All Projects" empty="No bill is sent to a client yet."
              phoneRow={(r) => ({ title: r.name, sub: `Billed ${shortRupees(r.billed)}, received ${shortRupees(r.received)}`, right: <Text style={[styles.b, r.late > 0 && styles.bad]}>{shortRupees(r.toCome)}</Text>, extra: <ReceivedBar received={r.received} toCome={r.toCome} /> })} />
            <Panel title="More" testID="rc-more">
              <Row style={styles.row}>
                <Button title={all ? 'Hide Money Received' : `All Money Received (${data.receipts.length})`} icon="table" variant="outline" onPress={() => setAll((x) => !x)} testID="rc-all" />
                <Button title="Client Account" icon="list" variant="outline" onPress={() => navigation.navigate('ClientLedger')} testID="rc-ledger" />
                {phone ? note : null}
              </Row>
            </Panel>
            {all ? receipts(data.receipts) : null}
        </>
      )}
      {recording && data ? <Dialog title="Money Received" help="Write the money the client paid" onClose={() => setRecording(false)} testID="rc-dialog"><RecordMoney projects={data.projects} onSaved={done} /></Dialog> : null}
      {windows}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  b: { fontSize: 15, fontWeight: '600', color: colors.text },
  bad: { color: colors.danger },
});
