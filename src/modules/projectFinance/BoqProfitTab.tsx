import { useCallback } from 'react';
import { Text, View } from 'react-native';
import { saveBlob } from '../../shared/download';
import { formatMoney } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { ErrorBanner } from '../../shared/ui/Banner';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorState } from '../../shared/ui/ErrorState';
import { s, useAction, useData } from '../inventory/ui';
import { pct, projectFinanceApi, type ProfitLine } from './projectFinanceApi';

const COLS: Column<ProfitLine>[] = [
  { key: 'item', label: 'Item', width: 170, render: (l) => `${l.serialNo} ${l.description}${l.tendered ? '' : ', additional work'}` },
  { key: 'boq', label: 'BOQ Amount', width: 112, align: 'right', render: (l) => formatMoney(l.revenue) },
  { key: 'plan', label: 'Planned Cost', width: 104, align: 'right', render: (l) => formatMoney(l.estimatedCost) },
  {
    key: 'actual', label: 'Spent', width: 250,
    render: (l) => (
      <View testID={`profit-actual-${l.serialNo}`}>
        <Text style={l.overrun ? s.danger : s.title}>{formatMoney(l.actualCost)}</Text>
        <Text style={s.muted}>Material {formatMoney(l.actual.material)}{l.actual.extraMaterial ? ` (extra ${formatMoney(l.actual.extraMaterial)})` : ''}, contractor {formatMoney(l.actual.subcontract)}, shared {formatMoney(l.actual.allocated)}</Text>
        {l.overrun ? <Text style={s.danger}>Over the plan by {formatMoney(l.overrunBy)}</Text> : null}
      </View>
    ),
  },
  { key: 'billed', label: 'Billed', width: 112, align: 'right', render: (l) => formatMoney(l.billed) },
  { key: 'profit', label: 'Expected Profit', width: 130, align: 'right', render: (l) => <Text style={[l.forecastMargin < 0 ? s.danger : s.title, { textAlign: 'right' }]}>{formatMoney(l.forecastMargin)}{'\n'}({pct(l.forecastMarginPct)})</Text> },
];

// 3F: per BOQ line estimated vs actual cost (material incl. extras, certified subcontract, shared costs) vs billed.
export function BoqProfitTab({ id }: { id: string }) {
  const fetcher = useCallback(() => projectFinanceApi.boqProfitability(id), [id]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => undefined);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;
  const t = data.totals;
  const excel = () => run('xlsx', async () => { if (!saveBlob(await projectFinanceApi.boqProfitabilityExcel(id), 'profit-of-each-item.xlsx')) setProblem('Open this on the web to download the Excel file.'); });
  return (
    <View style={s.list} testID="pf-lines">
      {problem ? <ErrorBanner message={problem} /> : null}
      <View style={s.row}>
        <Text style={[s.title, s.cell]} testID="profit-total">BOQ {formatMoney(t.revenue)}, planned cost {formatMoney(t.estimatedCost)}, spent {formatMoney(t.actualCost)}, billed {formatMoney(t.billed)}, expected profit {formatMoney(t.forecastMargin)} ({pct(t.forecastMarginPct)})</Text>
        <Button title="Excel" icon="download" variant="outline" onPress={() => void excel()} loading={busy === 'xlsx'} testID="profit-excel" />
      </View>
      {t.overrunLines ? <ErrorBanner message={`${t.overrunLines} BOQ item${t.overrunLines === 1 ? ' has' : 's have'} cost more than planned.`} /> : null}
      <DataTable columns={COLS} rows={data.lines} keyOf={(l) => l.workOrderItemId} testID="profit" rowTestID={(l) => `profit-line-${l.serialNo}`} empty="The profit of each item will appear here once the BOQ is added." />
      <Text style={s.muted}>{data.rule}</Text>
    </View>
  );
}
