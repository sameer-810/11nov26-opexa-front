import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { formatMoney, formatNumber, parseNumber } from '../../shared/format';
import { DataTable } from '../../shared/ui/DataTable';
import { AppScreen } from '../../shared/ui/AppScreen';
import { AskedAbove } from '../../shared/ui/AskedAbove';
import { Button } from '../../shared/ui/Button';
import { FormGrid, Lines, Panel, Tabs, useWide } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, canEditBoq, PERMS } from '../../shared/permissions';
import { s, useAction, useData } from '../inventory/ui';
import { AdditionalWorkForm } from './AdditionalWorkForm';
import { BoqProfitTab } from './BoqProfitTab';
import { ChangeRequestsTab } from './ChangeRequestsTab';
import { ExtraMaterialsTab } from './ExtraMaterialsTab';
import { ProfitTab } from './ProfitTab';
import { LINE_CATS, LUMP_CATS, pct, projectFinanceApi } from './projectFinanceApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectFinance'>;

const name = (c: string) => (c === 'subcontract' ? 'Contractor' : c.charAt(0).toUpperCase() + c.slice(1));

function EstimateTab({ id, editable }: { id: string; editable: boolean }) {
  const fetcher = useCallback(() => projectFinanceApi.estimate(id), [id]);
  const { data: e, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => void reload());
  const [vals, setVals] = useState<Record<string, string>>({});
  const [overhead, setOverhead] = useState('');
  const [lump, setLump] = useState<Record<string, string>>({});
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!e) return null;
  const v = (lineId: string, c: string, cur: number) => vals[`${lineId}:${c}`] ?? (cur ? String(cur) : '');
  const save = () => run('save', () => projectFinanceApi.saveEstimate(id, {
    overheadEstimate: parseNumber(overhead) ?? undefined,
    estimateLumpSum: Object.fromEntries(Object.entries(lump).map(([k, t]) => [k, parseNumber(t) ?? 0])),
    lines: e.lines.map((l) => ({ workOrderItemId: l.workOrderItemId, ...Object.fromEntries(LINE_CATS.map((c) => [c, parseNumber(v(l.workOrderItemId, c, l.perUnit[c] ?? 0)) ?? 0])) })),
  }));
  return (
    <View style={s.list} testID="pf-estimate">
      {problem ? <ErrorBanner message={problem} /> : null}
      <View style={s.row}>
        <Text style={[s.title, s.cell]} testID="pf-est-summary">Planned cost {formatMoney(e.cost)}, contract {formatMoney(e.revenue)}, profit {formatMoney(e.margin)} ({pct(e.marginPct)})</Text>
        {editable ? <Button title="Save Planned Cost" onPress={save} loading={busy === 'save'} testID="est-save" /> : null}
      </View>
      {editable ? null : <Text style={s.muted} testID="est-readonly">You can read this page. The project manager or a person who changes the BOQ writes the planned cost.</Text>}
      <Panel title="For The Whole Project" note="Cost that does not belong to one BOQ item, like transport.">
        <FormGrid columns={4}>
          <TextField label="Overheads (₹)" value={overhead || (e.overheadEstimate ? String(e.overheadEstimate) : '')} onChangeText={setOverhead} keyboardType="decimal-pad" editable={editable} />
          {LUMP_CATS.map((c) => <TextField key={c} label={`${name(c)} (₹)`} value={lump[c] ?? (e.lumpSum?.[c] ? String(e.lumpSum[c]) : '')} onChangeText={(t) => setLump((x) => ({ ...x, [c]: t }))} keyboardType="decimal-pad" editable={editable} testID={`est-lump-${c}`} />)}
        </FormGrid>
      </Panel>
      {e.lines.map((l) => (
        <Panel key={l.workOrderItemId} title={`${l.serialNo} ${l.description}`} note={`${formatNumber(l.quantity)} ${l.unit}, price ${formatMoney(l.rate)}. Write the cost of one ${l.unit}.`}
          right={<Text style={l.margin < 0 ? s.danger : s.muted}>Cost {formatMoney(l.totalCost)}, profit {formatMoney(l.margin)} ({pct(l.marginPct)})</Text>}>
          <FormGrid columns={7}>{LINE_CATS.map((c) => <TextField key={c} label={name(c)} value={v(l.workOrderItemId, c, l.perUnit[c] ?? 0)} onChangeText={(t) => setVals((x) => ({ ...x, [`${l.workOrderItemId}:${c}`]: t }))} keyboardType="decimal-pad" editable={editable} testID={`est-${l.serialNo}-${c}`} />)}</FormGrid>
        </Panel>
      ))}
    </View>
  );
}

