import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radius } from '../../../shared/designSystem';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { lit } from '../../../shared/ui/Glass';
import { Icon } from '../../../shared/ui/Icon';
import { DataTable } from '../../../shared/ui/DataTable';
import { Bar, Panel, SearchBox, useWide } from '../../../shared/ui/page';
import { ROLE_LABEL } from '../../team/types';
import type { Role } from '../../auth/types';
import { useAction, useData } from '../../inventory/ui';
import { settingsApi } from '../settingsApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Responsible'>;
const PART: Record<string, string> = { material_request: 'Material Request', supplier_order: 'Supplier Order', boq_change: 'BOQ Change', supplier_payment: 'Supplier Payment', contractor_bill: 'Contractor Bill', expense: 'Expense', local_purchase: 'Local Purchase' };
const MAX = 10;

// For each part of the work, the 1 to 10 people responsible for it. A list to read: it changes nobody's access.
export function ResponsibleScreen({ navigation, route }: Props) {
  const wide = useWide(1000);
  const phone = !useWide(700);
  const fetcher = useCallback(() => settingsApi.responsible(), []);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const page = useRowPage(navigation, route); // the people of one part are chosen on its own page
  const [open, setOpen] = useState<{ part: string; ids: string[] } | null>(null);
  const [q, setQ] = useState('');

  // What is marked now, when a part's page opens.
  useEffect(() => {
    const part = data?.canEdit ? data.parts.find((p) => p.part === page.open) : undefined;
    setOpen((o) => (!part ? null : o?.part === part.part ? o : { part: part.part, ids: part.people.map((x) => x.id) }));
  }, [data, page.open]);
  useEffect(() => navigation.addListener?.('focus', () => { void reload(); }), [navigation, reload]);
  const pick = (part: string) => { setProblem(''); setQ(''); page.show(part); };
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
    if (await run('save', () => settingsApi.setResponsible(open.part, open.ids))) page.hide();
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
      <View style={[styles.card, styles.count]}><Text style={styles.name} testID="responsible-count">{open.ids.length} of {MAX} marked</Text><Text style={styles.small}>1 to {MAX} people</Text></View>
      {problem ? <ErrorBanner message={problem} testID="responsible-problem" /> : null}
    </>
  ) : null;

  if (open) {
    return (
      <AppScreen key="people" title={PART[open.part] ?? open.part} help={`Choose 1 to ${MAX} people for this part`} onBack={page.hide} right={phone ? undefined : saveButton} footer={phone ? saveButton : undefined} testID="responsible-editor">
        <Text style={styles.text}>Mark the people responsible for this part.</Text>
        <Panel style={styles.form} testID="responsible-people">{people}</Panel>
      </AppScreen>
    );
  }
  return (
    <AppScreen title="Who Is Responsible" onBack={() => navigation.navigate('Dashboard')} testID="responsible-screen">
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {data ? (
        <DataTable rows={data.parts} keyOf={(p) => p.part} rowTestID={(p) => `part-${p.part}`} onRowPress={data.canEdit ? (p) => pick(p.part) : undefined} testID="responsible-table" columns={[
          { key: 'part', label: 'Part', width: 180, render: (p) => PART[p.part] ?? p.part },
          { key: 'who', label: 'Responsible People', width: 360, render: (p) => p.people.map((x) => x.name).join(', ') || 'Nobody marked yet' },
          { key: 'count', label: 'People', width: 100, align: 'right', render: (p) => `${p.people.length} of ${MAX}` },
          ...(data.canEdit ? [{ key: 'act', label: '', width: 120, align: 'right' as const, noExport: true, render: (p: { part: string }) => <Button title="Choose" variant="outline" onPress={() => pick(p.part)} testID={`choose-${p.part}`} /> }] : []),
        ]} />
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  form: { width: '100%', maxWidth: 720 },
  flex: { flex: 1 },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, overflow: 'hidden' },
  lit: { backgroundColor: colors.primarySoft },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  on: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primarySoft },
  count: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  name: { fontSize: 15.5, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  small: { fontSize: 14, color: colors.textMuted },
});
