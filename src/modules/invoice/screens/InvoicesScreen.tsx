import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useMorePages, type Pages } from '../../../shared/api/pages';
import { colors } from '../../../shared/designSystem';
import { formatDate } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { OlderRows } from '../../../shared/ui/OlderRows';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Bar, Board, BoardCard, List, Panel, Row, SearchBox, Two, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { errText } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { billName, daysWord, dueOf, lateDays, stageOf, type BillStage } from '../bills';
import { CompanyBillDetails } from '../components/CompanyBillDetails';
import { invoiceApi, type Billing, type Invoice } from '../invoiceApi';
import { dayMonth, rupees, shortRupees } from '../money';

type Props = NativeStackScreenProps<RootStackParamList, 'Invoices'>;
type Ready = { projectId: string; name: string; items: number };

const STAGE: Record<BillStage, { label: string; tone: 'neutral' | 'warning' | 'info' | 'success' | 'danger' }> = {
  making: { label: 'Making', tone: 'neutral' }, check: { label: 'To check', tone: 'warning' }, send: { label: 'To send', tone: 'info' },
  waiting: { label: 'Waiting for money', tone: 'info' }, paid: { label: 'Paid', tone: 'success' }, cancelled: { label: 'Cancelled', tone: 'neutral' },
};
const live = (rs: Invoice[], f: (i: Invoice) => number) => rupees(rs.reduce((s, i) => s + (i.status === 'cancelled' ? 0 : f(i)), 0));
const COLS: Column<Invoice>[] = [
  { key: 'label', label: 'Bill', width: 170, render: (i) => <Two title={billName(i)} sub={billName(i) === i.label ? null : i.label} />, csv: (i) => i.label, sort: (i) => i.label, search: (i) => `${billName(i)} ${i.label}` },
  { key: 'project', label: 'Project', width: 220, render: (i) => <Two title={i.project.name ?? ''} sub={i.client.name} />, csv: (i) => i.project.name ?? '', sort: (i) => i.project.name, search: (i) => `${i.project.name} ${i.client.name}` },
  { key: 'date', label: 'Date', width: 120, render: (i) => formatDate(i.invoiceDate), sort: (i) => i.invoiceDate },
  { key: 'total', label: 'Bill With GST', width: 140, align: 'right', render: (i) => rupees(i.total), csv: (i) => i.total, sort: (i) => i.total, total: (rs) => live(rs, (i) => i.total) },
  { key: 'outstanding', label: 'Still To Come', width: 140, align: 'right', render: (i) => (i.status === 'issued' ? rupees(i.outstanding ?? 0) : '—'), csv: (i) => (i.status === 'issued' ? i.outstanding ?? 0 : ''), sort: (i) => i.outstanding ?? 0, total: (rs) => live(rs, (i) => (i.status === 'issued' ? i.outstanding ?? 0 : 0)) },
  { key: 'status', label: 'Status', width: 150, render: (i) => <StatusChip {...STAGE[stageOf(i)]} />, csv: (i) => STAGE[stageOf(i)].label, search: (i) => STAGE[stageOf(i)].label, sort: (i) => stageOf(i) },
];

// Items fixed at site and not billed yet, for each open project.
async function readyToBill(projects: Project[]): Promise<Ready[]> {
  const found = await Promise.all(projects.slice(0, 12).map(async (p) => {
    try { return { projectId: p.id, name: p.name, items: (await invoiceApi.preview(p.id, 'installed')).lines.filter((l) => l.suggestedQty > 0).length }; } catch { return null; }
  }));
  return found.filter((x): x is Ready => Boolean(x?.items));
}

