import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, palette, radius } from '../../../shared/designSystem';
import { useWide } from '../../../shared/ui/page';
import { ROLE_LABEL } from '../../team/types';
import type { Role } from '../../auth/types';
import type { AssignableUser } from '../types';

// Levels from the top. A request goes up: everyone on the levels above gets the message.
const LEVELS: Role[][] = [['owner', 'director', 'admin'], ['hod', 'project_manager'], ['purchaser', 'accounts', 'hr', 'store_incharge', 'service_head'], ['engineer'], ['supervisor', 'staff', 'contractor']];
type Person = Pick<AssignableUser, 'id' | 'name' | 'role' | 'email'>;
export function levelsOf<T extends { role?: string | null }>(people: T[]): T[][] {
  const last = LEVELS.length - 1;
  const at = (u: T) => { const i = LEVELS.findIndex((l) => l.includes(u.role as Role)); return i < 0 ? last : i; };
  return LEVELS.map((_, i) => people.filter((u) => at(u) === i)).filter((l) => l.length);
}
const chunk = <T,>(all: T[], size: number) => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, i * size + size));

// One box of the tree, joined to the row above it.
type Box = { key: string; name: string; sub?: string; look?: 'top' | 'plain' | 'soft' | 'ring' | 'told' | 'add'; onPress?: () => void; testID?: string };
export function Tree({ rows, testID }: { rows: Box[][]; testID?: string }) {
  const phone = !useWide(600);
  const lines = rows.flatMap((r) => chunk(r, phone ? 2 : 5));
  return (
    <View style={styles.tree} testID={testID}>
      {lines.map((row, i) => (
        <View key={row[0]?.key} style={styles.level}>
          {i > 0 ? <View style={styles.stem} /> : null}
          <View style={styles.row}>
            {row.length % 2 === 0 && i < lines.length - 1 ? <View style={styles.trunk} /> : null}
            {row.map((b, n) => (
              <View key={b.key} style={[styles.cell, phone && styles.cellPhone]}>
                {i > 0 ? (
                  <View style={styles.join}>
                    <View style={[styles.half, n > 0 && styles.over]} /><View style={styles.drop} /><View style={[styles.half, n < row.length - 1 && styles.over]} />
                  </View>
                ) : null}
                <Pressable onPress={b.onPress} disabled={!b.onPress} accessibilityRole={b.onPress ? 'button' : undefined} style={[styles.box, b.look && styles[b.look]]} testID={b.testID}>
                  <Text style={[styles.name, b.look === 'top' && styles.onTop, b.look === 'add' && styles.addText]} numberOfLines={1}>{b.name}</Text>
                  {b.sub ? <Text style={[styles.role, b.look === 'top' && styles.onTop]} numberOfLines={2}>{b.sub}</Text> : null}
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function PeopleTree({ people, onOpen, onAdd }: { people: Person[]; onOpen?: (id: string) => void; onAdd?: () => void }) {
  const phone = !useWide(600);
  const levels = levelsOf(people);
  const rows: Box[][] = levels.map((l, i) => l.map((u) => ({
    key: u.id, name: u.name, sub: ROLE_LABEL[u.role as Role] ?? u.role, look: i === 0 ? 'top' : i === levels.length - 1 && i > 1 ? 'soft' : 'plain', onPress: onOpen && (() => onOpen(u.id)), testID: `tree-${u.email}`,
  })));
  if (onAdd && !phone) (rows.length > 1 ? rows[rows.length - 1]! : (rows[rows.length] = [])).push({ key: 'add', name: 'Add Person', look: 'add', onPress: onAdd, testID: 'tree-add' });
  const tree = <View style={styles.card} testID="people-tree"><Tree rows={rows} />{phone ? null : <View style={styles.notes}>
    <Text style={styles.note}><Text style={styles.name}>Asks go up.</Text> Everyone on the levels above gets the message and the mail.</Text>
    <Text style={styles.note}><Text style={styles.name}>Any level above can approve,</Text> if that person has the permission.</Text>
    <Text style={styles.note}><Text style={styles.name}>Every project has its own tree.</Text> A person’s level comes from their role.</Text>
  </View>}</View>;
  return phone ? <>{tree}<Text style={styles.text}>When someone asks, all levels above get the message and the mail. Any of them with permission can approve.</Text></> : tree;
}

const LINE = '#B9C6D8';
const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, padding: 18, gap: 24 },
  tree: { alignItems: 'center' },
  level: { alignSelf: 'stretch', alignItems: 'center' },
  stem: { width: 1.5, height: 20, backgroundColor: LINE },
  row: { flexDirection: 'row', justifyContent: 'center', alignSelf: 'stretch' },
  cell: { flexGrow: 1, flexBasis: 0, maxWidth: 270, minWidth: 0, alignItems: 'center' },
  cellPhone: { maxWidth: 190 },
  trunk: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1.5, marginLeft: -0.75, backgroundColor: LINE },
  join: { flexDirection: 'row', alignSelf: 'stretch', height: 20 },
  half: { flex: 1, height: 1.5 },
  over: { backgroundColor: LINE },
  drop: { width: 1.5, height: 20, backgroundColor: LINE },
  box: { width: '90%', maxWidth: 205, minHeight: 58, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: LINE, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  plain: {},
  top: { backgroundColor: palette.navy, borderColor: palette.navy },
  soft: { backgroundColor: colors.primarySoft },
  told: { borderColor: palette.blue, borderWidth: 2 },
  ring: { borderColor: palette.orange, borderWidth: 2 },
  add: { borderStyle: 'dashed' },
  name: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  role: { fontSize: 14, lineHeight: 19, color: colors.textMuted, textAlign: 'center' },
  onTop: { color: '#FFFFFF' },
  addText: { color: colors.primary },
  notes: { flexDirection: 'row', flexWrap: 'wrap', gap: 24, borderTopWidth: 1, borderColor: colors.border, paddingTop: 18 },
  note: { flexGrow: 1, flexBasis: 240, fontSize: 15, lineHeight: 22, color: colors.text },
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
});
