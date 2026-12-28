import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { saveBlob } from '../../shared/download';
import { formatMoney, formatNumber } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { Panel } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { StatusChip } from '../../shared/ui/StatusChip';
import { s, useAction, useData } from '../inventory/ui';
import { projectFinanceApi, type ExtraMaterialReport, type ExtraRequestLine } from './projectFinanceApi';

const BILLABLE = { billable: { label: 'Billed To Client', tone: 'success' }, partly_billable: { label: 'Part Billed', tone: 'warning' }, non_billable: { label: 'Not Billed', tone: 'neutral' } } as const;

type Options = NonNullable<ExtraMaterialReport['extraWorkOptions']>;

// One request line: billed through an extra-work item, or not; the purchaser / PM links or unlinks it.
function RequestLink({ q, options, canLink, busy, onLink }: { q: ExtraRequestLine; options: Options; canLink: boolean; busy: boolean; onLink: (extraWorkItemId: string | null) => void }) {
  const [picking, setPicking] = useState(false);
  return (
    <View style={s.row} testID={`extras-req-${q.lineId}`}>
      <Text style={s.muted}>{q.number}, {formatNumber(q.qty)}{q.extraWorkSerialNo ? `, billed in ${q.extraWorkSerialNo}` : ', not billed'}</Text>
      {canLink && q.extraWorkItemId ? <Button title="Do Not Bill" variant="outline" loading={busy} onPress={() => onLink(null)} testID={`extras-unlink-${q.lineId}`} /> : null}
      {canLink && !q.extraWorkItemId && options.length && !picking ? <Button title="Bill To Client" variant="outline" onPress={() => setPicking(true)} testID={`extras-mark-${q.lineId}`} /> : null}
      {picking ? <SelectField label="Bill In Which Additional Work" options={options.map((o) => ({ value: o.id, label: `${o.serialNo}. ${o.description.slice(0, 30)}` }))} value="" onChange={(v) => { setPicking(false); onLink(v); }} testID={`extras-pick-${q.lineId}`} /> : null}
    </View>
  );
}

// Q21: extra (package) material bought against each BOQ line: request -> order -> receipt -> issue -> use, and its cost.
export function ExtraMaterialsTab({ id, canLink }: { id: string; canLink: boolean }) {
  const fetcher = useCallback(() => projectFinanceApi.extraMaterials(id), [id]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;
  const options = data.extraWorkOptions ?? [];
  const link = (q: ExtraRequestLine, extraWorkItemId: string | null) => run(`link-${q.lineId}`, () => projectFinanceApi.linkExtraMaterial(id, { requisitionId: q.requisitionId, lineId: q.lineId, extraWorkItemId }));
  const excel = () => run('xlsx', async () => { if (!saveBlob(await projectFinanceApi.extraMaterialsExcel(id), 'extra-materials.xlsx')) setProblem('Open this on the web to download the Excel file.'); });
  return (
    <View style={s.list} testID="pf-extras">
      {problem ? <ErrorBanner message={problem} /> : null}
      <View style={s.row}>
        <Text style={[s.title, s.cell]} testID="extras-total">Extra material {formatMoney(data.totals.cost)}, billed to the client {formatMoney(data.totals.billableCost)}, not billed {formatMoney(data.totals.nonBillableCost)}</Text>
        <Button title="Excel" icon="download" variant="outline" onPress={() => void excel()} loading={busy === 'xlsx'} testID="extras-excel" />
      </View>
      <Text style={s.muted}>Extra material is billed to the client only when it is joined to approved additional work. Its cost stays on the BOQ item it was bought for.</Text>
      {data.lines.map((l) => (
        <Panel key={l.workOrderItemId} title={`${l.serialNo} ${l.description}`} right={<Text style={s.title}>{formatMoney(l.cost)}</Text>} testID={`extras-line-${l.serialNo}`}>
          {l.materials.map((m) => (
            <View key={m.materialId} style={s.row}>
              <Text style={[s.muted, s.cell]}>
                {m.name}: asked {formatNumber(m.requested)}, ordered {formatNumber(m.ordered)}, came {formatNumber(m.received)}, with contractor {formatNumber(m.issuedToSubcontractor)}, used {formatNumber(m.consumed)} {m.unit}, cost {formatMoney(m.cost)}
                {m.extraWork.length ? `, billed in ${m.extraWork.join(', ')}` : ''}
              </Text>
              <StatusChip label={BILLABLE[m.billable].label} tone={BILLABLE[m.billable].tone} />
              {(m.requests ?? []).map((q) => <RequestLink key={q.lineId} q={q} options={options} canLink={canLink} busy={busy === `link-${q.lineId}`} onLink={(x) => void link(q, x)} />)}
            </View>
          ))}
        </Panel>
      ))}
      {!data.lines.length ? <Text style={s.muted}>No extra material bought for BOQ items yet.</Text> : null}
    </View>
  );
}