export function InvoicesScreen({ navigation }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const [data, setData] = useState<Pages<Invoice> | null>(null);
  const rows = data?.items;
  const [pages, more] = useMorePages();
  const newest = useRef(0); // a late answer to an earlier request is dropped
  const [projects, setProjects] = useState<Project[]>([]);
  const [ready, setReady] = useState<Ready[]>([]);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [open, setOpen] = useState<'' | 'new' | 'company'>('');
  const [newFor, setNewFor] = useState('');
  const [board, setBoard] = useState(false); // bills open as one sheet; the board is the other view
  const [loadError, setLoadError] = useState('');
  const [q, setQ] = useState('');
  const makes = can(user, PERMS.INVOICE_CREATE);

  const load = useCallback(async () => {
    const now = ++newest.current;
    setLoadError('');
    try {
      const [i, p, b] = await Promise.all([invoiceApi.pages(pages), projectApi.list(), invoiceApi.billing()]);
      if (now !== newest.current) return;
      const running = p.filter((x) => x.status !== 'closed');
      setData(i);
      setProjects(running);
      setBilling(b);
      if (makes) setReady(await readyToBill(running));
    } catch (e) { if (now === newest.current) setLoadError(errText(e)); }
  }, [makes, pages]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const show = (i: Invoice) => navigation.navigate('InvoiceDetail', { id: i.id });
  const make = (projectId: string) => { setOpen(''); navigation.navigate('InvoiceForm', { projectId }); };
  const of = (...st: BillStage[]) => (rows ?? []).filter((i) => st.includes(stageOf(i)));
  const [making, check, send, waiting] = [of('making'), of('check'), of('send'), of('waiting').sort((a, b) => lateDays(b) - lateDays(a))];
  const title = (i: Invoice) => `${billName(i)}, ${shortRupees(i.status === 'issued' ? i.outstanding ?? 0 : i.total)}`;
  const saved = (i: Invoice) => (i.earlyBilling?.status === 'pending' ? 'Waiting for approval' : `Saved ${dayMonth(i.createdAt)}`);
  const wait = (i: Invoice) => { const late = lateDays(i); return late > 0 ? { bad: daysWord(late) } : { sub: `Due ${dayMonth(dueOf(i))}` }; };
  const none = (text: string) => <Text style={styles.none}>{text}</Text>;
  const card = (i: Invoice, action: string, primary = false) => <BoardCard key={i.id} title={title(i)} line={i.project.name} sub={saved(i)} action={action} primary={primary} onAction={() => show(i)} onPress={() => show(i)} testID={`inv-card-${i.label}`} />;
  const readyCard = (r: Ready) => <BoardCard key={r.projectId} title="Next Bill" line={r.name} sub={`${r.items} ${r.items === 1 ? 'item' : 'items'} ready to bill`} action="Open" onAction={() => make(r.projectId)} onPress={() => make(r.projectId)} testID={`inv-ready-${r.projectId}`} />;
  const makeButton = makes ? <Button title="Make A Bill" icon="plus" onPress={() => setOpen('new')} testID="inv-new" style={phone ? styles.flex : undefined} /> : null;

  return (
    <AppScreen title="Client bills" help={phone ? 'Bills to check, send and collect' : undefined} onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : makeButton} footer={phone ? makeButton : undefined} testID="invoices-screen">
      <HubTabs hub="finance" />
      {loadError ? <ErrorState message={loadError} onRetry={load} /> : null}
      {!rows && !loadError ? <Skeleton kind="board" /> : null}
      {rows && board && phone ? (
        <>
          {check.length + send.length + making.length + ready.length ? <Text style={styles.h2} accessibilityRole="header">Your Turn</Text> : null}
          {check.map((i) => card(i, 'Check', true))}
          {send.map((i) => card(i, 'Send', !check.length))}
          {making.map((i) => card(i, 'Open'))}
          {ready.map(readyCard)}
          <List title={data?.more ? 'Waiting For Money' /* not all bills are here: no sum of a part */ : `Waiting For Money, ${shortRupees(waiting.reduce((n, i) => n + (i.outstanding ?? 0), 0))}`} empty="No money is waiting." testID="inv-waiting"
            items={waiting.map((i) => ({ key: i.id, title: title(i), sub: i.project.name, right: <Text style={lateDays(i) > 0 ? styles.bad : styles.text}>{lateDays(i) > 0 ? daysWord(lateDays(i)) : dayMonth(dueOf(i))}</Text>, onPress: () => show(i), testID: `inv-row-${i.label}` }))} />
        </>
      ) : null}
      {rows && board && !phone ? (
        <Board part={data?.more} testID="inv-board" columns={[
          { key: 'making', title: 'Making', count: making.length + ready.length, children: making.length + ready.length ? <>{making.map((i) => card(i, 'Open'))}{ready.map(readyCard)}</> : none('Nothing new to bill.') },
          { key: 'check', title: 'To Check', count: check.length, children: check.length ? check.map((i) => card(i, 'Check', true)) : none('Nothing to check.') },
          { key: 'send', title: 'To Send', count: send.length, children: send.length ? send.map((i) => card(i, 'Send', true)) : none('Nothing to send.') },
          { key: 'waiting', title: 'Waiting For Money', count: waiting.length, children: waiting.length ? waiting.map((i) => <BoardCard key={i.id} title={title(i)} line={i.project.name} {...wait(i)} onPress={() => show(i)} testID={`inv-card-${i.label}`} />) : none('No money is waiting.') },
        ]} />
      ) : null}
      {rows ? (
        <Panel title="More" testID="inv-more">
          <Row style={styles.buttons}>
            <Button title={board ? `All Bills (${data?.total ?? rows.length})` : 'Show As Board'} icon="table" variant="outline" onPress={() => setBoard((x) => !x)} testID="inv-all" />
            {billing ? <Button title="Company Details On Bills" icon="edit" variant="outline" onPress={() => setOpen('company')} testID="inv-billing-toggle" /> : null}
          </Row>
        </Panel>
      ) : null}
      {rows && !board ? (
        <DataTable columns={COLS} rows={rows} keyOf={(i) => i.id} search={q} toolbar={rows.length > 8 ? <Bar><SearchBox value={q} onChange={setQ} placeholder="Bill, project or client" testID="inv-search" /></Bar> : undefined} testID="inv-table" rowTestID={(i) => `inv-all-${i.label}`} onRowPress={show}
          phoneRow={(i) => ({ title: `${billName(i)}, ${shortRupees(i.total)}`, sub: `${i.project.name}, ${formatDate(i.invoiceDate)}`, right: <StatusChip {...STAGE[stageOf(i)]} /> })} empty="No bills yet" exportName="Client bills" footLabel={data?.more ? 'Total Of These' : 'Total'} />
      ) : null}
      {data ? <OlderRows of={data} pages={pages} onMore={more} testID="inv-older" /> : null}

      {open === 'new' ? (
        <Dialog title="Make A Bill" help="Choose the project to bill." onClose={() => setOpen('')} testID="inv-new-dialog"
          footer={<><Button title="Close" variant="outline" onPress={() => setOpen('')} testID="inv-new-close" /><Button title="Continue" onPress={() => make(newFor)} disabled={!newFor} testID="inv-new-go" /></>}>
          {projects.length ? <SelectField label="Project" value={newFor} onChange={setNewFor} placeholder="Choose the project" testID="inv-new-project" options={projects.map((p) => ({ value: p.id, label: p.name, hint: p.clientName }))} /> : <Text style={styles.none}>No open projects.</Text>}
          <View style={styles.space} />
        </Dialog>
      ) : null}
      {open === 'company' && billing ? <CompanyBillDetails billing={billing} onSaved={setBilling} onClose={() => setOpen('')} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  buttons: { gap: 10 },
  space: { minHeight: 8 },
  h2: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, color: colors.text },
  bad: { fontSize: 15, fontWeight: '600', color: colors.danger },
  none: { fontSize: 14, lineHeight: 19, color: colors.textMuted, paddingHorizontal: 4 },
});
