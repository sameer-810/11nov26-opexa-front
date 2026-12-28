import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { formatDate, formatMoney, todayLocal } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Panel, Two } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { projectApi } from '../../project/api/projectApi';
import { inventoryApi } from '../api/inventoryApi';
import { ActionPage, b, DateBox } from '../blocks';
import type { StockCount } from '../types';
import { useAction, useData } from '../ui';
import { COUNT_HELP, COUNT_STATUS, CountSheet } from './CountSheet';

const SCOPES = [{ value: 'all', label: 'Everything In Stock' }, { value: 'category', label: 'One Category' }];
const chip = (c: StockCount) => <StatusChip label={COUNT_STATUS[c.status].label} tone={COUNT_STATUS[c.status].tone} />;
const COLUMNS: Column<StockCount>[] = [
  { key: 'where', label: 'Counted At', width: 220, render: (c) => <Two title={c.location.name} sub={c.number} /> },
  { key: 'date', label: 'Date', width: 110, render: (c) => formatDate(c.countDate) },
  { key: 'by', label: 'By', width: 130, render: (c) => c.countedBy.name },
  { key: 'counted', label: 'Counted', width: 100, render: (c) => `${c.totals.counted} of ${c.totals.lines}` },
  { key: 'differ', label: 'Different', width: 90, align: 'right', render: (c) => String(c.totals.withVariance) },
  { key: 'net', label: 'Net Difference', width: 120, align: 'right', render: (c) => formatMoney(c.totals.netValue) },
  { key: 'status', label: 'Status', width: 150, render: chip },
];

// Count what is really in a main store or a project store, and compare it with the app.
export function CountsTab({ openId, onOpen, onBack }: { openId: string; onOpen: (id: string) => void; onBack: () => void }) {
  return openId ? <CountSheet id={openId} onClose={() => onOpen('')} /> : <Counts onOpen={onOpen} onBack={onBack} />;
}

function Counts({ onOpen, onBack }: { onOpen: (id: string) => void; onBack: () => void }) {
  const fetcher = useCallback(async () => {
    const [counts, warehouses, projects] = await Promise.all([inventoryApi.counts(), inventoryApi.warehouses(), projectApi.list().catch(() => [])]);
    return { counts, warehouses, projects: projects.filter((p) => p.status !== 'closed') };
  }, []);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => undefined);
  const [kind, setKind] = useState<'warehouse' | 'site'>('warehouse');
  const [where, setWhere] = useState('');
  const [scope, setScope] = useState<'all' | 'category'>('all');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(todayLocal());

  const stores = (data?.warehouses ?? []).filter((w) => w.isActive).map((w) => ({ value: w.id, label: w.label }));
  const start = () => run('start', async () => {
    const c = await inventoryApi.startCount({ location: { kind, id: where }, countDate: date, scope: scope === 'category' ? { type: 'category', category: category.trim() } : { type: 'all' } });
    onOpen(c.id);
  });

  return (
    <ActionPage title="Count Stock" help={COUNT_HELP} onBack={onBack} testID="store-screen" actions={[]}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      <Panel title="Start A New Count" note="The app remembers today’s stock of every item. One count at a time for each store." testID="counts-tab" footer={<Button title="Start Count" icon="clipboard" onPress={() => void start()} disabled={!where} loading={busy === 'start'} testID="count-start" style={b.self} />}>
        <FormGrid>
          <ChoiceChips label="Count In" options={[{ value: 'warehouse', label: 'Main Store' }, { value: 'site', label: 'Project Store' }]} value={kind} onChange={(v) => { setKind(v as typeof kind); setWhere(''); }} testID="count-kind" />
          {kind === 'warehouse' ? <ChoiceChips label="Main Store" options={stores} value={where} onChange={setWhere} testID="count-location" />
            : <SelectField label="Project" options={(data?.projects ?? []).map((p) => ({ value: p.id, label: p.name }))} value={where} onChange={setWhere} testID="count-location" />}
          <ChoiceChips label="Materials" options={SCOPES} value={scope} onChange={(v) => setScope(v as typeof scope)} testID="count-scope" />
          <DateBox label="Date" value={date} onChange={setDate} testID="count-date" />
          {scope === 'category' ? <TextField label="Category" value={category} onChangeText={setCategory} testID="count-category" /> : null}
        </FormGrid>
      </Panel>
      {data ? <DataTable testID="counts-table" columns={COLUMNS} rows={data.counts} keyOf={(c) => c.id} onRowPress={(c) => onOpen(c.id)} rowTestID={(c) => `count-open-${c.number}`} empty="No stock counts yet." phoneRow={(c) => ({ title: c.location.name, sub: `${c.number}, ${formatDate(c.countDate)}, ${c.totals.counted} of ${c.totals.lines} counted`, right: chip(c) })} /> : null}
    </ActionPage>
  );
}
