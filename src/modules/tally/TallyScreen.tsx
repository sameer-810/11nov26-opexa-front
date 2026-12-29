import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { api, apiBlob } from '../../shared/api/apiClient';
import { BRAND, brandFile } from '../../shared/brand';
import { colors, radius } from '../../shared/designSystem';
import { saveBlob } from '../../shared/download';
import { formatDate, parseNumber, todayLocal } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { Dialog } from '../../shared/ui/Dialog';
import { ErrorState } from '../../shared/ui/ErrorState';
import { HubTabs } from '../../shared/ui/HubTabs';
import { FormGrid, Lines, List, Panel, Row, Two, useWide } from '../../shared/ui/page';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { useAction, useData } from '../inventory/ui';
import { DateField } from '../invoice/components/DateField';
import { Fill } from '../invoice/components/Fill';
import { dayMonth, rupees } from '../invoice/money';
import { monthName, monthOf } from '../expense/months';

type Props = NativeStackScreenProps<RootStackParamList, 'Tally'>;
type Kind = 'sales' | 'purchase' | 'receipt' | 'supplier_payment' | 'expense' | 'notes' | 'subcontract_payment';
type Reversal = { id: string; number: string; amount: number; paidDate: string | null; reason: string; path: 'expense-reversals' | 'supplier-payment-reversals' };
type DocReversal = { refKey: string; type: string; number: string; amount: number; reason: string; cancelledAt: string | null };
type Exp = { id: string; kind: Kind; from: string; to: string; vouchers: number; total: number; status: 'generated' | 'confirmed' | 'superseded'; reexportReason: string; confirmation: { importedCount: number } | null; createdAt: string };
type Preview = Record<Kind, { ready: number; done: number }>;

const INCLUDE: { kind: Kind; label: string; line: string }[] = [{ kind: 'sales', label: 'Sales', line: 'Client bills' }, { kind: 'purchase', label: 'Purchase', line: 'Supplier bills' }];
const ALSO: typeof INCLUDE = [{ kind: 'receipt', label: 'Money Received', line: 'Money received' }, { kind: 'supplier_payment', label: 'Payments', line: 'Payments' }, { kind: 'expense', label: 'Expenses', line: 'Expenses' }, { kind: 'subcontract_payment', label: 'Contractors', line: 'Contractor payments' }, { kind: 'notes', label: 'Credit Notes', line: 'Credit and debit notes' }];
const ALL = [...INCLUDE, ...ALSO];
const lineOf = (kind: Kind) => ALL.find((x) => x.kind === kind)?.line ?? kind;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const period = (e: Exp) => (monthOf(e.from) === monthOf(e.to) && e.from.endsWith('-01') ? monthName(monthOf(e.from), true) : `${formatDate(e.from)} to ${formatDate(e.to)}`);
const fileName = (e: Pick<Exp, 'kind' | 'from' | 'to'>) => `${BRAND.filePrefix}-tally-${e.kind}-${e.from}-to-${e.to}.xml`;
const missing = (e: Exp) => e.vouchers - (e.confirmation?.importedCount ?? 0);

function InTally({ e }: { e: Exp }) {
  if (e.status === 'superseded') return <StatusChip label="Made Again" tone="neutral" />;
  if (e.status === 'generated') return <StatusChip label="Not Yet" tone="warning" />;
  return missing(e) > 0 ? <StatusChip label={`${missing(e)} Missing`} tone="danger" /> : <StatusChip label="Yes" tone="success" />;
}

// Several can be on at once.
function Picks({ label, items, on, onToggle }: { label: string; items: typeof INCLUDE; on: Kind[]; onToggle: (k: Kind) => void }) {
  return (
    <View style={styles.picks}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.pickRow}>
        {items.map((i) => {
          const picked = on.includes(i.kind);
          return <Pressable key={i.kind} onPress={() => onToggle(i.kind)} accessibilityRole="checkbox" accessibilityState={{ checked: picked }} aria-checked={picked} style={[styles.pick, picked && styles.picked]} testID={`tally-kind-${i.kind}`}><Text style={[styles.pickText, picked && styles.b]}>{i.label}</Text></Pressable>;
        })}
      </View>
    </View>
  );
}

