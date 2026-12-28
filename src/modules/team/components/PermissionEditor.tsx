import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, glass, radius } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { Icon } from '../../../shared/ui/Icon';
import { Tabs, useWide } from '../../../shared/ui/page';
import { ACTIONS, keysOf, partsFor, roleSeesAll, SEES_ALL, type Part } from '../access';
import { ROLE_LABEL, type PermissionInfo } from '../types';
import type { Role } from '../../auth/types';

type Props = { catalog: PermissionInfo[]; value: string[]; onChange: (next: string[]) => void; role?: string; disabled?: boolean };

// Two tables side by side on a computer, one on a tablet and a phone.
export const permissionColumns = (screenWidth: number) => (screenWidth >= 1200 ? 2 : 1);
const SEES = [
  { value: 'full', label: 'Full', text: 'Sees every project of the company' },
  { value: 'own', label: 'Own', text: 'Sees only own projects and own entries' },
];

// What a person can do: Full or Own, then a tick for each part of the app. The same block wherever access is
// set (add a person, change access); it only edits the list of permission keys it is given.
export function PermissionEditor({ catalog, value, onChange, role = '', disabled }: Props) {
  const wide = useWide(600);
  const cols = permissionColumns(useWindowDimensions().width);
  const parts = partsFor(catalog);
  const all = catalog.map((c) => c.key);
  const set = (keys: string[], on: boolean) => { if (!disabled) onChange(on ? [...new Set([...value, ...keys])] : value.filter((k) => !keys.includes(k))); };
  const sees = value.includes(SEES_ALL) ? 'full' : 'own';
  const setSees = (v: string) => set([SEES_ALL], v === 'full');
  const buttons = (
    <View style={styles.buttons}>
      <Button title="Clear All" variant="outline" disabled={disabled} style={wide ? undefined : styles.grow} onPress={() => onChange(value.filter((k) => k === SEES_ALL))} testID="perm-clear" />
      <Button title="Select All" icon="check" variant="outline" disabled={disabled} style={wide ? undefined : styles.grow} onPress={() => onChange(all.filter((k) => k !== SEES_ALL || value.includes(k)))} testID="perm-all" />
    </View>
  );
  // The first box of each right carries its test id.
  const first = new Set<string>();
  const box = (key: string, keys: string[], label: string, testID?: string) => {
    const on = keys.every((k) => value.includes(k));
    return (
      <Pressable key={key} onPress={() => set(keys, !on)} disabled={disabled} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on, disabled }} aria-checked={on} testID={testID} style={[styles.cell, wide && styles.cellWide]}>
        <View style={[styles.box, on && styles.boxOn]}>{on ? <Icon name="check" size={16} color="#FFFFFF" strokeWidth={2.4} /> : null}</View>
      </Pressable>
    );
  };
  const table = (rows: Part[], n: number) => (
    <View key={n} style={[styles.table, cols > 1 && styles.half]}>
      <View style={[styles.row, styles.head]}>
        <Text style={[styles.part, styles.headText]}>Part</Text>
        {[...ACTIONS.map((a) => (a === 'Approve' && !wide ? 'Allow' : a)), ...(wide ? ['All'] : [])].map((a) => <Text key={a} style={[styles.cell, wide && styles.cellWide, styles.headText, !wide && styles.headSmall]}>{a}</Text>)}
      </View>
      {rows.map((p) => (
        <View key={p.name} style={[styles.row, styles.line]}>
          <Text style={styles.part}>{p.name}</Text>
          {p.keys.map((k, i) => {
            if (!k) return <Text key={ACTIONS[i]} style={[styles.cell, wide && styles.cellWide, styles.none]} accessibilityLabel="Cannot be set">–</Text>;
            const id = first.has(k) ? undefined : `perm-${k}`;
            first.add(k);
            return box(ACTIONS[i], [k], `${p.name}, ${ACTIONS[i]}`, id);
          })}
          {wide ? box('all', keysOf(p), `${p.name}, all`) : null}
        </View>
      ))}
    </View>
  );
  const half = Math.ceil(parts.length / cols);
  return (
    <View style={styles.wrap} testID="permission-editor">
      {wide ? (
        <View style={styles.choose} accessibilityRole="radiogroup" accessibilityLabel="What this person sees">
          {SEES.map((o) => {
            const on = o.value === sees;
            return (
              <Pressable key={o.value} onPress={() => setSees(o.value)} disabled={disabled} accessibilityRole="radio" accessibilityState={{ selected: on, disabled }} aria-checked={on} testID={`perm-sees-${o.value}`} style={[styles.option, on && styles.optionOn]}>
                <View style={styles.grow}><Text style={styles.bold}>{o.label}</Text><Text style={styles.small}>{o.text}</Text></View>
                {on ? <Icon name="check" size={20} color={colors.text} /> : null}
              </Pressable>
            );
          })}
          {buttons}
        </View>
      ) : (
        <>
          <Tabs label="What this person sees" options={SEES} value={sees} onChange={setSees} testID="perm-sees" />
          <Text style={styles.text}>{sees === 'full' ? 'Full: sees every project of the company.' : 'Own: sees only own projects and own entries.'}</Text>
          {buttons}
        </>
      )}
      {roleSeesAll(role) && sees === 'own' ? <Text style={styles.small} testID="perm-role-note">A {ROLE_LABEL[role as Role]} can look at every project, but can change only own projects.</Text> : null}
      <View style={styles.tables}>{Array.from({ length: cols }, (_, n) => table(parts.slice(n * half, (n + 1) * half), n))}</View>
      <Text style={styles.small}>Some ticks change together, because they are one right. A line (–) means there is nothing to set there.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  grow: { flex: 1 },
  buttons: { flexDirection: 'row', gap: 10 },
  choose: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 14 },
  option: { flexGrow: 1, flexBasis: 260, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 60, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft, boxShadow: `inset 0 0 0 1px ${colors.primary}` },
  tables: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  table: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
  half: { flexBasis: 0 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 12 },
  head: { minHeight: 42 },
  line: { borderTopWidth: 1, borderColor: glass.line },
  part: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: '500', color: colors.text, paddingLeft: 4 },
  headText: { fontSize: 15, fontWeight: '500', color: '#3C4A63', lineHeight: 42 },
  headSmall: { fontSize: 13.5 },
  cell: { width: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center', textAlign: 'center', textAlignVertical: 'center' },
  cellWide: { width: 66 },
  none: { lineHeight: 44, color: colors.textMuted },
  box: { width: 24, height: 24, borderRadius: 5, borderWidth: 1, borderColor: '#9FB0C9', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  bold: { fontSize: 15, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
