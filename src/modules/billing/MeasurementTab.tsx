import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { parseNumber, todayLocal } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { FormGrid, Panel, Row } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { TextField } from '../../shared/ui/TextField';
import { colors } from '../../shared/designSystem';
import { useAction, useData } from '../inventory/ui';
import { billingApi } from './billingApi';
import { QuantityLadder } from './components/QuantityLadder';
import { SheetCard } from './components/SheetCard';

type SheetRow = { description: string; nos: string; length: string; breadth: string; height: string; formula: string; deduct: boolean };
const blank: SheetRow = { description: '', nos: '1', length: '', breadth: '', height: '', formula: '', deduct: false };
const FIELDS = ['description', 'nos', 'length', 'breadth', 'height', 'formula'] as const;
const LABEL: Record<(typeof FIELDS)[number], string> = { description: 'What', nos: 'Numbers', length: 'Length', breadth: 'Width', height: 'Height', formula: 'Working' };
const ALL = '';

// Measurement sheets by zone, department and floor: write, correct (history is kept), approve, then bill.
export function MeasurementTab({ projectId, onInvoice }: { projectId: string; onInvoice: (id: string) => void }) {
  const fetcher = useCallback(async () => ({ sheets: await billingApi.sheets(projectId), position: await billingApi.position(projectId) }), [projectId]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [item, setItem] = useState('');
  const [where, setWhere] = useState({ zone: '', department: '', floor: '' });
  const [rows, setRows] = useState<SheetRow[]>([{ ...blank }]);
  const [pick, setPick] = useState<string[]>([]);
  const [filter, setFilter] = useState<{ key: 'zone' | 'department' | 'floor'; value: string }>({ key: 'floor', value: ALL });
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <ActivityIndicator />;
  const n = (v: string) => parseNumber(v) ?? undefined;
  const create = () => run('sheet', async () => {
    await billingApi.createSheet(projectId, { workOrderItemId: item, ...where, measuredOn: todayLocal(), rows: rows.map((r) => ({ description: r.description, nos: n(r.nos), length: n(r.length), breadth: n(r.breadth), height: n(r.height), formula: r.formula, deduct: r.deduct })) });
    setRows([{ ...blank }]);
  });
  const line = (itemId: string) => data.position.lowSide.find((x) => x.workOrderItemId === itemId);
  const values = [...new Set(data.sheets.map((sh) => sh[filter.key]).filter(Boolean))];
  const shown = data.sheets.filter((sh) => filter.value === ALL || sh[filter.key] === filter.value);
  const setRow = (i: number, patch: Partial<SheetRow>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const newSheet = (
    <Panel title="New Measurement" testID="ms-new">
      <SelectField label="BOQ item" options={data.position.lowSide.map((l) => ({ value: l.workOrderItemId, label: `${l.serialNo} ${l.description}`, hint: l.unit }))} value={item} onChange={setItem} placeholder="Choose the item" testID="ms-item" />
      <FormGrid columns={3}>
        {(['zone', 'department', 'floor'] as const).map((k) => <TextField key={k} label={k} value={where[k]} onChangeText={(v) => setWhere({ ...where, [k]: v })} testID={`ms-${k}`} />)}
      </FormGrid>
      {rows.map((r, i) => (
        <View key={`${i}`} style={styles.line}>
          <FormGrid columns={3}>
            {FIELDS.map((k) => <TextField key={k} label={LABEL[k]} value={r[k]} onChangeText={(v) => setRow(i, { [k]: v })} keyboardType={k === 'description' || k === 'formula' ? 'default' : 'decimal-pad'} testID={`ms-${k}-${i}`} />)}
          </FormGrid>
          <Pressable accessibilityRole="checkbox" aria-checked={r.deduct} accessibilityState={{ checked: r.deduct }} onPress={() => setRow(i, { deduct: !r.deduct })} style={styles.check} testID={`ms-deduct-${i}`}>
            <Text style={[styles.text, r.deduct && { color: colors.danger }]}>{r.deduct ? '☑' : '☐'} Take this away from the total</Text>
          </Pressable>
        </View>
      ))}
      <Row style={styles.row}><Button title="Add Row" icon="plus" variant="ghost" onPress={() => setRows([...rows, { ...blank }])} testID="ms-add-row" /><Button title="Save Measurement" variant="outline" onPress={create} loading={busy === 'sheet'} testID="ms-save" /></Row>
    </Panel>
  );

  return (
    <View style={styles.gap} testID="measure-tab">
      {problem ? <ErrorBanner message={problem} testID="ms-problem" /> : null}
      {data.position.lowSide.length ? null : <Text style={styles.muted}>No item of this project is billed by measurement. Choose the main machines in Payment Terms first.</Text>}
      {data.position.lowSide.map((l) => <QuantityLadder key={l.workOrderItemId} line={l} />)}
      {data.position.lowSide.length ? newSheet : null}
      {data.sheets.length ? (
        <Row style={styles.row}>
          <ChoiceChips label="Group by" options={[{ value: 'zone', label: 'Zone' }, { value: 'department', label: 'Department' }, { value: 'floor', label: 'Floor' }]} value={filter.key} onChange={(v) => setFilter({ key: v as typeof filter.key, value: ALL })} testID="ms-group" />
          <ChoiceChips label="Show" options={[{ value: ALL, label: 'All' }, ...values.map((v) => ({ value: v, label: v }))]} value={filter.value} onChange={(v) => setFilter({ ...filter, value: v })} testID="ms-filter" />
        </Row>
      ) : null}
      {shown.map((sh) => (
        <SheetCard key={sh.id} sheet={sh} projectId={projectId} serialNo={line(sh.workOrderItemId)?.serialNo ?? ''} picked={pick.includes(sh.id)} onPick={() => setPick(pick.includes(sh.id) ? pick.filter((x) => x !== sh.id) : [...pick, sh.id])} run={run} busy={busy} onError={setProblem} />
      ))}
      {pick.length ? <Button title={`Bill ${pick.length} Approved ${pick.length === 1 ? 'Sheet' : 'Sheets'}`} variant="outline" onPress={() => run('inv', async () => { const x = await billingApi.measurementInvoice(projectId, pick, todayLocal()); setPick([]); onInvoice(x.id); })} loading={busy === 'inv'} style={styles.self} testID="ms-invoice" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  row: { gap: 10 },
  line: { gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  check: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  self: { alignSelf: 'flex-start' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
