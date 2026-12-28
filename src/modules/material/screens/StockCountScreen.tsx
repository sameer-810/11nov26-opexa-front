import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatDateTime, formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { submitOrQueue } from '../../../shared/offline/outbox';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, Panel, Split } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, QtyBox, type Act } from '../../inventory/blocks';
import { useData } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';
import { receivingApi } from '../../receiving/api/receivingApi';
import { canRecordAtSite } from '../../receiving/canRecord';
import type { MaterialRow } from '../../receiving/types';
import { materialApi } from '../api/materialApi';
import type { StockCount } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'StockCount'>;
type Entry = { counted: string; reason: string };
const signed = (n: number, unit: string) => `${n > 0 ? '+' : ''}${formatNumber(n)} ${unit}`;

// Counting what is really lying at the project, against what the app says.
export function StockCountScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  // Enter moves through the quantity boxes, row after row (it only moves the cursor).
  const nav = useEnterNav();
  const fetcher = useCallback(async () => {
    const [m, counts, p] = await Promise.all([receivingApi.material(id), materialApi.counts(id), projectApi.get(id)]);
    // Only items that ever came to site need counting.
    return { rows: m.items.filter((r) => r.netSupplied > 0 || r.atSite !== 0), counts, mayCount: canRecordAtSite(user, p.memberIds) };
  }, [id, user]);
  const { data, error: loadError, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  const [counting, setCounting] = useState(false);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [note, setNote] = useState('');
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(route.params.countId ?? null);

  const back = () => (counting ? setCounting(false) : navigation.navigate('ProjectDetail', { id }));
  if (!data) return <AppScreen title="Count Project Store" onBack={back} testID="stock-count-screen">{loadError ? <ErrorState message={loadError} onRetry={reload} /> : <ActivityIndicator />}</AppScreen>;

  const { rows, counts, mayCount } = data;
  const start = () => {
    setEntries(Object.fromEntries(rows.map((r) => [r.workOrderItemId, { counted: String(Math.max(0, r.atSite)), reason: '' }])));
    setCounting(true);
    setError('');
  };
  const set = (r: MaterialRow, k: keyof Entry) => (v: string) => setEntries((e) => ({ ...e, [r.workOrderItemId]: { ...e[r.workOrderItemId], [k]: v } }));
  const diffOf = (r: MaterialRow) => { const n = parseNumber(entries[r.workOrderItemId]?.counted ?? ''); return n === null ? 0 : n - r.atSite; };

  const save = async () => {
    setError('');
    const errs: Record<string, string> = {};
    const lines = rows.map((r) => {
      const e = entries[r.workOrderItemId];
      const n = parseNumber(e?.counted ?? '');
      if (n === null || n < 0) errs[r.workOrderItemId] = 'Write what you counted';
      else if (n !== r.atSite && e.reason.trim().length < 3) errs[r.workOrderItemId] = 'The count is different, say why';
      return { workOrderItemId: r.workOrderItemId, countedQty: n ?? 0, reason: e?.reason.trim() || undefined };
    });
    setLineErrors(errs);
    if (Object.keys(errs).length) return setError('Please check the marked items');
    setBusy(true);
    try {
      const r = await submitOrQueue<StockCount>('Stock count', 'POST', `/projects/${id}/stock-counts`, { note: note.trim() || undefined, lines });
      setCounting(false);
      if (r.queued) setError('No network. The count is saved on this phone and will be sent when you are back online.');
      else setOpen(r.data.id);
      setNote('');
      void reload();
    } catch (e) {
      if (e instanceof ApiError) {
        setLineErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
        setError(e.message);
      } else setError('Something went wrong');
    }
    setBusy(false);
  };

  const box = (r: MaterialRow) => <QtyBox {...nav.cell(rows.indexOf(r), 0)} label={`Counted, ${r.description}, in ${r.unit}`} value={entries[r.workOrderItemId]?.counted ?? ''} onChangeText={set(r, 'counted')} bad={diffOf(r) !== 0} testID={`sc-count-${r.serialNo}`} />;
  const why = (r: MaterialRow) => (counting && (diffOf(r) !== 0 || lineErrors[r.workOrderItemId]) ? (
    <View>
      {diffOf(r) !== 0 ? <TextField {...nav.cell(rows.indexOf(r), 1)} label="Why Is It Different" value={entries[r.workOrderItemId]?.reason ?? ''} onChangeText={set(r, 'reason')} placeholder="Example: broken, missing" testID={`sc-reason-${r.serialNo}`} /> : null}
      {lineErrors[r.workOrderItemId] ? <Text style={b.bad}>{lineErrors[r.workOrderItemId]}</Text> : null}
    </View>
  ) : null);
  const columns: Column<MaterialRow>[] = [
    { key: 'item', label: 'Item', width: 260, render: (r) => <View style={b.list}><Text style={b.text}>{r.serialNo} {r.description}</Text>{why(r)}</View> },
    { key: 'came', label: 'Came', width: 100, align: 'right', render: (r) => formatNumber(r.received + r.localPurchased + r.transferredIn) },
    { key: 'fixed', label: 'Given', width: 100, align: 'right', render: (r) => formatNumber(r.installed) },
    { key: 'app', label: 'App Says', width: 110, align: 'right', render: (r) => `${formatNumber(r.atSite)} ${r.unit}` },
    { key: 'count', label: 'Counted', width: 110, align: 'right', hidden: !counting, render: box },
    { key: 'diff', label: 'Difference', width: 110, align: 'right', hidden: !counting, render: (r) => (diffOf(r) ? signed(diffOf(r), r.unit) : 'None') },
  ];
  const actions: Act[] = counting
    ? [{ title: 'Cancel', onPress: () => setCounting(false), testID: 'sc-cancel' }, { title: 'Save Count', icon: 'check', primary: true, onPress: () => void save(), loading: busy, testID: 'sc-save' }]
    : mayCount && rows.length ? [{ title: 'Start A Count', primary: true, onPress: start, testID: 'sc-start' }] : [];
  const offBy = (c: StockCount) => c.lines.filter((l) => l.variance !== 0);

  return (
    <ActionPage title="Count Project Store" onBack={back} testID="stock-count-screen" actions={actions}>
      {error ? <ErrorBanner message={error} testID="sc-error" /> : null}
      <Split
        main={<DataTable testID="sc-items" columns={columns} rows={rows} keyOf={(r) => r.workOrderItemId} rowTestID={(r) => `sc-line-${r.serialNo}`} empty="Nothing has come to this project yet."
          phoneRow={(r) => ({ title: r.description, sub: `App says ${formatNumber(r.atSite)} ${r.unit}${counting && diffOf(r) ? `, ${signed(diffOf(r), r.unit)}` : ''}`, right: counting ? box(r) : `${formatNumber(r.atSite)} ${r.unit}`, extra: why(r) })} />}
        side={(
          <>
            {counting ? <Panel title="This Count"><Text style={b.text}>The boxes start with what the app says. Change only what is different.</Text><TextField label="Note" value={note} onChangeText={setNote} placeholder="Optional" testID="sc-note" /></Panel> : null}
            <Panel title="Counted Before">
              {counts.length ? null : <Text style={b.small}>Not counted yet.</Text>}
              {counts.map((c) => {
                const off = offBy(c);
                return (
                  <View key={c.id} testID={`sc-${c.number}`}>
                    <Lines items={[{ label: c.number, sub: [formatDateTime(c.countedAt), c.createdBy?.name, c.note, c.adjustmentId && 'sent for approval'].filter(Boolean).join(', '), value: off.length ? `${off.length} Different${c.varianceValue !== undefined ? `, ${formatMoney(c.varianceValue)}` : ''}` : 'All Matched', bad: off.length > 0, onPress: () => setOpen(open === c.id ? null : c.id), testID: `sc-open-${c.number}` }]} />
                    {open === c.id ? <Lines items={c.lines.map((l) => ({ label: `${l.serialNo} ${l.description}`, sub: [`App ${formatNumber(l.expectedQty)}, counted ${formatNumber(l.countedQty)}`, l.variance ? l.reason : ''].filter(Boolean).join('. '), value: l.variance ? signed(l.variance, l.unit) : 'Same', bad: l.variance !== 0 }))} /> : null}
                  </View>
                );
              })}
            </Panel>
          </>
        )}
      />
    </ActionPage>
  );
}
