import type { ComponentProps } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';

// A right-aligned number box that fills its cell without making the column wider.
export const NumberBox = (p: ComponentProps<typeof TextInput>) => <TextInput keyboardType="decimal-pad" inputMode="decimal" placeholderTextColor={colors.textMuted} {...p} style={[st.box, p.style]} />;

const st = StyleSheet.create({ box: { width: 0, minWidth: '100%', minHeight: 44, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 10, fontSize: 15, textAlign: 'right', color: colors.text, backgroundColor: colors.surface } });
