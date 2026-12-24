import { useState } from 'react';
import { StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import type { PermissionInfo } from '../types';

type Props = { catalog: PermissionInfo[]; value: string[]; onChange: (next: string[]) => void; disabled?: boolean };

const GAP = spacing.sm;
// Four category cards in a row on a desktop, two on a tablet, one on a phone.
export const permissionColumns = (screenWidth: number) => (screenWidth >= 1100 ? 4 : screenWidth >= 640 ? 2 : 1);

// One compact card per permission category, an on/off switch per permission. Same component wherever access is
// set (create employee, edit employee); it only edits the list of permission keys it is given.
export function PermissionEditor({ catalog, value, onChange, disabled }: Props) {
  const cols = permissionColumns(useWindowDimensions().width);
  const [width, setWidth] = useState(0);
  const groups = [...new Set(catalog.map((p) => p.group))];
  const toggle = (key: string, on: boolean) => onChange(on ? [...new Set([...value, key])] : value.filter((k) => k !== key));
  // Exact card width once the row has been measured; an even share until then.
  const card = width ? { width: Math.floor((width - GAP * (cols - 1)) / cols) } : { width: `${Math.floor(100 / cols) - (cols > 1 ? 1 : 0)}%` as const };

  return (
    <View style={styles.wrap} testID="permission-editor" accessibilityLabel={`Access, ${cols} per row`} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {groups.map((g) => {
        const items = catalog.filter((p) => p.group === g);
        return (
          <View key={g} style={[styles.group, card]} testID={`perm-group-${g}`}>
            <View style={styles.head}>
              <Text style={styles.groupTitle} accessibilityRole="header">{g}</Text>
              <Text style={styles.count}>{items.filter((p) => value.includes(p.key)).length}/{items.length}</Text>
            </View>
            {items.map((p) => (
              <View key={p.key} style={styles.row}>
                <Text style={styles.label}>{p.label}</Text>
                <Switch value={value.includes(p.key)} onValueChange={(on) => toggle(p.key, on)} disabled={disabled} accessibilityLabel={p.label} testID={`perm-${p.key}`} />
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, alignItems: 'flex-start' },
  group: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.sm, gap: 2, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 4, marginBottom: 2, borderBottomWidth: 1, borderBottomColor: colors.border },
  groupTitle: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  count: { fontSize: 12, color: colors.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, minHeight: 32 },
  label: { fontSize: 13, color: colors.text, flexShrink: 1 },
});