// Files of bills and payments for Tally, one for each kind. A record goes in a file once; the accountant then writes
// how many Tally took, and reverses there what was cancelled here later.
export function TallyScreen({ navigation }: Props) {
  const phone = !useWide(600);
  const wide = useWide(1000);
  const { data, error, reload } = useData(useCallback(() => api<Exp[]>('/tally/exports'), []));
  const reversals = useData(useCallback(async () => {
    const lists = await Promise.all((['expense-reversals', 'supplier-payment-reversals'] as const).map(async (path) => (await api<Omit<Reversal, 'path'>[]>(`/tally/${path}`)).map((r) => ({ ...r, path }))));
    return lists.flat();
  }, []));
  const docReversals = useData(useCallback(() => api<DocReversal[]>('/tally/reversals'), []));
  const [from, setFrom] = useState(`${todayLocal().slice(0, 8)}01`);
  const [to, setTo] = useState(todayLocal());
  const dates = DAY.test(from) && DAY.test(to) && from <= to;
  const preview = useData(useCallback(() => (dates ? api<Preview>(`/tally/preview?from=${from}&to=${to}`) : Promise.resolve(null)), [dates, from, to]));
  const { busy, problem, run, setProblem } = useAction(() => { void reload(); void reversals.reload(); void docReversals.reload(); void preview.reload(); });
  const [on, setOn] = useState<Kind[]>(['sales', 'purchase', 'receipt', 'supplier_payment']);
  const [opened, setOpened] = useState<Exp | null>(null);
  const [imported, setImported] = useState('');
  const [again, setAgain] = useState<string | null>(null); // the reason, while the "make again" window is open

  if (error) return <AppScreen title="Send To Tally" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  const counts = preview.error ? null : preview.data;
  const chosen = ALL.filter((x) => on.includes(x.kind));
  const ready = chosen.reduce((n, x) => n + (counts?.[x.kind].ready ?? 0), 0);
  const done = chosen.reduce((n, x) => n + (counts?.[x.kind].done ?? 0), 0);
  const download = async (e: Pick<Exp, 'id' | 'kind' | 'from' | 'to'>) => { if (!saveBlob(await apiBlob(`/tally/exports/${e.id}/file`), fileName(e))) throw new Error('The file is made. Open this page on the web to download it.'); };
  // One file for each kind chosen. A kind with nothing in it is passed over; the others are still made.
  const make = (reason?: string) => run('make', async () => {
    let made = 0;
    let nothing: unknown;
    for (const { kind } of chosen) {
      if (counts && !(reason ? counts[kind].ready + counts[kind].done : counts[kind].ready)) continue;
      try {
        const e = await api<{ id: string }>('/tally/exports', { method: 'POST', body: { kind, from, to, ...(reason ? { reexport: true, reason } : {}) } });
        made += 1;
        await download({ id: e.id, kind, from, to });
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code !== 'NOTHING_TO_EXPORT' && code !== 'ALREADY_EXPORTED') { void reload(); void preview.reload(); throw e; } // the files before this one are made
        nothing = e;
      }
    }
    if (!made) throw nothing ?? new Error(done ? 'Everything in these dates is already in a file. Use Make Again to send it once more.' : 'Nothing to send in these dates.');
  });
  const makeAgain = async () => {
    if ((again ?? '').trim().length < 3) return setProblem('Write why it is made again');
    if (await make((again ?? '').trim())) setAgain(null);
  };
  const confirm = async () => {
    const importedCount = parseNumber(imported);
    if (!opened || importedCount === null) return setProblem('Write how many records Tally took');
    if (await run('confirm', () => api(`/tally/exports/${opened.id}/confirm`, { method: 'POST', body: { importedCount } }))) setOpened(null);
  };
  const open = (e: Exp) => { setProblem(''); setImported(e.status === 'generated' ? String(e.vouchers) : ''); setOpened(e); };
  const openButton = (e: Exp) => <Button title="Open" variant="outline" onPress={() => open(e)} testID={`tally-open-${e.id}`} />;
  const cols: Column<Exp>[] = [
    { key: 'file', label: 'Files Made Before', width: 180, render: (e) => <Fill><Two title={period(e)} sub={`${lineOf(e.kind)}, made ${dayMonth(e.createdAt)}`} /></Fill> },
    { key: 'records', label: 'Records', width: 70, align: 'right', render: (e) => String(e.vouchers) },
    { key: 'in', label: 'In Tally', width: 95, render: (e) => <InTally e={e} /> },
    { key: 'open', label: '', width: 80, render: openButton },
  ];
  const reverse = [
    ...(docReversals.data ?? []).map((r) => ({ key: r.refKey, title: `${r.type} ${r.number}, ${rupees(r.amount)}`, sub: `Cancelled ${formatDate(r.cancelledAt)}, ${r.reason}`, id: `tally-doc-reversal-${r.number}`, act: () => api('/tally/reversals/done', { method: 'POST', body: { refKey: r.refKey } }) })),
    ...(reversals.data ?? []).map((r) => ({ key: r.id, title: `${r.number}, ${rupees(r.amount)}`, sub: `Paid ${formatDate(r.paidDate)}, cancelled: ${r.reason}`, id: `tally-reversal-${r.number}`, act: () => api(`/tally/${r.path}/${r.id}/done`, { method: 'POST' }) })),
  ];
  const main = <Button title="Make File" icon="download" onPress={() => void make()} loading={busy === 'make' && again === null} disabled={!chosen.length || !dates || Boolean(busy)} testID="tally-create" style={phone ? styles.flex : undefined} />;

  return (
    <AppScreen title="Send To Tally" onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : main} footer={phone ? main : undefined} testID="tally-screen">
      <HubTabs hub="finance" />
      {problem && !opened && again === null ? <ErrorBanner message={problem} testID="tally-problem" /> : null}
      {reverse.length ? (
        <List title="Reverse These In Tally" testID="tally-reversals" items={reverse.map((r) => ({ key: r.key, title: r.title, sub: `${r.sub}. It was sent to Tally before it was cancelled.`, right: <Button title="Done" variant="outline" onPress={() => void run(`rev-${r.key}`, r.act)} loading={busy === `rev-${r.key}`} />, testID: r.id }))} />
      ) : null}
      <View style={[styles.cols, wide && styles.wide]}>
        <View style={wide && styles.col}>
          <Panel title="What To Send">
            <FormGrid><DateField label="From" value={from} onChange={setFrom} testID="tally-from" /><DateField label="To" value={to} onChange={setTo} testID="tally-to" /></FormGrid>
            <Picks label="Include" items={INCLUDE} on={on} onToggle={(k) => setOn((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))} />
            <Picks label="Also" items={ALSO} on={on} onToggle={(k) => setOn((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))} />
            {counts ? <Lines testID="tally-ready" items={[...chosen.map((x) => ({ label: x.line, value: String(counts[x.kind].ready), sub: counts[x.kind].done ? `${counts[x.kind].done} already in a file` : undefined })), { label: 'Records ready', value: String(ready) }]} /> : null}
            <Text style={styles.muted}>One file for each kind. A record goes to Tally only once.</Text>
          </Panel>
        </View>
        <View style={wide && styles.col}>
          {data ? <DataTable columns={cols} rows={data} keyOf={(e) => e.id} testID="tally-files" onRowPress={open} rowTestID={(e) => `tally-${e.id}`} empty="Files you make will show here. Choose the dates and press Make File." phoneRow={(e) => ({ title: period(e), sub: `${lineOf(e.kind)}, ${e.vouchers} records, made ${dayMonth(e.createdAt)}`, right: <InTally e={e} />, extra: openButton(e) })} /> : <ActivityIndicator />}
          <Panel title="More">
            <Row>
              <Button title="Names For Tally" icon="download" variant="outline" onPress={() => void run('masters', async () => { if (!saveBlob(await apiBlob('/tally/masters'), brandFile('tally-masters.xml'))) throw new Error('Open this page on the web to download it.'); })} loading={busy === 'masters'} testID="tally-masters" />
              <Button title="Make Again" icon="undo" variant="outline" onPress={() => { setProblem(''); setAgain(''); }} disabled={!chosen.length || !dates} testID="tally-again" />
            </Row>
            <Text style={styles.muted}>Put the names file in Tally once, before the first file. It has the clients, suppliers and the GST names for each rate.</Text>
          </Panel>
        </View>
      </View>
      {opened ? (
        <Dialog title={period(opened)} help={`${lineOf(opened.kind)}, made ${dayMonth(opened.createdAt)}`} onClose={() => setOpened(null)} testID="tally-file"
          footer={<><Button title="Download" icon="download" variant="outline" onPress={() => void run('download', () => download(opened))} loading={busy === 'download'} testID="tally-download" />{opened.status === 'generated' ? <Button title="It Is In Tally" onPress={() => void confirm()} loading={busy === 'confirm'} testID="tally-confirm" /> : <Button title="Close" variant="outline" onPress={() => setOpened(null)} />}</>}>
          <Lines items={[{ label: 'Records', value: String(opened.vouchers) }, { label: 'Total', value: rupees(opened.total) }, ...(opened.confirmation ? [{ label: 'Tally took', value: String(opened.confirmation.importedCount) }] : []), ...(opened.reexportReason ? [{ label: 'Made again', value: opened.reexportReason }] : [])]} />
          {opened.status === 'generated' ? <TextField label="How many records Tally took" value={imported} onChangeText={setImported} keyboardType="number-pad" testID="tally-imported" /> : null}
          {problem ? <ErrorBanner message={problem} testID="tally-problem" /> : null}
        </Dialog>
      ) : null}
      {again !== null ? (
        <Dialog title="Make Again" help="The same records go in a new file. The earlier file is marked Made Again, do not put both in Tally." onClose={() => setAgain(null)}
          footer={<><Button title="Close" variant="outline" onPress={() => setAgain(null)} /><Button title="Make File" onPress={() => void makeAgain()} loading={busy === 'make'} testID="tally-again-save" /></>}>
          <TextField label="Why" value={again} onChangeText={setAgain} testID="tally-reason" />
          {problem ? <ErrorBanner message={problem} testID="tally-problem" /> : null}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cols: { gap: 14 },
  wide: { flexDirection: 'row', alignItems: 'flex-start' },
  col: { flex: 1, minWidth: 0, gap: 14 },
  picks: { gap: 6 },
  label: { fontSize: 15, fontWeight: '500', color: colors.textMuted },
  pickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pick: { flexGrow: 1, minHeight: 44, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  picked: { borderColor: colors.primary, backgroundColor: colors.primarySoft, boxShadow: `inset 0 0 0 1px ${colors.primary}` },
  pickText: { fontSize: 15, color: colors.text },
  b: { fontWeight: '600' },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
