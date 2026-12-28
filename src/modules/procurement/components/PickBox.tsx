import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type AccessibilityState } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { Icon } from '../../../shared/ui/Icon';

type Props = { title: string; sub?: string; on: boolean; onPress: () => void; one?: boolean; short?: boolean; disabled?: boolean; right?: string; extra?: ReactNode; testID?: string };

// A box to choose: blue border and a tick when chosen (short: one word in the middle, without the tick). one: only one box of the group can be chosen.
export function PickBox({ title, sub, on, onPress, one, short, disabled, right, extra, testID }: Props) {
  const state: AccessibilityState = one ? { selected: on, checked: on, disabled } : { checked: on, disabled };
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole={one ? 'radio' : 'checkbox'} accessibilityState={state} aria-checked={on} accessibilityLabel={[title, sub].filter(Boolean).join(', ')} testID={testID} style={[st.box, short && st.short, on && st.on, disabled && st.off]}>
      <View style={st.text}><Text style={[st.title, short && st.middle]}>{title}</Text>{sub ? <Text style={st.sub}>{sub}</Text> : null}{extra}</View>
      {right ? <Text style={st.right}>{right}</Text> : on && !short ? <Icon name="check" size={18} color={colors.text} /> : null}
    </Pressable>
  );
}

const st = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  on: { borderColor: colors.primary, backgroundColor: colors.primarySoft, boxShadow: `inset 0 0 0 1px ${colors.primary}` },
  off: { opacity: 0.6 },
  right: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: colors.text },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  short: { paddingHorizontal: 4 },
  middle: { textAlign: 'center' },
  sub: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
