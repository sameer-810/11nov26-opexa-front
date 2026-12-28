import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, glass, radius } from '../../../shared/designSystem';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { lit } from '../../../shared/ui/Glass';
import { Icon } from '../../../shared/ui/Icon';
import { Bar, Panel, SearchBox, Split, useWide } from '../../../shared/ui/page';
import { ROLE_LABEL } from '../../team/types';
import type { Role } from '../../auth/types';
import { useAction, useData } from '../../inventory/ui';
import { settingsApi } from '../settingsApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Responsible'>;
const PART: Record<string, string> = { material_request: 'Material Request', supplier_order: 'Supplier Order', boq_change: 'BOQ Change', supplier_payment: 'Supplier Payment', contractor_bill: 'Contractor Bill', expense: 'Expense', local_purchase: 'Local Purchase' };
const MAX = 10;
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// For each part of the work, the 1 to 10 people responsible for it. A list to read: it changes nobody's access.
export function ResponsibleScreen({ navigation }: Props) {
  const wide = useWide(1000);
  const phone = !useWide(700);
  const fetcher = useCallback(() => settingsApi.responsible(), []);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [open, setOpen] = useState<{ part: string; ids: string[] } | null>(null);
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState('');

  const pick = (part: string, ids: string[]) => { setProblem(''); setSaved(''); setQ(''); setOpen({ part, ids }); };
  // On a computer the first part is open from the start.
  useEffect(() => { if (wide && data?.canEdit && data.parts[0]) setOpen((o) => o ?? { part: data.parts[0].part, ids: data.parts[0].people.map((x) => x.id) }); }, [wide, data]);
  const toggle = (id: string) => {
    if (!open) return;
    const on = open.ids.includes(id);
    if (!on && open.ids.length >= MAX) return setProblem(`You can mark up to ${MAX} people.`);
    setProblem('');
    setSaved('');
    setOpen({ ...open, ids: on ? open.ids.filter((x) => x !== id) : [...open.ids, id] });
  };
  const save = async () => {
    if (!open) return;
    if (!open.ids.length) return setProblem('Mark at least one person.');
    if (await run('save', () => settingsApi.setResponsible(open.part, open.ids))) { setSaved(`${PART[open.part] ?? open.part} is saved.`); if (!wide) setOpen(null); }
  };
  const saveButton = open && data?.canEdit ? <Button title="Save" loading={busy === 'save'} onPress={() => void save()} style={phone ? styles.flex : undefined} testID="responsible-save" /> : undefined;
  const people = data && open ? (
    <>
      {data.people.length > 8 || wide ? <Bar><SearchBox label="Search A Name" value={q} onChange={setQ} testID="responsible-search" /></Bar> : null}
      {data.people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).map((p) => {
        const on = open.ids.includes(p.id);
        return (
          <Pressable key={p.id} onPress={() => toggle(p.id)} style={(st) => [styles.person, lit(st) && styles.lit, on && styles.on]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} testID={`responsible-${p.id}`}>
            <View style={styles.flex}><Text style={styles.name}>{p.name}</Text><Text style={styles.small}>{ROLE_LABEL[p.role as Role] ?? p.role}</Text></View>
            {on ? <Icon name="check" size={18} color={colors.text} /> : null}
          </Pressable>
        );
      })}
      {wide ? <Text style={styles.text} testID="responsible-count">{open.ids.length} of {MAX} marked. You can mark 1 to {MAX} people for each part.</Text>
        : <View style={[styles.card, styles.count]}><Text style={styles.name} testID="responsible-count">{open.ids.length} of {MAX} marked</Text><Text style={styles.small}>1 to {MAX} people</Text></View>}
      {problem ? <ErrorBanner message={problem} testID="responsible-problem" /> : null}
    </>
  ) : null;

  if (!wide && open) {
    return (
      <AppScreen key="people" title={PART[open.part] ?? open.part} help={`Choose 1 to ${MAX} people for this part`} onBack={() => setOpen(null)} right={phone ? undefined : saveButton} footer={phone ? saveButton : undefined} testID="responsible-editor">
        <Text style={styles.text}>Mark the people responsible for this part.</Text>
        {people}
      </AppScreen>
    );
  }
  return (
    <AppScreen title="Who Is Responsible" onBack={() => navigation.navigate('Dashboard')} right={saveButton} testID="responsible-screen">
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {saved ? <Text style={styles.done} testID="responsible-saved">{saved}</Text> : null}
      {data ? (
        <Split width={330}
          main={(
            <View style={styles.card}>
              {wide ? <View style={[styles.row, styles.head]}><Text style={[styles.th, styles.part]}>Part</Text><Text style={[styles.th, styles.flex]}>Responsible People</Text><Text style={styles.th}>People</Text></View> : null}
              {data.parts.map((p, i) => {
                const count = <Text style={styles.name}>{p.people.length} of {MAX}</Text>;
                const names = <View style={[styles.chips, wide && styles.flex]}>{p.people.length ? p.people.map((x) => <View key={x.id} style={styles.chip}><View style={styles.face}><Text style={styles.faceText}>{initials(x.name)}</Text></View><Text style={styles.chipText}>{x.name}</Text></View>) : <Text style={styles.small}>Nobody marked yet</Text>}</View>;
                const title = <Text style={[styles.name, wide ? styles.part : styles.flex]}>{PART[p.part] ?? p.part}</Text>;
                const body = wide ? <>{title}{names}{count}</> : <><View style={styles.titleRow}>{title}{count}</View>{names}</>;
                const box = [wide ? styles.row : styles.phoneRow, (i > 0 || wide) && styles.line, wide && open?.part === p.part && styles.lit];
                return (
                  <View key={p.part} testID={`part-${p.part}`}>
                    {data.canEdit ? <Pressable onPress={() => pick(p.part, p.people.map((x) => x.id))} accessibilityRole="button" accessibilityLabel={`Choose people for ${PART[p.part] ?? p.part}`} accessibilityState={{ selected: open?.part === p.part }} style={(st) => [box, lit(st) && styles.lit]} testID={`choose-${p.part}`}>{body}</Pressable>
                      : <View style={box}>{body}</View>}
                  </View>
                );
              })}
            </View>
          )}
          side={people ? <Panel title={open ? PART[open.part] ?? open.part : ''} testID="responsible-editor">{people}</Panel> : null}
        />
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingHorizontal: 18, paddingVertical: 10 },
  head: { minHeight: 44 },
  th: { fontSize: 15, fontWeight: '500', color: '#3C4A63' },
  phoneRow: { gap: 8, padding: 14 },
  titleRow: { flexDirection: 'row', gap: 10 },
  line: { borderTopWidth: 1, borderTopColor: glass.line },
  lit: { backgroundColor: colors.primarySoft },
  part: { width: 150 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.primarySoft, borderRadius: 99, paddingLeft: 4, paddingRight: 12, paddingVertical: 4 },
  chipText: { fontSize: 14.5, color: colors.text },
  face: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  faceText: { fontSize: 10.5, fontWeight: '600', color: '#fff' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  on: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primarySoft },
  count: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  name: { fontSize: 15.5, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  small: { fontSize: 14, color: colors.textMuted },
  done: { fontSize: 15, color: colors.success, fontWeight: '600' },
});
