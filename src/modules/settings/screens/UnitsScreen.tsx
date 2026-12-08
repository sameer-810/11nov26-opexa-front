import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { parseNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { errText, s, useAction, useData } from '../../inventory/ui';
import { settingsApi, type Conversion, type Unit } from '../settingsApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Units'>;
const DIMENSIONS: Unit['dimension'][] = ['length', 'mass', 'volume', 'area', 'time', 'count'];
const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 6 });

// Converter for the units the company uses, plus the unit list (settings users can add their own, e.g. a 50 kg bag).
// Only units of the same kind convert: metres never become kilograms. BOQ and stock units are never changed here.
export function UnitsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const manage = can(user, PERMS.SETTINGS_MANAGE);
  const fetcher = useCallback(() => settingsApi.units(manage), [manage]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [qty, setQty] = useState('1');
  const [from, setFrom] = useState('m');
  const [to, setTo] = useState('mm');
  const [result, setResult] = useState<Conversion | null>(null);
  const [convErr, setConvErr] = useState('');
  const [draft, setDraft] = useState({ code: '', name: '', dimension: 'count' as Unit['dimension'], factor: '' });

  const convert = async () => {
    const n = parseNumber(qty);
    if (n == null) return setConvErr('Enter a quantity');
    setConvErr('');
    try { setResult(await settingsApi.convert(from.trim(), to.trim(), n)); } catch (e) { setResult(null); setConvErr(errText(e)); }
    return undefined;
  };
  const add = () => {
    const factor = parseNumber(draft.factor);
    if (draft.code.trim().length < 1 || draft.name.trim().length < 1) return setProblem('Unit needs a code and a name');
    if (factor == null || factor <= 0) return setProblem('Factor to the base unit must be more than 0');
    return void run('add', async () => { await settingsApi.addUnit({ code: draft.code.trim(), name: draft.name.trim(), dimension: draft.dimension, factorToBase: factor }); setDraft({ code: '', name: '', dimension: 'count', factor: '' }); });
  };
  const base = (d: Unit['dimension']) => ({ length: 'metre', mass: 'kilogram', volume: 'litre', area: 'square metre', time: 'second', count: 'piece' }[d]);

  if (error) return <AppScreen title="Unit conversion" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  return (
    <AppScreen title="Unit conversion" subtitle="Same kind only: length to length, weight to weight" onBack={() => navigation.navigate('Dashboard')} testID="units-screen">
      {problem ? <ErrorBanner message={problem} testID="units-problem" /> : null}
      <View style={s.form} testID="converter">
        <View style={s.row}>
          <View style={s.cell}><TextField label="Quantity" value={qty} onChangeText={setQty} keyboardType="decimal-pad" testID="conv-qty" /></View>
          <View style={s.cell}><TextField label="From unit" value={from} onChangeText={setFrom} autoCapitalize="none" testID="conv-from" /></View>
          <View style={s.cell}><TextField label="To unit" value={to} onChangeText={setTo} autoCapitalize="none" testID="conv-to" /></View>
          <Button title="Convert" onPress={() => void convert()} testID="conv-go" />
        </View>
        {convErr ? <Text style={s.danger} testID="conv-error">{convErr}</Text> : null}
        {result ? <Text style={s.number} testID="conv-result">{fmt(result.from.qty)} {result.from.unit} = {fmt(result.to.qty)} {result.to.unit}</Text> : null}
      </View>
      {!data ? <ActivityIndicator /> : (
        <View style={s.list}>
          {DIMENSIONS.map((d) => {
            const units = data.filter((u) => u.dimension === d);
            if (!units.length) return null;
            return (
              <View key={d} style={s.card} testID={`dim-${d}`}>
                <View style={s.row}><Text style={s.title}>{d[0].toUpperCase() + d.slice(1)}</Text><Text style={s.muted}>base: {base(d)}</Text></View>
                {units.map((u) => (
                  <View key={u.id} style={s.row} testID={`unit-${u.code}`}>
                    <Text style={s.title}>{u.code}</Text><Text style={s.muted}>{u.name}</Text><Text style={s.muted}>= {fmt(u.factorToBase)} {base(d)}</Text>
                    {!u.isActive ? <StatusChip label="Off" tone="neutral" /> : null}
                    {manage && !u.isSystem ? <Button title={u.isActive ? 'Switch off' : 'Switch on'} variant="ghost" loading={busy === u.id} onPress={() => void run(u.id, () => settingsApi.updateUnit(u.id, { isActive: !u.isActive }))} /> : null}
                  </View>
                ))}
              </View>
            );
          })}
          {manage ? (
            <View style={s.card} testID="unit-add-card">
              <Text style={s.title}>Add a unit</Text>
              <View style={s.row}>
                <View style={s.cell}><TextField label="Code" value={draft.code} onChangeText={(v) => setDraft((x) => ({ ...x, code: v }))} maxLength={20} testID="unit-code" /></View>
                <View style={s.cell}><TextField label="Name" value={draft.name} onChangeText={(v) => setDraft((x) => ({ ...x, name: v }))} maxLength={60} testID="unit-name" /></View>
                <View style={s.cell}><TextField label={`One unit = how many ${base(draft.dimension)}s`} value={draft.factor} onChangeText={(v) => setDraft((x) => ({ ...x, factor: v }))} keyboardType="decimal-pad" testID="unit-factor" /></View>
              </View>
              <ChoiceChips label="Kind" value={draft.dimension} onChange={(v) => setDraft((x) => ({ ...x, dimension: v as Unit['dimension'] }))} options={DIMENSIONS.map((d) => ({ value: d, label: d }))} />
              <Button title="Add unit" onPress={add} loading={busy === 'add'} testID="unit-add" style={s.self} />
            </View>
          ) : null}
        </View>
      )}
    </AppScreen>
  );
}
