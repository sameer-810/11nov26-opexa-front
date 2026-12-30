import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { UnitField } from '../../../shared/ui/UnitField';
import { inventoryApi } from '../api/inventoryApi';
import type { Material } from '../types';
import { FormGrid, SearchBox, Two } from '../../../shared/ui/page';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { s, useAction, useData } from '../ui';

// Material master, and stock adjustments waiting for approval.
export function MaterialsTab() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const fetcher = useCallback(async () => ({ materials: await inventoryApi.materials(), adjustments: await inventoryApi.adjustments() }), []);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [category, setCategory] = useState('');
  const [min, setMin] = useState('');
  const [mergeCode, setMergeCode] = useState<Record<string, string>>({});
  // The material whose own conversion is being set (1 of its unit = factor of another category's unit).
  const [conv, setConv] = useState<{ id: string; unit: string; factor: string } | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton />;
  const pending = data.adjustments.filter((a) => a.status === 'pending');
  const unverified = data.materials.filter((m) => m.verification === 'pending' && m.isActive);
  const saveConv = (id: string) => {
    const factor = parseNumber(conv?.factor ?? '');
    if (conv?.unit.trim() && !(factor && factor > 0)) return setProblem('Write how many of that unit one makes');
    return run(`c-${id}`, async () => { await inventoryApi.updateMaterial(id, { conversions: conv?.unit.trim() && factor ? [{ unit: conv.unit.trim(), factor }] : [] }); setConv(null); });
  };
  const merge = (id: string) => {
    const code = (mergeCode[id] ?? '').trim().toUpperCase();
    const into = data.materials.find((m) => m.code.toUpperCase() === code && m.id !== id);
    if (!into) return setProblem(`No material with code ${code || '(empty)'}`);
    return run(`m-${id}`, () => inventoryApi.mergeMaterial(id, into.id));
  };
  const words = q.trim().toLowerCase();
  const shown = data.materials.filter((m) => [m.name, m.code, m.category].join(' ').toLowerCase().includes(words));
  const open = (m: Material) => navigation.navigate('MaterialHistory', { id: m.id });
  type Adjustment = NonNullable<typeof data>['adjustments'][number];
  const counted = (a: Adjustment) => a.lines.map((l) => `${l.name}: ${formatNumber(l.bookQty)} in the store list, ${formatNumber(l.physicalQty)} counted, ${l.qty > 0 ? '+' : ''}${formatNumber(l.qty)} ${l.unit}`).join('; ');
  const adjustmentCols: Column<Adjustment>[] = [
    { key: 'no', label: 'Correction', width: 200, render: (a) => <Two title={a.number} sub={formatDate(a.createdAt)} />, sort: (a) => a.createdAt },
    { key: 'why', label: 'Why', width: 180, render: (a) => a.reason },
    { key: 'lines', label: 'Material', width: 320, render: counted },
    { key: 'act', label: '', width: 220, noExport: true, render: (a) => (
      <View style={s.row}>
        <Button title="Approve" onPress={() => run(`a-${a.id}`, () => inventoryApi.decideAdjustment(a.id, 'approved'))} loading={busy === `a-${a.id}`} testID={`adj-approve-${a.number}`} />
        <Button title="Reject" variant="outline" onPress={() => run(`x-${a.id}`, () => inventoryApi.decideAdjustment(a.id, 'rejected'))} />
      </View>
    ) },
  ];
  const newCols: Column<Material>[] = [
    { key: 'name', label: 'Material', width: 220, render: (m) => <Two title={`${m.name}, ${m.code}`} sub={[m.unit, m.category, m.description, m.specifications].filter(Boolean).join(', ')} /> },
    { key: 'right', label: '', width: 130, render: (m) => <Button title="It Is Right" onPress={() => run(`v-${m.id}`, () => inventoryApi.verifyMaterial(m.id))} loading={busy === `v-${m.id}`} testID={`verify-btn-${m.code}`} /> },
    { key: 'join', label: 'Same As Another Material', width: 320, render: (m) => (
      <View style={s.row}>
        <View style={s.cell}><TextField label="Or The Code Of The Same Material" value={mergeCode[m.id] ?? ''} onChangeText={(t) => setMergeCode((x) => ({ ...x, [m.id]: t }))} placeholder="MAT-00012" testID={`merge-code-${m.code}`} /></View>
        <Button title="Join" variant="outline" onPress={() => merge(m.id)} loading={busy === `m-${m.id}`} testID={`merge-btn-${m.code}`} />
      </View>
    ) },
  ];
  const cols: Column<Material>[] = [
    { key: 'name', label: 'Material', width: 240, render: (m) => m.name, sort: (m) => m.name },
    { key: 'code', label: 'Code', width: 110, render: (m) => m.code, sort: (m) => m.code },
    { key: 'unit', label: 'Unit', width: 80, render: (m) => m.unit },
    { key: 'group', label: 'Group', width: 140, render: (m) => m.category || '-', sort: (m) => m.category },
    { key: 'min', label: 'Keep At Least', width: 110, align: 'right', render: (m) => (m.minStock ? formatNumber(m.minStock) : '-') },
    { key: 'conv', label: 'Second Unit', width: 180, render: (m) => (m.conversions ?? []).map((c) => `1 ${m.unit} = ${formatNumber(c.factor)} ${c.unit}`).join(', ') || '-' },
    { key: 'status', label: 'Status', width: 130, csv: (m) => (!m.isActive ? 'Not In Use' : m.verification === 'pending' ? 'New, To Check' : 'In Use'), render: (m) => <StatusChip label={!m.isActive ? 'Not In Use' : m.verification === 'pending' ? 'New, To Check' : 'In Use'} tone={!m.isActive ? 'neutral' : m.verification === 'pending' ? 'warning' : 'success'} /> },
    { key: 'act', label: '', width: 200, align: 'right', noExport: true, render: (m) => <Button title={m.conversions?.length ? 'Change Second Unit' : 'Add Second Unit'} variant="outline" onPress={() => setConv({ id: m.id, unit: m.conversions?.[0]?.unit ?? '', factor: m.conversions?.[0] ? String(m.conversions[0].factor) : '' })} testID={`mat-conv-${m.code}`} /> },
  ];
  const converting = data.materials.find((m) => m.id === conv?.id);
  return (
    <View style={s.list} testID="materials-tab">
      {problem ? <ErrorBanner message={problem} /> : null}
      {pending.length ? (
        <View style={s.form}>
          <Text style={s.title}>Corrections Waiting For Approval</Text>
          <DataTable columns={adjustmentCols} rows={pending} keyOf={(a) => a.id} rowTestID={(a) => `adj-${a.number}`} />
        </View>
      ) : null}
      {unverified.length ? (
        <View style={s.form} testID="materials-to-verify">
          <Text style={s.title}>New Materials From Requests, To Check</Text>
          <DataTable columns={newCols} rows={unverified} keyOf={(m) => m.id} rowTestID={(m) => `verify-${m.code}`} onRowPress={open} />
        </View>
      ) : null}
      {!adding ? (
        <View style={s.row}>
          {data.materials.length > 8 ? <SearchBox label="Find A Material" value={q} onChange={setQ} testID="mat-search" /> : null}
          <Button title="New Material" icon="plus" onPress={() => setAdding(true)} testID="mat-new" />
        </View>
      ) : (
      <View style={s.form}>
        <Text style={s.title}>New Material</Text>
        <FormGrid>
          <TextField label="Name" value={name} onChangeText={setName} testID="mat-name" />
          <UnitField label="Unit" value={unit} onChangeText={setUnit} placeholder="Rmt, Nos, Kg" testID="mat-unit" />
          <TextField label="Group" value={category} onChangeText={setCategory} />
          <TextField label="Keep At Least" value={min} onChangeText={setMin} keyboardType="decimal-pad" />
        </FormGrid>
        <View style={s.row}><Button title="Save Material" onPress={() => run('add', async () => { await inventoryApi.createMaterial({ name, unit, category: category || undefined, minStock: parseNumber(min) ?? undefined }); setName(''); setUnit(''); setCategory(''); setMin(''); setAdding(false); })} loading={busy === 'add'} testID="mat-save" /><Button title="Cancel" variant="outline" onPress={() => setAdding(false)} /></View>
      </View>
      )}
      {data.materials.length ? <DataTable columns={cols} rows={shown} keyOf={(m) => m.id} rowTestID={(m) => `material-${m.code}`} testID="materials" onRowPress={open} exportName="Materials" />
        : <EmptyState title="No Materials Yet" body="Add each material once, with its unit. Then it can be ordered, received and given." />}
      {conv && converting ? (
        <Dialog title={converting.name} onClose={() => setConv(null)} footer={<><Button title="Cancel" variant="outline" onPress={() => setConv(null)} /><Button title="Save" onPress={() => saveConv(converting.id)} loading={busy === `c-${converting.id}`} testID={`mat-conv-save-${converting.code}`} /></>}>
          {problem ? <ErrorBanner message={problem} /> : null}
          <UnitField label={`1 ${converting.unit} Is Also Measured In`} value={conv.unit} onChangeText={(t) => setConv({ ...conv, unit: t })} placeholder="Sqft, Kg" testID={`mat-conv-unit-${converting.code}`} />
          <TextField label={`How Many In 1 ${converting.unit}`} value={conv.factor} onChangeText={(t) => setConv({ ...conv, factor: t })} keyboardType="decimal-pad" testID={`mat-conv-factor-${converting.code}`} />
        </Dialog>
      ) : null}
    </View>
  );
}
