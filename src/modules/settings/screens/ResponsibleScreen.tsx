import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radius, type } from '../../../shared/designSystem';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { TextField } from '../../../shared/ui/TextField';
import { ROLE_LABEL } from '../../team/types';
import type { Role } from '../../auth/types';
import { useAction, useData } from '../../inventory/ui';
import { settingsApi } from '../settingsApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Responsible'>;
const PART: Record<string, string> = { material_request: 'Material Request', supplier_order: 'Supplier Order', boq_change: 'BOQ Change', supplier_payment: 'Supplier Payment', contractor_bill: 'Contractor Bill', expense: 'Expense', local_purchase: 'Local Purchase' };
const MAX = 10;

// For each part of the work, the 1 to 10 people responsible for it. A list to read: it changes nobody's access.
export function ResponsibleScreen({ navigation }: Props) {
  const wide = useWindowDimensions().width >= 900;
  const fetcher = useCallback(() => settingsApi.responsible(), []);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [open, setOpen] = useState<{ part: string; ids: string[] } | null>(null);
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState('');

  const pick = (part: string, ids: string[]) => { setProblem(''); setSaved(''); setQ(''); setOpen({ part, ids }); };
  const toggle = (id: string) => {
    if (!open) return;
    const on = open.ids.includes(id);
    if (!on && open.ids.length >= MAX) return setProblem(`You can mark up to ${MAX} people.`);
    setProblem('');
    setOpen({ ...open, ids: on ? open.ids.filter((x) => x !== id) : [...open.ids, id] });
  };
  const save = async () => {
    if (!open) return;
    if (!open.ids.length) return setProblem('Mark at least one person.');
    if (await run('save', () => settingsApi.setResponsible(open.part, open.ids))) { setSaved(`${PART[open.part]} is saved.`); setOpen(null); }
  };
  const editor = data && open ? (
    <View style={[styles.card, styles.pad, wide && styles.side]} testID="responsible-editor">
      <Text style={styles.name}>{PART[open.part]}</Text>
      <TextField label="Search A Name" value={q} onChangeText={setQ} testID="responsible-search" />
      {data.people.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).map((p) => {
        const on = open.ids.includes(p.id);
        return (
          <Pressable key={p.id} onPress={() => toggle(p.id)} style={[styles.person, on && styles.on]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} testID={`responsible-${p.id}`}>
            <View style={styles.flex}><Text style={styles.name}>{p.name}</Text><Text style={styles.small}>{ROLE_LABEL[p.role as Role] ?? p.role}</Text></View>
            {on ? <Text style={styles.tick}>✓</Text> : null}
          </Pressable>
        );
      })}
      <Text style={styles.small} testID="responsible-count">{open.ids.length} of {MAX} marked. You can mark 1 to {MAX} people for each part.</Text>
      {problem ? <ErrorBanner message={problem} testID="responsible-problem" /> : null}
      <View style={styles.actions}><Button title="Cancel" variant="outline" onPress={() => setOpen(null)} /><Button title="Save" loading={busy === 'save'} onPress={() => void save()} testID="responsible-save" /></View>
    </View>
  ) : null;

  return (
    <AppScreen title="Who Is Responsible" onBack={() => navigation.navigate('Dashboard')} testID="responsible-screen">
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {saved ? <Text style={styles.done} testID="responsible-saved">{saved}</Text> : null}
      <View style={wide ? styles.two : undefined}>
        {data && (wide || !open) ? (
          <View style={[styles.card, styles.flex]}>
            {data.parts.map((p, i) => (
              <View key={p.part} style={[styles.row, i > 0 && styles.line, open?.part === p.part && styles.current]} testID={`part-${p.part}`}>
                <Text style={[styles.name, styles.part]}>{PART[p.part] ?? p.part}</Text>
                <View style={styles.chips}>{p.people.length ? p.people.map((x) => <Text key={x.id} style={styles.chip}>{x.name}</Text>) : <Text style={styles.small}>Nobody marked yet</Text>}</View>
                <Text style={styles.small}>{p.people.length} of {MAX}</Text>
                {data.canEdit ? <Button title="Choose" variant="outline" onPress={() => pick(p.part, p.people.map((x) => x.id))} testID={`choose-${p.part}`} /> : null}
              </View>
            ))}
          </View>
        ) : null}
        {editor}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  two: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 }, flex: { flex: 1 }, side: { width: 320 }, pad: { padding: 14, gap: 10 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 14 },
  line: { borderTopWidth: 1, borderTopColor: colors.border }, current: { backgroundColor: colors.primarySoft },
  part: { width: 150 }, chips: { flexGrow: 1, flexBasis: 160, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { fontSize: type.small, color: colors.text, backgroundColor: colors.primarySoft, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  person: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  on: { borderColor: colors.primary, backgroundColor: colors.primarySoft }, tick: { fontSize: 16, fontWeight: '700', color: colors.primary },
  name: { fontSize: type.body, fontWeight: '700', color: colors.text }, small: { fontSize: type.small, color: colors.textMuted },
  done: { fontSize: type.body, color: colors.success, fontWeight: '600' }, actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
});
