import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors } from '../../../shared/designSystem';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Bar, Panel, SearchBox, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { parseNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { convertsTo, refreshUnits, sameUnit, titleCase } from '../../../shared/units';
import { errText, useData } from '../../inventory/ui';
import { UnitForm } from '../components/UnitForm';
import { settingsApi, type Unit } from '../settingsApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Units'>;
const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 6 });
// The one list of units every page picks from. Only units that measure the same thing can be changed into each
// other. Units already written on saved records are never changed from here.
export function UnitsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const phone = !useWide(700);
  const manage = can(user, PERMS.SETTINGS_MANAGE);
  const fetcher = useCallback(() => settingsApi.units(manage), [manage]);
  const { data, error, reload } = useData(fetcher);
  const [q, setQ] = useState('');
  const [form, setForm] = useState<{ unit: Unit | null } | null>(null); // unit null: a new one
  const [asking, setAsking] = useState<{ unit: Unit; blocked?: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');

  const units = useMemo(() => data ?? [], [data]);
  const term = q.trim().toLowerCase();
  const shown = units.filter((u) => `${u.code} ${u.name} ${u.dimension} ${u.description}`.toLowerCase().includes(term));
  // Every change refreshes this list and the catalogue the other screens pick from.
  const changed = () => { void reload(); void refreshUnits(); };
  const act = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key); setProblem(''); setNotice('');
    try { await fn(); setAsking(null); setNotice(done); changed(); } catch (e) { setProblem(errText(e)); if (key === 'delete') setAsking((a) => (a ? { ...a, blocked: errText(e) } : a)); } finally { setBusy(''); }
  };
  const measures = (u: Unit) => (sameUnit(u.baseUnit, u.code) ? titleCase(u.dimension) : u.conversionFactor == null ? `${titleCase(u.dimension)}, size not set` : `1 ${u.code} = ${fmt(u.conversionFactor)} ${u.baseUnit}`);
  const edit = (unit: Unit | null) => { setNotice(''); setProblem(''); setForm({ unit }); };
  // Edit, and delete for a unit the company added itself. A unit already used is taken out of use instead.
  const actions = (u: Unit) => (manage ? (
    <View style={styles.actions}>
      {u.isActive ? null : <StatusChip label="Not In Use" tone="neutral" />}
      {u.isSystem ? null : <Button title="Delete" variant="outline" onPress={() => { setProblem(''); setAsking({ unit: u }); }} testID={`unit-delete-${u.code}`} />}
      <Button title="Edit" variant="outline" onPress={() => edit(u)} testID={`unit-edit-${u.code}`} />
    </View>
  ) : null);
  const columns: Column<Unit>[] = [
    { key: 'code', label: 'Unit', width: 100, render: (u) => u.code, textStyle: () => styles.b, sort: (u) => u.code },
    { key: 'name', label: 'Full Name', width: 150, render: (u) => u.name, sort: (u) => u.name },
    { key: 'use', label: 'Used For', width: 190, render: (u) => u.description || measures(u) },
    ...(manage ? [{ key: 'act', label: '', width: 190, align: 'right' as const, noExport: true, render: actions }] : []),
  ];
  const add = manage ? <Button title="Add Unit" icon="plus" onPress={() => edit(null)} style={phone ? styles.flex : undefined} testID="unit-add-open" /> : undefined;

  if (error) return <AppScreen title="Units" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  const ask = asking?.unit;
  return (
    <AppScreen title="Units" onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : add} footer={phone ? add : undefined} testID="units-screen">
      {notice ? <Text style={styles.ok} testID="units-notice">{notice}</Text> : null}
      {problem && !asking ? <ErrorBanner message={problem} testID="units-problem" /> : null}
      {units.length > 8 ? <Bar><SearchBox label="Search A Unit" value={q} onChange={setQ} testID="units-search" /></Bar> : null}
      {data ? (
        <>
          <DataTable columns={columns} rows={shown} keyOf={(u) => u.id} onRowPress={manage ? edit : undefined} testID="units-table" rowTestID={(u) => `unit-row-${u.code}`} empty="No unit found." phoneRow={(u) => ({ title: `${u.code}, ${u.name}`, sub: u.description || measures(u), right: actions(u) })} />
          <Converter units={units.filter((u) => u.isActive)} />
        </>
      ) : <ActivityIndicator />}
      {form ? <UnitForm key={form.unit?.id ?? 'new'} unit={form.unit} units={units} onSaved={changed} onClose={(m) => { setForm(null); if (m) setNotice(m); }} /> : null}
      {ask ? (
        <Dialog title={`Delete ${ask.code}?`} help={asking.blocked ? undefined : 'It goes away from the list of units.'} onClose={() => { setAsking(null); setProblem(''); }} testID={`unit-confirm-${ask.code}`}
          footer={(
            <>
              <Button title="Cancel" variant="outline" onPress={() => { setAsking(null); setProblem(''); }} />
              {asking.blocked ? (ask.isActive ? <Button title="Take Out Of Use" loading={busy === 'off'} onPress={() => void act('off', () => settingsApi.updateUnit(ask.id, { isActive: false }), `${ask.code} is not in use now. Saved records keep it.`)} testID={`unit-deactivate-${ask.code}`} /> : null)
                : <Button title="Delete" loading={busy === 'delete'} onPress={() => void act('delete', () => settingsApi.removeUnit(ask.id), `${ask.code} is deleted.`)} testID={`unit-delete-yes-${ask.code}`} />}
            </>
          )}>
          {asking.blocked ? <ErrorBanner message={asking.blocked} testID="units-problem" /> : null}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

// "20 Metre in Feet": only units that measure the same thing are offered on the second line. The server does the sum.
function Converter({ units }: { units: Unit[] }) {
  const options = units.filter((u) => u.factorToBase != null && units.some((x) => convertsTo(units, u.code, x.code)));
  const [qty, setQty] = useState('1');
  const [from, setFrom] = useState('m');
  const [to, setTo] = useState('ft');
  const [result, setResult] = useState('');
  const source = options.find((u) => sameUnit(u.code, from)) ?? options[0];
  const others = source ? options.filter((u) => convertsTo(units, source.code, u.code)) : [];
  const target = others.find((u) => sameUnit(u.code, to)) ?? others[0];
  const n = parseNumber(qty);
  const [a, b] = [source?.code, target?.code];
  useEffect(() => {
    let live = true;
    setResult('');
    if (n == null || !a || !b) return undefined;
    settingsApi.convert(a, b, n).then((r) => { if (live) setResult(`${fmt(Number(r.to.qty.toPrecision(6)))} ${target?.name ?? b}`); }).catch((e) => { if (live) setResult(errText(e)); });
    return () => { live = false; };
  }, [a, b, n, target?.name]);
  if (!source) return null;
  const list = (us: Unit[]) => us.map((u) => ({ value: u.code, label: u.name }));
  return (
    <Panel title="Change One Unit To Another" testID="converter" style={{ width: '100%', maxWidth: 720 }}>
      <TextField label="How Much" value={qty} onChangeText={setQty} inputMode="decimal" testID="conv-qty" />
      <SelectField label="From" value={source.code} onChange={setFrom} options={list(options)} testID="conv-from" />
      <SelectField label="To" value={target?.code ?? ''} onChange={setTo} options={list(others)} testID="conv-to" />
      <Text style={styles.big} accessibilityLiveRegion="polite" testID="conv-result">{n == null ? 'Type a number' : result}</Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  b: { fontWeight: '600' },
  big: { fontSize: 24, lineHeight: 32, fontWeight: '600', color: colors.text },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  ok: { fontSize: 15, color: colors.success, fontWeight: '600' },
});
