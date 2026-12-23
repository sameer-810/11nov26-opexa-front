import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { UnitField } from '../../../shared/ui/UnitField';
import { parseNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { refreshUnits, sameUnit, titleCase } from '../../../shared/units';
import { errText, s, useData } from '../../inventory/ui';
import { STANDARD, UnitForm } from '../components/UnitForm';
import { settingsApi, type Conversion, type Unit } from '../settingsApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Units'>;
const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 6 });
const relation = (u: Unit) => (u.conversionFactor == null ? 'Conversion not configured' : `1 ${u.code} = ${fmt(u.conversionFactor)} ${u.baseUnit}`);
const COLS: [string, number][] = [['Code', 90], ['Unit Name', 180], ['Category', 110], ['Base Unit', 100], ['Conversion', 220], ['Status', 100], ['Actions', 290]];

// Unit management: the one unit catalogue every module picks from, with each unit's conversion to its category's base.
// Only units of the same category convert. Units already written on saved records are never changed from here.
export function UnitsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const manage = can(user, PERMS.SETTINGS_MANAGE);
  const fetcher = useCallback(() => settingsApi.units(manage), [manage]);
  const { data, error, reload } = useData(fetcher);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState<{ unit: Unit | null } | null>(null);
  const [asking, setAsking] = useState<{ id: string; blocked?: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [qty, setQty] = useState('1');
  const [from, setFrom] = useState('m');
  const [to, setTo] = useState('mm');
  const [result, setResult] = useState<Conversion | null>(null);
  const [convErr, setConvErr] = useState('');

  const units = useMemo(() => data ?? [], [data]);
  const categories = useMemo(() => [...STANDARD.filter((c) => units.some((u) => u.dimension === c)), ...[...new Set(units.map((u) => u.dimension))].filter((c) => !STANDARD.includes(c))], [units]);
  const shown = units.filter((u) => (!category || u.dimension === category) && (!status || (status === 'on') === u.isActive)
    && (!q.trim() || `${u.code} ${u.name} ${u.dimension} ${u.description}`.toLowerCase().includes(q.trim().toLowerCase())));
  // Every change refreshes this list and the catalogue the other screens pick from.
  const changed = () => { void reload(); void refreshUnits(); };
  const act = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key); setProblem(''); setNotice('');
    try { await fn(); setAsking(null); setNotice(done); changed(); } catch (e) { setProblem(errText(e)); if (key.startsWith('del-')) setAsking({ id: key.slice(4), blocked: errText(e) }); } finally { setBusy(''); }
  };
  const convert = async () => {
    const n = parseNumber(qty);
    if (n == null) return setConvErr('Enter a quantity');
    setConvErr('');
    try { setResult(await settingsApi.convert(from.trim(), to.trim(), n)); } catch (e) { setResult(null); setConvErr(errText(e)); }
    return undefined;
  };

  // Edit, then delete (unused units only) or switch off; a used unit is offered Deactivate instead of Delete.
  const actions = (u: Unit) => {
    if (!manage) return null;
    const ask = asking?.id === u.id ? asking : null;
    if (ask) {
      return (
        <View style={styles.actions} testID={`unit-confirm-${u.code}`}>
          {ask.blocked ? (u.isActive ? <Button title="Deactivate instead" variant="outline" loading={busy === `off-${u.id}`} onPress={() => void act(`off-${u.id}`, () => settingsApi.updateUnit(u.id, { isActive: false }), `${u.code} is deactivated. Saved records keep it.`)} testID={`unit-deactivate-${u.code}`} /> : null)
            : <Button title={`Yes, delete ${u.code}`} variant="outline" loading={busy === `del-${u.id}`} onPress={() => void act(`del-${u.id}`, () => settingsApi.removeUnit(u.id), `${u.code} is deleted.`)} testID={`unit-delete-yes-${u.code}`} />}
          <Button title="Cancel" variant="ghost" onPress={() => { setAsking(null); setProblem(''); }} />
        </View>
      );
    }
    return (
      <View style={styles.actions}>
        <Button title="Edit" variant="ghost" onPress={() => { setNotice(''); setProblem(''); setForm({ unit: u }); }} testID={`unit-edit-${u.code}`} />
        {u.isActive
          ? <Button title="Deactivate" variant="ghost" loading={busy === `off-${u.id}`} onPress={() => void act(`off-${u.id}`, () => settingsApi.updateUnit(u.id, { isActive: false }), `${u.code} is deactivated. Saved records keep it.`)} testID={`unit-off-${u.code}`} />
          : <Button title="Activate" variant="ghost" loading={busy === `on-${u.id}`} onPress={() => void act(`on-${u.id}`, () => settingsApi.updateUnit(u.id, { isActive: true }), `${u.code} is active again.`)} testID={`unit-on-${u.code}`} />}
        {u.isSystem ? null : <Button title="Delete" variant="ghost" onPress={() => { setProblem(''); setAsking({ id: u.id }); }} testID={`unit-delete-${u.code}`} />}
      </View>
    );
  };

  if (error) return <AppScreen title="Unit management" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  return (
    <AppScreen title="Unit management" subtitle="One unit list for BOQ, material requests, purchase, store and execution" onBack={() => navigation.navigate('Dashboard')} testID="units-screen">
      {!data ? <ActivityIndicator /> : (
        <View style={s.list}>
          <View style={s.row}>
            {([['Total Units', units.length, 'total'], ['Active Units', units.filter((u) => u.isActive).length, 'active'], ['Inactive Units', units.filter((u) => !u.isActive).length, 'inactive'], ['Unit Categories', categories.length, 'categories']] as const).map(([label, n, key]) => (
              <View key={key} style={styles.tile} testID={`units-${key}`}><Text style={styles.tileNum}>{n}</Text><Text style={s.muted}>{label}</Text></View>
            ))}
          </View>
          {notice ? <Text style={styles.notice} testID="units-notice">{notice}</Text> : null}
          {problem ? <ErrorBanner message={problem} testID="units-problem" /> : null}
          {form ? <UnitForm key={form.unit?.id ?? 'new'} unit={form.unit} units={units} onSaved={changed} onClose={(m) => { setForm(null); if (m) setNotice(m); }} /> : (
            <View style={s.card}>
              <View style={s.row}>
                <View style={s.cell}><TextField label="Search unit" value={q} onChangeText={setQ} placeholder="Code, name or category" testID="units-search" /></View>
                {manage ? <Button title="+ Add Unit" onPress={() => { setNotice(''); setProblem(''); setForm({ unit: null }); }} testID="unit-add-open" /> : null}
              </View>
              <ChoiceChips label="Category" value={category} onChange={setCategory} options={[{ value: '', label: 'All' }, ...categories.map((c) => ({ value: c, label: titleCase(c) }))]} testID="units-category" />
              {manage ? <ChoiceChips label="Status" value={status} onChange={setStatus} options={[{ value: '', label: 'All' }, { value: 'on', label: 'Active' }, { value: 'off', label: 'Inactive' }]} testID="units-status" /> : null}
            </View>
          )}
          <ScrollView horizontal style={styles.table} contentContainerStyle={styles.grow} testID="units-table">
            <View style={styles.grow}>
              <View style={[styles.tr, styles.head]}>{COLS.slice(0, manage ? 7 : 6).map(([h, w], i) => <Text key={h} style={[styles.th, i === 1 ? [styles.grow, { minWidth: w }] : { width: w }]}>{h}</Text>)}</View>
              {shown.map((u) => (
                <View key={u.id} style={styles.tr} testID={`unit-row-${u.code}`}>
                  <Text style={[styles.td, styles.code, { width: COLS[0][1] }]}>{u.code}</Text>
                  <View style={[styles.grow, { minWidth: COLS[1][1] }]}><Text style={styles.td}>{u.name}</Text>{u.description ? <Text style={styles.small} numberOfLines={1}>{u.description}</Text> : null}</View>
                  <Text style={[styles.td, { width: COLS[2][1] }]}>{titleCase(u.dimension)}</Text>
                  <Text style={[styles.td, { width: COLS[3][1] }]}>{sameUnit(u.baseUnit, u.code) ? `${u.code} (base)` : u.baseUnit}</Text>
                  <Text style={[styles.td, { width: COLS[4][1] }, u.conversionFactor == null && styles.warn]}>{relation(u)}</Text>
                  <View style={{ width: COLS[5][1] }}><StatusChip label={u.isActive ? 'Active' : 'Inactive'} tone={u.isActive ? 'success' : 'neutral'} /></View>
                  {manage ? <View style={{ width: COLS[6][1] }}>{actions(u)}</View> : null}
                </View>
              ))}
              {!shown.length ? <Text style={[s.muted, styles.empty]}>No unit matches.</Text> : null}
            </View>
          </ScrollView>

          <View style={s.form} testID="converter">
            <Text style={s.title}>Convert a quantity</Text>
            <View style={s.row}>
              <View style={s.cell}><TextField label="Quantity" value={qty} onChangeText={setQty} keyboardType="decimal-pad" testID="conv-qty" /></View>
              <View style={s.cell}><UnitField label="From unit" value={from} onChangeText={setFrom} testID="conv-from" /></View>
              <View style={s.cell}><UnitField label="To unit" value={to} onChangeText={setTo} testID="conv-to" /></View>
              <Button title="Convert" onPress={() => void convert()} testID="conv-go" />
            </View>
            {convErr ? <Text style={s.danger} testID="conv-error">{convErr}</Text> : null}
            {result ? <Text style={s.number} testID="conv-result">{fmt(result.from.qty)} {result.from.unit} = {fmt(result.to.qty)} {result.to.unit}</Text> : null}
          </View>

          {categories.map((d) => {
            const inCat = units.filter((u) => u.dimension === d);
            return (
              <View key={d} style={s.card} testID={`dim-${d}`}>
                <View style={s.row}><Text style={s.title}>{titleCase(d)}</Text><Text style={s.muted}>base: {inCat.find((u) => sameUnit(u.baseUnit, u.code))?.code ?? inCat.find((u) => u.conversionConfigured)?.baseUnit ?? '—'} · {inCat.length} unit{inCat.length === 1 ? '' : 's'}</Text></View>
                {inCat.map((u) => (
                  <View key={u.id} style={s.row} testID={`unit-${u.code}`}>
                    <Text style={s.title}>{u.code}</Text><Text style={s.muted}>{u.name}</Text><Text style={[s.muted, u.conversionFactor == null && styles.warn]}>{relation(u)}</Text>
                    {!u.isActive ? <StatusChip label="Inactive" tone="neutral" /> : null}
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: 150, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, backgroundColor: colors.surface, gap: 2 },
  tileNum: { fontSize: 24, fontWeight: '800', color: colors.text },
  notice: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', borderRadius: radius.md, padding: 10, color: '#065F46', fontSize: 14, fontWeight: '600' },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: spacing.md, gap: spacing.sm, borderBottomWidth: 1, borderColor: '#EEF0F3' },
  head: { backgroundColor: colors.surfaceAlt },
  th: { fontSize: 12, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  td: { fontSize: 14, color: colors.text },
  code: { fontWeight: '800' },
  small: { fontSize: 12, color: colors.textMuted },
  warn: { color: '#B45309', fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 2 },
  grow: { flexGrow: 1 },
  empty: { padding: spacing.md },
});