function BoqChanges({ id }: { id: string }) {
  const owner = useAuth().user?.role === 'owner';
  const fetcher = useCallback(async () => {
    const [reg, revs, est, crs] = await Promise.all([projectFinanceApi.regularisation(id), projectFinanceApi.revisions(id), projectFinanceApi.estimate(id), projectFinanceApi.changeRequests(id)]);
    return { reg, revs, est, crs };
  }, [id]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => void reload());
  const [refs, setRefs] = useState<Record<string, string>>({});
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;
  return (
    <View style={s.list} testID="pf-boq">
      {problem ? <ErrorBanner message={problem} /> : null}
      <View style={s.row}>
        <StatusChip label={data.est.boqLocked ? `BOQ Approved, Change ${data.est.boqRevision}` : 'BOQ Not Approved Yet'} tone={data.est.boqLocked ? 'success' : 'warning'} />
        {!data.est.boqLocked ? <Button title={owner ? 'Approve BOQ' : 'Send BOQ For Approval'} onPress={() => run('lock', () => projectFinanceApi.lock(id))} testID="boq-lock" /> : null}
      </View>
      {!owner && !data.est.boqLocked ? <AskedAbove testID="pf-boq-asked" /> : null}
      <DataTable testID="pf-over-boq" rows={data.reg.rows.filter((r) => !r.tendered || r.excess > 0)} keyOf={(r) => r.workOrderItemId} empty="No work is more than the BOQ." columns={[
        { key: 'item', label: 'Work More Than The BOQ', width: 260, render: (r) => `${r.serialNo} ${r.description}` },
        { key: 'qty', label: 'Quantity', width: 260, render: (r) => `BOQ ${formatNumber(r.boqQty)}, done ${formatNumber(r.executed)}, billed ${formatNumber(r.billed)} ${r.unit}` },
        { key: 'status', label: 'Status', width: 220, render: (r) => [r.status, r.clientApprovalRef].filter(Boolean).join(', ') },
        { key: 'act', label: '', width: 330, noExport: true, render: (r) => (r.status.endsWith('awaiting client confirmation') ? (
          <View style={s.row}>
            <View style={s.cell}><TextField label="Client Approval Number" value={refs[r.workOrderItemId] ?? ''} onChangeText={(t) => setRefs((x) => ({ ...x, [r.workOrderItemId]: t }))} /></View>
            <Button title="Client Agreed" variant="outline" onPress={() => run(`r-${r.workOrderItemId}`, () => projectFinanceApi.regularise(id, r.workOrderItemId, refs[r.workOrderItemId] ?? ''))} />
          </View>
        ) : null) },
      ]} />
      <AdditionalWorkForm projectId={id} showRate changeRequests={data.crs.filter((c) => c.status === 'raised' || c.status === 'client_approved')} onDone={() => void reload()} />
      <Panel title="Total" testID="reg-summary"><Lines items={[
        { label: 'More than the BOQ', sub: `${data.reg.summary.excessLines} items`, value: formatMoney(data.reg.summary.excessValue) },
        { label: 'Additional work', sub: `${data.reg.summary.additionalLines} items`, value: formatMoney(data.reg.summary.additionalValue) },
        { label: 'Waiting for the client', value: `${data.reg.summary.unconfirmedAdditional} items` },
      ]} /></Panel>
      <DataTable testID="pf-revisions" rows={data.revs} keyOf={(r) => r.id} empty="No changes yet." columns={[
        { key: 'no', label: 'Changes To The BOQ', width: 200, render: (r) => `Change ${r.revisionNo}` },
        { key: 'why', label: 'Reason', width: 320, render: (r) => r.reason },
        { key: 'items', label: 'Items', width: 90, align: 'right', render: (r) => r.changes.length },
        { key: 'status', label: 'Status', width: 180, render: (r) => name(r.status.replace(/_/g, ' ')) },
      ]} />
    </View>
  );
}

const TABS = [{ value: 'profit', label: 'Profit' }, { value: 'lines', label: 'Item Profit' }, { value: 'estimate', label: 'Planned Cost' }, { value: 'extras', label: 'Extra Material' }, { value: 'changes', label: 'Client Changes' }, { value: 'boq', label: 'BOQ Changes' }];

export function ProjectFinanceScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const [tab, setTab] = useState('profit');
  const wide = useWide(700);
  const { user } = useAuth();
  const pm = can(user, PERMS.PROJECT_MANAGE);
  return (
    <AppScreen title="Planned Cost And Profit" onBack={() => navigation.navigate('ProjectDetail', { id })} testID="project-finance-screen">
      {wide ? <Tabs label="Page" options={TABS} value={tab} onChange={setTab} testID="pf-tab" /> : <SelectField label="Page" options={TABS} value={tab} onChange={setTab} testID="pf-tab" />}
      {tab === 'profit' ? <ProfitTab id={id} /> : null}
      {tab === 'estimate' ? <EstimateTab id={id} editable={canEditBoq(user)} /> : null}
      {tab === 'boq' ? <BoqChanges id={id} /> : null}
      {tab === 'lines' ? <BoqProfitTab id={id} /> : null}
      {tab === 'extras' ? <ExtraMaterialsTab id={id} canLink={pm || can(user, PERMS.PURCHASE_MANAGE)} /> : null}
      {tab === 'changes' ? <ChangeRequestsTab id={id} pm={pm} /> : null}
    </AppScreen>
  );
}
