import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radius, spacing } from '../designSystem';

type Props = TextInputProps & { label: string; error?: string; testID?: string };

export function TextField({ label, error, testID, style, secureTextEntry, ...rest }: Props) {
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View>
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          placeholderTextColor="#475569"
          secureTextEntry={secureTextEntry && !shown}
          style={[styles.input, error ? styles.inputError : null, secureTextEntry ? styles.inputWithEye : null, style]}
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
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  inputError: { borderColor: colors.danger },
  inputWithEye: { paddingRight: 44 },
  eye: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' },
  eyeText: { fontSize: 18, color: colors.textMuted },
  eyeOff: { textDecorationLine: 'line-through', opacity: 0.5 },
  error: { fontSize: 13, color: colors.danger },
});
