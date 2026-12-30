import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, palette, radius } from '../designSystem';

type Props<T extends string> = { label: string; options: readonly { value: T; label: string }[]; value: readonly T[]; onPick: (v: T) => void; many?: boolean; testID: string };

// A short list of choices as boxes that share the row. many: more than one box can be on.
export function ChoiceBoxes<T extends string>({ label, options, value, onPick, many, testID }: Props<T>) {
  return (
    <View style={styles.gap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row} accessibilityRole={many ? undefined : 'radiogroup'} role={many ? 'group' : undefined} accessibilityLabel={label}>
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <Pressable key={o.value} onPress={() => onPick(o.value)} accessibilityRole={many ? 'checkbox' : 'radio'} accessibilityState={many ? { checked: on } : { selected: on }} aria-checked={on} style={[styles.box, options.length > 6 && styles.tight, on && styles.on]} testID={`${testID}-${o.value}`}>
              <Text style={[styles.text, on && styles.b]} numberOfLines={1}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  box: { flexGrow: 1, minHeight: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  tight: { paddingHorizontal: 3, marginHorizontal: -1 }, // the seven days fit one row of a phone
  on: { borderColor: palette.blue, borderWidth: 2, backgroundColor: colors.primarySoft },
  text: { fontSize: 14, color: colors.text }, b: { fontWeight: '600' },
  label: { fontSize: 14, color: colors.textMuted },
});
