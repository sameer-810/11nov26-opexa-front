import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radius } from '../designSystem';

type Props = TextInputProps & { label: string; error?: string; testID?: string };

export function TextField({ label, error, testID, style, secureTextEntry, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View>
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          placeholderTextColor={colors.textMuted}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          secureTextEntry={secureTextEntry && !shown}
          style={[styles.input, focused ? styles.inputOn : null, error ? styles.inputError : null, secureTextEntry ? styles.inputWithEye : null, style]}
          {...rest}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setShown((v) => !v)}
            style={styles.eye}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={shown ? 'Hide password' : 'Show password'}
            testID={testID ? `${testID}-eye` : undefined}
          >
            <Text style={[styles.eyeText, shown ? styles.eyeOff : null]}>{'\u{1F441}'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} testID={testID ? `${testID}-error` : undefined}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 15, fontWeight: '500', color: colors.textMuted, textTransform: 'capitalize' },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  // The box being typed in: orange edge, as in the design.
  inputOn: { borderColor: colors.action, boxShadow: `inset 0 0 0 1px ${colors.action}`, outlineWidth: 0 },
  inputError: { borderColor: colors.danger },
  inputWithEye: { paddingRight: 44 },
  eye: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' },
  eyeText: { fontSize: 18, color: colors.textMuted },
  eyeOff: { textDecorationLine: 'line-through', opacity: 0.5 },
  error: { fontSize: 13, color: colors.danger },
});
