import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing } from '../designSystem';
import { Icon } from './Icon';

export type SelectOption = { value: string; label: string; hint?: string };
type Props = { label: string; options: SelectOption[]; value: string; onChange: (v: string) => void; placeholder?: string; startOpen?: boolean; testID?: string;
  // Several selects side by side: a smaller one-line label, and a closed box of one height (the chosen option's hint stays in the list).
  compact?: boolean };

// Searchable dropdown for long lists (projects, clients...). Options carry `${testID}-${value}` like ChoiceChips.
export function SelectField({ label, options, value, onChange, placeholder = 'Select…', startOpen = false, testID, compact = false }: Props) {
  const [open, setOpen] = useState(startOpen);
  const [q, setQ] = useState('');
  const chosen = options.find((o) => o.value === value);
  const term = q.trim().toLowerCase();
  const shown = term ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(term)) : options;
  const pick = (v: string) => { onChange(v); setOpen(false); setQ(''); };
  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, compact && styles.labelCompact]} numberOfLines={compact ? 1 : undefined}>{label}</Text>
      <Pressable onPress={() => setOpen((x) => !x)} style={[styles.box, open && styles.boxOpen]} accessibilityRole="combobox" accessibilityLabel={label} accessibilityState={{ expanded: open }} aria-expanded={open} testID={testID}>
        <View style={styles.flex}>
          <Text style={chosen ? styles.value : styles.placeholder} numberOfLines={1}>{chosen ? chosen.label : placeholder}</Text>
          {chosen?.hint && !compact ? <Text style={styles.hint} numberOfLines={1}>{chosen.hint}</Text> : null}
        </View>
        <Icon name="chevronDown" size={18} color={colors.textMuted} />
      </Pressable>
      {open ? (
        <View style={styles.menu}>
          <TextInput value={q} onChangeText={setQ} placeholder="Type to search" placeholderTextColor={colors.textMuted} autoFocus style={styles.search} accessibilityLabel={`Search ${label}`} testID={testID ? `${testID}-search` : undefined} />
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {shown.map((o) => (
              <Pressable key={o.value} onPress={() => pick(o.value)} style={({ pressed }) => [styles.option, (pressed || o.value === value) && styles.optionOn]} accessibilityRole="button" testID={testID ? `${testID}-${o.value}` : undefined}>
                <Text style={styles.value}>{o.label}</Text>
                {o.hint ? <Text style={styles.hint}>{o.hint}</Text> : null}
              </Pressable>
            ))}
            {!shown.length ? <Text style={[styles.hint, styles.pad]}>Nothing matches “{q}”.</Text> : null}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  flex: { flex: 1 },
  label: { fontSize: 15, fontWeight: '500', color: colors.textMuted, textTransform: 'capitalize' },
  labelCompact: { fontSize: 14 },
  box: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: colors.surface, minHeight: 44 },
  boxOpen: { borderColor: colors.action, boxShadow: `inset 0 0 0 1px ${colors.action}` },
  value: { fontSize: 15.5, color: colors.text },
  placeholder: { fontSize: 15, color: colors.textMuted },
  hint: { fontSize: 13, color: colors.textMuted },
  menu: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, overflow: 'hidden' },
  search: { borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 10, paddingHorizontal: 12, fontSize: 15, color: colors.text },
  list: { maxHeight: 320 },
  option: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: colors.border, gap: 2 },
  optionOn: { backgroundColor: colors.primarySoft },
  pad: { padding: 12 },
});
