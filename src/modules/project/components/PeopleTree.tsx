import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, palette, radius, type } from '../../../shared/designSystem';
import { ROLE_LABEL } from '../../team/types';
import type { Role } from '../../auth/types';
import type { AssignableUser } from '../types';

// Levels from the top. A request goes up: everyone on the levels above gets the message.
const LEVELS: Role[][] = [['owner', 'director', 'admin'], ['hod', 'project_manager'], ['purchaser', 'accounts', 'hr', 'store_incharge', 'service_head'], ['engineer'], ['supervisor', 'staff', 'contractor']];

export function PeopleTree({ people, onOpen }: { people: AssignableUser[]; onOpen?: (id: string) => void }) {
  const last = LEVELS.length - 1;
  const at = (u: AssignableUser) => { const i = LEVELS.findIndex((l) => l.includes(u.role as Role)); return i < 0 ? last : i; };
  const levels = LEVELS.map((_, i) => people.filter((u) => at(u) === i)).filter((l) => l.length);
  return (
    <View style={styles.card} testID="people-tree">
      {levels.map((row, i) => (
        <View key={i} style={styles.level}>
          {i > 0 ? <View style={styles.stem} /> : null}
          {row.length > 1 && i > 0 ? <View style={styles.bar} /> : null}
          <View style={styles.row}>
            {row.map((u) => (
              <Pressable key={u.id} onPress={onOpen && (() => onOpen(u.id))} disabled={!onOpen} accessibilityRole={onOpen ? 'link' : undefined} style={[styles.box, i === 0 && styles.top]} testID={`tree-${u.email}`}>
                <Text style={[styles.name, i === 0 && styles.onTop]} numberOfLines={1}>{u.name}</Text>
                <Text style={[styles.role, i === 0 && styles.onTop]} numberOfLines={1}>{ROLE_LABEL[u.role as Role] ?? u.role}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      <Text style={styles.note}>When someone asks for something, the levels above get a message. Any of them who has the permission can approve.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, padding: 16, alignItems: 'center' },
  level: { alignItems: 'center', alignSelf: 'stretch' },
  stem: { width: 1, height: 22, backgroundColor: palette.sky },
  bar: { height: 1, width: '60%', backgroundColor: palette.sky, marginBottom: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  box: { minWidth: 132, minHeight: 52, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: palette.sky, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  top: { backgroundColor: palette.navy, borderColor: palette.navy },
  name: { fontSize: type.body, fontWeight: '700', color: colors.text },
  role: { fontSize: type.small, color: colors.textMuted },
  onTop: { color: '#fff' },
  note: { fontSize: type.small, color: colors.textMuted, marginTop: 18, textAlign: 'center' },
});
