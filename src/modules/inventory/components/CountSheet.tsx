import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { saveBlob } from '../../../shared/download';
import { formatDate, formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, List, Panel, Progress, QuickLinks, Row, Split, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../api/inventoryApi';
import { ActionPage, b, QtyBox, Stepper, type Act } from '../blocks';
import type { CountLine, StockCount } from '../types';
import { useAction, useData } from '../ui';
import { useIsOwner } from '../../../shared/useIsOwner';

export const COUNT_HELP = 'Count what is really in the store and correct the number in the app.';
export const COUNT_STATUS: Record<StockCount['status'], { label: string; tone: 'success' | 'info' | 'warning' | 'danger' | 'neutral' }> = {
  open: { label: 'Counting', tone: 'info' }, submitted: { label: 'Waiting for approval', tone: 'warning' }, approved: { label: 'Approved, stock updated', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' }, completed: { label: 'Matched the books', tone: 'success' }, cancelled: { label: 'Cancelled', tone: 'neutral' },
};
type Entry = { counted: string; damaged: string; rate: string; reason: string };
const entryOf = (l: CountLine): Entry => ({ counted: l.countedQty === null ? '' : String(l.countedQty), damaged: l.damagedQty ? String(l.damagedQty) : '', rate: l.enteredRate === null ? '' : String(l.enteredRate), reason: l.reason });

// One count: write what is really there, see the difference, send it for approval. The approver decides here too.
export function CountSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const owner = useIsOwner();
  const { user } = useAuth();
  const fetcher = useCallback(() => inventoryApi.count(id), [id]);
  const { data: c, error, reload } = useData(fetcher);
  const [edits, setEdits] = useState<Record<string, Entry>>({});
  const [pos, setAt] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const { busy, problem, run, setProblem } = useAction(() => { setEdits({}); void reload(); });
  const nav = useEnterNav();
  const oneByOne = !useWide(700);
  if (!c) return <ActionPage title="Count Stock" help={COUNT_HELP} onBack={onClose} testID="store-screen" actions={[]}>{error ? <ErrorState message={error} onRetry={reload} /> : <ActivityIndicator />}</ActionPage>;

  const open = c.status === 'open';
  const decider = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.SETTINGS_MANAGE);
  const entry = (l: CountLine) => edits[l.id] ?? entryOf(l);
  const set = (l: CountLine, patch: Partial<Entry>) => setEdits((e) => ({ ...e, [l.id]: { ...entry(l), ...patch } }));
  // Counted good + found broken - what the app says, from the boxes; null until something is counted.
  const gap = (l: CountLine) => { const n = parseNumber(entry(l).counted); return n === null ? null : n + (parseNumber(entry(l).damaged) ?? 0) - l.systemQty; };
  const counted = c.lines.filter((l) => gap(l) !== null);
  const different = counted.filter((l) => gap(l) !== 0);

  const save = async () => {
    const lines: { materialId: string; countedQty: number; damagedQty?: number; rate?: number; reason?: string }[] = [];
    for (const l of c.lines.filter((x) => edits[x.id])) {
      const e = edits[l.id];
      const good = parseNumber(e.counted);
      const damaged = e.damaged.trim() ? parseNumber(e.damaged) : 0;
      if (good === null || good < 0 || damaged === null || damaged < 0) { setProblem(`${l.name}: enter the quantity counted`); return false; }
      const rate = l.systemRate || !e.rate.trim() ? 0 : parseNumber(e.rate);
      if (rate === null || rate < 0) { setProblem(`${l.name}: enter a rate of 0 or more`); return false; }
      lines.push({ materialId: l.materialId, countedQty: good, damagedQty: damaged || undefined, rate: l.systemRate ? undefined : rate, reason: e.reason.trim() || undefined });
    }
    if (!lines.length) { setProblem('Enter at least one counted quantity'); return false; }
    return run('save', () => inventoryApi.saveCount(c.id, lines));
  };
  const submit = async () => { if (!Object.keys(edits).length || await save()) await run('submit', () => inventoryApi.submitCount(c.id)); };
  const decide = (d: 'approved' | 'rejected') => void run(d, () => inventoryApi.decideAdjustment(c.adjustmentId ?? '', d));
  const cancel = async () => {
    if (reason.trim().length < 3) return setProblem('Give the reason for cancelling');
    if (await run('cancel', () => inventoryApi.cancelCount(c.id, reason.trim()))) setCancelling(false);
    return undefined;
  };
  const download = async () => {
    try { if (!saveBlob(await inventoryApi.countExcel(c.id), `${c.number}-variance.xlsx`)) setProblem('Open this on the web to download the report.'); } catch { setProblem('Could not download the report'); }
  };

  const box = (l: CountLine) => (open
    ? <QtyBox {...nav.cell(c.lines.indexOf(l), 0)} label={`You counted, ${l.name}`} value={entry(l).counted} onChangeText={(v) => set(l, { counted: v })} bad={gap(l) !== null && gap(l) !== 0} testID={`count-qty-${l.code}`} />
    : <Text style={[b.bold, b.right]}>{l.countedQty === null ? '-' : formatNumber(l.countedQty)}</Text>);
  const result = (l: CountLine) => {
    const n = gap(l);
    return <Text style={[n ? b.bad : n === 0 ? b.text : b.small, b.right]} testID={n === null ? undefined : `count-var-${l.code}`}>{n === null ? 'Not Yet' : n === 0 ? 'None' : `${n > 0 ? '+' : ''}${formatNumber(n)} ${l.unit}`}</Text>;
  };
  const columns: Column<CountLine>[] = [
    { key: 'item', label: 'Item', width: 280, render: (l) => l.name },
    { key: 'app', label: 'App Says', width: 120, align: 'right', render: (l) => `${formatNumber(l.systemQty)} ${l.unit}` },
    { key: 'box', label: 'You Counted', width: 120, align: 'right', render: box },
    { key: 'gap', label: 'Difference', width: 110, align: 'right', render: result },
  ];

  // One item: anything more than the count that is worth writing down.
  const more = (l: CountLine) => (
    <View key={l.id} style={b.stack} testID={`count-line-${l.code}`}>
      <Text style={b.bold}>{l.name}</Text>
      <Text style={b.small} testID={`count-rate-${l.code}`}>{formatNumber(l.systemQty)} {l.unit} in the app, {l.rate ? `${formatMoney(l.rate)} each` : 'no rate known'}{!l.systemRate && l.enteredRate ? ' (entered)' : ''}</Text>
      {l.variance !== null ? <Text style={b.small} testID={`count-value-${l.code}`}>{formatMoney(l.varianceValue ?? 0)}{l.damagedQty ? `, ${formatNumber(l.damagedQty)} found broken` : ''}{!open && l.reason ? `. ${l.reason}` : ''}</Text> : null}
      {open ? (
        <Row>
          {!l.systemRate ? <View style={b.half}><TextField label="Rate ₹ (no rate known)" value={entry(l).rate} onChangeText={(v) => set(l, { rate: v })} keyboardType="decimal-pad" testID={`count-rate-input-${l.code}`} /></View> : null}
          {c.location.kind === 'warehouse' ? <View style={b.half}><TextField label="Found Broken" value={entry(l).damaged} onChangeText={(v) => set(l, { damaged: v })} keyboardType="decimal-pad" testID={`count-dmg-${l.code}`} /></View> : null}
          <View style={b.half}><TextField label="Why" value={entry(l).reason} onChangeText={(v) => set(l, { reason: v })} maxLength={200} testID={`count-why-${l.code}`} /></View>
        </Row>
      ) : null}
    </View>
  );
  const asks = c.lines.filter((l) => different.includes(l) || !l.systemRate);
  // On a phone one item at a time, starting from the first one not counted.
  const first = c.lines.findIndex((l) => l.countedQty === null);
  const at = pos ?? (first < 0 ? c.lines.length : first);
  const line = c.lines[at];
  const next = async () => { if (!edits[line.id] || await save()) setAt(at + 1); };

  const actions: Act[] = open
    ? oneByOne && line
      ? [{ title: 'Skip', onPress: () => setAt(at + 1), testID: 'count-skip' }, { title: 'Next Item', primary: true, onPress: () => void next(), loading: busy === 'save', testID: 'count-next' }]
      : [{ title: 'Save For Later', onPress: () => void save(), loading: busy === 'save', testID: 'count-save' }, { title: owner ? 'Approve' : 'Send For Approval', primary: true, onPress: () => void submit(), loading: busy === 'submit', testID: 'count-submit' }]
    : c.status === 'submitted' && c.adjustmentId && decider
      ? [{ title: 'Reject', onPress: () => decide('rejected'), testID: 'count-reject' }, { title: 'Approve', primary: true, onPress: () => decide('approved'), loading: busy === 'approved', testID: 'count-approve' }]
      : [];
  const totals = (
    <Panel title={`${counted.length} Of ${c.lines.length} Counted`} right={<StatusChip label={COUNT_STATUS[c.status].label} tone={COUNT_STATUS[c.status].tone} testID="count-status" />}>
      <Progress value={c.lines.length ? (counted.length / c.lines.length) * 100 : 0} label="Items counted" />
      <Lines items={[{ label: 'Same', value: String(counted.length - different.length) }, { label: 'Different', value: String(different.length), bad: different.length > 0 }, { label: 'Left To Count', value: String(c.lines.length - counted.length) }]} />
      <Text style={b.small} testID="count-totals">Short {formatMoney(Math.abs(c.totals.shortValue))}, extra {formatMoney(c.totals.excessValue)}, net {formatMoney(c.totals.netValue)}{c.totals.damagedValue ? `, found broken ${formatMoney(c.totals.damagedValue)}` : ''}</Text>
      {c.status === 'submitted' && !owner ? <Text style={b.small}>All levels above get the message, one of them approves. Then the stock is corrected.</Text> : null}
    </Panel>
  );

  return (
    <ActionPage title="Count Stock" help={COUNT_HELP} subtitle={`${c.location.name}, ${formatDate(c.countDate)}, counted by ${c.countedBy.name}`} onBack={onClose} testID="store-screen" actions={actions}>
      {problem && !cancelling ? <ErrorBanner message={problem} testID="count-problem" /> : null}
      <View testID="count-sheet">
        {open && oneByOne && line ? (
          <View style={b.stack}>
            <Progress value={(counted.length / c.lines.length) * 100} label={`${counted.length} of ${c.lines.length} counted`} />
            <Panel title={line.name} note={`The app says ${formatNumber(line.systemQty)} ${line.unit}`}>
              <Stepper label={`You counted, ${line.name}`} value={entry(line).counted} from={line.systemQty} onChange={(v) => set(line, { counted: v })} bad={Boolean(gap(line))} testID={`count-qty-${line.code}`} />
              <View style={b.center}>{result(line)}</View>
              {gap(line) || !line.systemRate ? more(line) : null}
            </Panel>
            <List title="Just Counted" items={c.lines.slice(0, at).reverse().filter((l) => gap(l) !== null).map((l) => ({ key: l.id, title: l.name, sub: `${entry(l).counted} ${l.unit} counted`, right: result(l), onPress: () => setAt(c.lines.indexOf(l)) }))} empty="Nothing counted yet." />
          </View>
        ) : (
          <Split
            main={<DataTable columns={columns} rows={c.lines} keyOf={(l) => l.id} testID="count-lines" phoneRow={(l) => ({ title: l.name, sub: `App says ${formatNumber(l.systemQty)} ${l.unit}`, right: box(l), extra: result(l) })} />}
            side={(
              <>
                {totals}
                {asks.length ? <Panel title={different.length ? 'Why Is It Different' : 'Rate Not Known'}>{asks.map(more)}</Panel> : null}
                <QuickLinks label="More for this count" items={[{ label: 'All Counts', onPress: onClose, testID: 'count-back' }, { label: 'Download Excel', onPress: () => void download(), testID: 'count-excel' }, ...(open ? [{ label: 'Cancel This Count', onPress: () => { setProblem(''); setCancelling(true); }, testID: 'count-cancel' }] : [])]} />
              </>
            )}
          />
        )}
      </View>
      {cancelling ? (
        <Dialog title="Cancel This Count" onClose={() => setCancelling(false)} footer={<><Button title="Keep Counting" variant="outline" onPress={() => setCancelling(false)} /><Button title="Cancel Count" onPress={() => void cancel()} loading={busy === 'cancel'} testID="count-cancel-save" /></>}>
          <TextField label="Reason" value={reason} onChangeText={setReason} maxLength={300} testID="count-cancel-reason" />
          {problem ? <ErrorBanner message={problem} /> : null}
        </Dialog>
      ) : null}
    </ActionPage>
  );
}
