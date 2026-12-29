import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { UnitField } from '../../../shared/ui/UnitField';
import { inventoryApi } from '../api/inventoryApi';
import { FormGrid, SearchBox } from '../../../shared/ui/page';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { b } from '../blocks';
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
  return (
    <View style={s.list} testID="materials-tab">
      {problem ? <ErrorBanner message={problem} /> : null}
      {pending.length ? (
        <View style={s.form}>
          <Text style={s.title}>Corrections Waiting For Approval</Text>
          {pending.map((a) => (
            <View key={a.id} style={s.card} testID={`adj-${a.number}`}>
              <Text style={s.number}>{a.number}, {formatDate(a.createdAt)}, {a.reason}</Text>
              {a.lines.map((l) => <Text key={l.id} style={s.muted}>{l.name}: {formatNumber(l.bookQty)} in the store list, {formatNumber(l.physicalQty)} counted, {l.qty > 0 ? '+' : ''}{formatNumber(l.qty)} {l.unit}</Text>)}
              <View style={s.row}>
                <Button title="Approve" onPress={() => run(`a-${a.id}`, () => inventoryApi.decideAdjustment(a.id, 'approved'))} loading={busy === `a-${a.id}`} testID={`adj-approve-${a.number}`} />
                <Button title="Reject" variant="outline" onPress={() => run(`x-${a.id}`, () => inventoryApi.decideAdjustment(a.id, 'rejected'))} />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {unverified.length ? (
        <View style={s.form} testID="materials-to-verify">
          <Text style={s.title}>New Materials From Requests, To Check</Text>
          {unverified.map((m) => (
            <View key={m.id} style={s.card} testID={`verify-${m.code}`}>
              <View style={s.row}><Text style={s.title}>{m.name}, {m.code}</Text><StatusChip label="New, To Check" tone="warning" /></View>
              <Text style={s.muted}>{[m.unit, m.category, m.description, m.specifications].filter(Boolean).join(', ')}</Text>
              <View style={s.row}>
                <Button title="It Is Right" onPress={() => run(`v-${m.id}`, () => inventoryApi.verifyMaterial(m.id))} loading={busy === `v-${m.id}`} testID={`verify-btn-${m.code}`} />
                <View style={s.cell}><TextField label="Or The Code Of The Same Material" value={mergeCode[m.id] ?? ''} onChangeText={(t) => setMergeCode((x) => ({ ...x, [m.id]: t }))} placeholder="MAT-00012" testID={`merge-code-${m.code}`} /></View>
                <Button title="Join" variant="outline" onPress={() => merge(m.id)} loading={busy === `m-${m.id}`} testID={`merge-btn-${m.code}`} />
              </View>
            </View>
          ))}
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
      {data.materials.length ? null : <EmptyState title="No Materials Yet" body="Add each material once, with its unit. Then it can be ordered, received and given." />}
      {shown.map((m) => (
        <View key={m.id} style={[s.card, conv?.id !== m.id && b.between]}>
          <Pressable style={b.shrink} onPress={() => navigation.navigate('MaterialHistory', { id: m.id })} accessibilityRole="link" accessibilityHint="Opens the product history" testID={`material-${m.code}`}>
            <View style={s.row}><Text style={s.title}>{m.name}</Text>{!m.isActive ? <StatusChip label="Not In Use" tone="neutral" /> : null}{m.verification === 'pending' && m.isActive ? <StatusChip label="New, To Check" tone="warning" /> : null}</View>
            <Text style={s.muted}>{m.code}, {m.unit}{m.category ? `, ${m.category}` : ''}{m.minStock ? `, keep at least ${formatNumber(m.minStock)}` : ''}{(m.conversions ?? []).map((c) => `, 1 ${m.unit} = ${formatNumber(c.factor)} ${c.unit}`).join('')}</Text>
          </Pressable>
          {conv?.id === m.id ? (
            <View style={s.row}>
              <View style={s.cell}><UnitField label={`1 ${m.unit} Is Also Measured In`} value={conv.unit} onChangeText={(t) => setConv({ ...conv, unit: t })} placeholder="Sqft, Kg" testID={`mat-conv-unit-${m.code}`} /></View>
              <View style={s.cell}><TextField label={`How Many In 1 ${m.unit}`} value={conv.factor} onChangeText={(t) => setConv({ ...conv, factor: t })} keyboardType="decimal-pad" testID={`mat-conv-factor-${m.code}`} /></View>
              <Button title="Save" onPress={() => saveConv(m.id)} loading={busy === `c-${m.id}`} testID={`mat-conv-save-${m.code}`} />
              <Button title="Cancel" variant="ghost" onPress={() => setConv(null)} />
            </View>
          ) : (
            <Button title={m.conversions?.length ? 'Change Second Unit' : 'Add Second Unit'} variant="outline" onPress={() => setConv({ id: m.id, unit: m.conversions?.[0]?.unit ?? '', factor: m.conversions?.[0] ? String(m.conversions[0].factor) : '' })} testID={`mat-conv-${m.code}`} />
          )}
        </View>
      ))}
    </View>
  );
}
