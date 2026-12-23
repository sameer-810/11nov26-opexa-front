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
import { s, useAction, useData } from '../ui';

// Material master, and stock adjustments waiting for approval.
export function MaterialsTab() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const fetcher = useCallback(async () => ({ materials: await inventoryApi.materials(), adjustments: await inventoryApi.adjustments() }), []);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [category, setCategory] = useState('');
  const [min, setMin] = useState('');
  const [mergeCode, setMergeCode] = useState<Record<string, string>>({});
  // The material whose own conversion is being set (1 of its unit = factor of another category's unit).
  const [conv, setConv] = useState<{ id: string; unit: string; factor: string } | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;
  const pending = data.adjustments.filter((a) => a.status === 'pending');
  const unverified = data.materials.filter((m) => m.verification === 'pending' && m.isActive);
  const saveConv = (id: string) => {
    const factor = parseNumber(conv?.factor ?? '');
    if (conv?.unit.trim() && !(factor && factor > 0)) return setProblem('Enter how many of that unit one makes');
    return run(`c-${id}`, async () => { await inventoryApi.updateMaterial(id, { conversions: conv?.unit.trim() && factor ? [{ unit: conv.unit.trim(), factor }] : [] }); setConv(null); });
  };
  const merge = (id: string) => {
    const code = (mergeCode[id] ?? '').trim().toUpperCase();
    const into = data.materials.find((m) => m.code.toUpperCase() === code && m.id !== id);
    if (!into) return setProblem(`No material with code ${code || '(empty)'}`);
    return run(`m-${id}`, () => inventoryApi.mergeMaterial(id, into.id));
  };
  return (
    <View style={s.list} testID="materials-tab">
      {problem ? <ErrorBanner message={problem} /> : null}
      {pending.length ? (
        <View style={s.form}>
          <Text style={s.title}>Stock adjustments waiting for approval</Text>
          {pending.map((a) => (
            <View key={a.id} style={s.card} testID={`adj-${a.number}`}>
              <Text style={s.number}>{a.number} · {formatDate(a.createdAt)} · {a.reason}</Text>
              {a.lines.map((l) => <Text key={l.id} style={s.muted}>{l.name}: books {formatNumber(l.bookQty)}, counted {formatNumber(l.physicalQty)} → {l.qty > 0 ? '+' : ''}{formatNumber(l.qty)} {l.unit}</Text>)}
              <View style={s.row}>
                <Button title="Approve" onPress={() => run(`a-${a.id}`, () => inventoryApi.decideAdjustment(a.id, 'approved'))} loading={busy === `a-${a.id}`} testID={`adj-approve-${a.number}`} />
                <Button title="Reject" variant="ghost" onPress={() => run(`x-${a.id}`, () => inventoryApi.decideAdjustment(a.id, 'rejected'))} />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {unverified.length ? (
        <View style={s.form} testID="materials-to-verify">
          <Text style={s.title}>New materials added from requests – verify</Text>
          {unverified.map((m) => (
            <View key={m.id} style={s.card} testID={`verify-${m.code}`}>
              <View style={s.row}><Text style={s.title}>{m.code} · {m.name}</Text><StatusChip label="New – verify" tone="warning" /></View>
              <Text style={s.muted}>{[m.unit, m.category, m.description, m.specifications].filter(Boolean).join(' · ')}</Text>
              <View style={s.row}>
                <Button title="Verify" onPress={() => run(`v-${m.id}`, () => inventoryApi.verifyMaterial(m.id))} loading={busy === `v-${m.id}`} testID={`verify-btn-${m.code}`} />
                <View style={s.cell}><TextField label="Or merge into existing (code)" value={mergeCode[m.id] ?? ''} onChangeText={(t) => setMergeCode((x) => ({ ...x, [m.id]: t }))} placeholder="MAT-00012" testID={`merge-code-${m.code}`} /></View>
                <Button title="Merge" variant="outline" onPress={() => merge(m.id)} loading={busy === `m-${m.id}`} testID={`merge-btn-${m.code}`} />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      <View style={s.form}>
        <Text style={s.title}>Add material</Text>
        <View style={s.row}>
          <View style={s.cell}><TextField label="Name" value={name} onChangeText={setName} testID="mat-name" /></View>
          <View style={s.cell}><UnitField label="Unit" value={unit} onChangeText={setUnit} placeholder="Rmt, Nos, Kg" testID="mat-unit" /></View>
          <View style={s.cell}><TextField label="Category" value={category} onChangeText={setCategory} /></View>
          <View style={s.cell}><TextField label="Minimum stock (store)" value={min} onChangeText={setMin} keyboardType="decimal-pad" /></View>
        </View>
        <Button title="Save material" onPress={() => run('add', async () => { await inventoryApi.createMaterial({ name, unit, category: category || undefined, minStock: parseNumber(min) ?? undefined }); setName(''); setUnit(''); setCategory(''); setMin(''); })} loading={busy === 'add'} testID="mat-save" />
      </View>
      {data.materials.map((m) => (
        <View key={m.id} style={s.card}>
          <Pressable onPress={() => navigation.navigate('MaterialHistory', { id: m.id })} accessibilityRole="link" accessibilityHint="Opens the product history" testID={`material-${m.code}`}>
            <View style={s.row}><Text style={s.title}>{m.code} · {m.name}</Text>{!m.isActive ? <StatusChip label="Inactive" tone="neutral" /> : null}{m.verification === 'pending' && m.isActive ? <StatusChip label="New – verify" tone="warning" /> : null}</View>
            <Text style={s.muted}>{m.unit}{m.category ? ` · ${m.category}` : ''}{m.minStock ? ` · minimum ${formatNumber(m.minStock)}` : ''}{(m.conversions ?? []).map((c) => ` · 1 ${m.unit} = ${formatNumber(c.factor)} ${c.unit}`).join('')}</Text>
          </Pressable>
          {conv?.id === m.id ? (
            <View style={s.row}>
              <View style={s.cell}><UnitField label={`1 ${m.unit} is also measured in`} value={conv.unit} onChangeText={(t) => setConv({ ...conv, unit: t })} placeholder="Sqft, Kg" testID={`mat-conv-unit-${m.code}`} /></View>
              <View style={s.cell}><TextField label={`How many in 1 ${m.unit}`} value={conv.factor} onChangeText={(t) => setConv({ ...conv, factor: t })} keyboardType="decimal-pad" testID={`mat-conv-factor-${m.code}`} /></View>
              <Button title="Save" onPress={() => saveConv(m.id)} loading={busy === `c-${m.id}`} testID={`mat-conv-save-${m.code}`} />
              <Button title="Cancel" variant="ghost" onPress={() => setConv(null)} />
            </View>
          ) : (
            <Button title={m.conversions?.length ? 'Change conversion' : 'Set conversion'} variant="ghost" onPress={() => setConv({ id: m.id, unit: m.conversions?.[0]?.unit ?? '', factor: m.conversions?.[0] ? String(m.conversions[0].factor) : '' })} testID={`mat-conv-${m.code}`} />
          )}
        </View>
      ))}
    </View>
  );
}
