import { useCallback } from 'react';
import { Text, View } from 'react-native';
import { formatMoney } from '../../shared/format';
import { ErrorBanner } from '../../shared/ui/Banner';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Lines, Panel, Row, Split, Stat } from '../../shared/ui/page';
import { s, useData } from '../inventory/ui';
import { pct, projectFinanceApi, type Cat, type Financials } from './projectFinanceApi';

const money = (key: string, label: string, get: (c: Cat) => number, bad?: (c: Cat) => boolean): Column<Cat> => ({ key, label, width: 130, align: 'right', render: (c) => (bad?.(c) ? <Text style={[s.danger, { textAlign: 'right' }]}>{formatMoney(get(c))}</Text> : formatMoney(get(c))) });
const CATS: Column<Cat>[] = [
  { key: 'key', label: 'Cost', width: 140, render: (c) => (c.key === 'subcontract' ? 'Contractor' : c.key.charAt(0).toUpperCase() + c.key.slice(1)) },
  money('estimate', 'Planned', (c) => c.estimate), money('actual', 'Spent', (c) => c.actual), money('committed', 'Ordered, Not Billed', (c) => c.committed),
  money('forecast', 'Expected At End', (c) => c.forecast, (c) => c.variance > 0),
];
type Line = Financials['lines'][number];
const LINES: Column<Line>[] = [
  { key: 'item', label: 'Item', width: 280, render: (l) => `${l.serialNo} ${l.description}${l.tendered ? '' : ', additional work'}` },
  { key: 'plan', label: 'Planned Material', width: 140, align: 'right', render: (l) => formatMoney(l.estimatedMaterial) },
  { key: 'actual', label: 'Material Used', width: 140, align: 'right', render: (l) => formatMoney(l.actualMaterial) },
  { key: 'extra', label: 'Extra Material In It', width: 140, align: 'right', render: (l) => (l.packageMaterial ? formatMoney(l.packageMaterial) : '—') },
  { key: 'over', label: 'More Than Planned', width: 140, align: 'right', render: (l) => (l.materialVariance > 0 ? <Text style={[s.danger, { textAlign: 'right' }]}>{formatMoney(l.materialVariance)}</Text> : '—') },
];

// Contract value beside planned, real and expected cost.
export function ProfitTab({ id }: { id: string }) {
  const fetcher = useCallback(() => projectFinanceApi.financials(id), [id]);
  const { data: f, error, reload } = useData(fetcher);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!f) return null;
  return (
    <View style={s.list} testID="pf-profit">
      {f.overrun ? <ErrorBanner message="Spent and ordered cost is more than the planned cost." /> : null}
      <Row>
        <Stat label="Contract Value" value={formatMoney(f.revenue.contract)} sub={`BOQ ${formatMoney(f.revenue.tender ?? f.revenue.contract)}, changes ${formatMoney(f.revenue.approvedVariation ?? 0)}`} testID="pf-summary" />
        <Stat label="Planned Cost" value={f.estimate.cost ? formatMoney(f.estimate.cost) : 'Not Written'} sub={f.estimate.cost ? `Planned profit ${pct(f.estimate.marginPct)}` : 'Write it in Planned Cost'} />
        <Stat label="Spent Till Now" value={formatMoney(f.actual.cost)} sub={`Ordered, not billed ${formatMoney(f.committed.cost)}`} />
        <Stat label="Expected Profit" value={pct(f.forecast.marginPct)} sub={`Expected cost ${formatMoney(f.forecast.cost)}`} testID="pf-forecast" />
      </Row>
      <Split
        main={<DataTable columns={CATS} rows={f.categories} keyOf={(c) => c.key} testID="pf-categories" />}
        side={(
          <Panel title="Money On This Project">
            <Lines items={[
              { label: 'Billed to the client', value: formatMoney(f.revenue.billed) },
              { label: 'Profit on what is billed', value: `${formatMoney(f.marginOnBilled.value)}, ${pct(f.marginOnBilled.pct)}`, bad: f.marginOnBilled.value < 0 },
              ...(f.actualMargin ? [{ label: "Profit at today's cost", value: `${formatMoney(f.actualMargin.value)}, ${pct(f.actualMargin.pct)}`, bad: f.actualMargin.value < 0, testID: 'pf-actual-margin' }] : []),
              { label: 'Material used', value: formatMoney(f.consumedMaterial) },
              { label: 'Material at site', value: formatMoney(f.materialAtSite) },
              { label: 'Supplier bills', value: formatMoney(f.supplierInvoiced) },
            ]} />
          </Panel>
        )}
      />
      <Text style={s.title}>Material Of Each BOQ Item</Text>
      <DataTable columns={LINES} rows={f.lines} keyOf={(l) => l.workOrderItemId} testID="pf-material" empty="The material of each BOQ item will appear here once the BOQ is added." />
      {f.notes.map((n) => <Text key={n} style={s.muted}>{n}</Text>)}
    </View>
  );
}
