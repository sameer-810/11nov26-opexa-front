import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radius, spacing } from '../designSystem';
import { formatNumber, parseNumber } from '../format';
import { Icon, type IconName } from './Icon';

// Simple Mode design system: big touch targets (56 px and up), large text, one clear action per row,
// plain words, no tables. Shared by every Simple Mode screen.

export const simple = { touch: 56, text: 17, title: 24, gap: spacing.md };

type BigButtonProps = { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'quiet'; icon?: IconName; loading?: boolean; disabled?: boolean; testID?: string };

export function BigButton({ title, onPress, variant = 'primary', icon, loading, disabled, testID }: BigButtonProps) {
  const off = loading || disabled;
  const tint = variant === 'primary' ? '#fff' : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={onPress}
      disabled={off}
      testID={testID}
      style={({ pressed }) => [s.button, s[variant], (pressed || off) && s.dim]}
    >
      {loading ? <ActivityIndicator color={tint} /> : (
        <View style={s.buttonRow}>
          {icon ? <Icon name={icon} size={22} color={tint} /> : null}
          <Text style={[s.buttonText, { color: tint }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

type ChoiceCardProps = { title: string; detail?: string; selected?: boolean; onPress: () => void; icon?: IconName; testID?: string };

// One large tappable option (a project, a site, a home action).
export function ChoiceCard({ title, detail, selected, onPress, icon, testID }: ChoiceCardProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: !!selected }}
      aria-checked={!!selected}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [s.card, selected && s.cardOn, pressed && s.dim]}
    >
      {icon ? <View style={s.cardIcon}><Icon name={icon} size={26} color={colors.primary} /></View> : null}
      <View style={s.flex}>
        <Text style={s.cardTitle}>{title}</Text>
        {detail ? <Text style={s.cardDetail}>{detail}</Text> : null}
      </View>
      {selected ? <Icon name="check" size={24} color={colors.primary} /> : null}
    </Pressable>
  );
}

// Quantity with large - and + buttons; the number can also be typed.
export function QtyStepper({ value, onChange, unit, testID }: { value: string; onChange: (v: string) => void; unit: string; testID?: string }) {
  const n = parseNumber(value) ?? 0;
  const step = (d: number) => onChange(formatNumber(Math.max(0, n + d)).replace(/,/g, ''));
  return (
    <View style={s.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel="Less" onPress={() => step(-1)} disabled={n <= 0} style={[s.stepBtn, n <= 0 && s.dim]} testID={testID ? `${testID}-minus` : undefined}>
        <Text style={s.stepSign}>−</Text>
      </Pressable>
      <TextInput
        value={value}
        onChangeText={(t) => onChange(t.replace(/[^0-9.]/g, ''))}
        keyboardType="decimal-pad"
        accessibilityLabel={`Quantity in ${unit}`}
        style={s.stepInput}
        testID={testID}
      />
      <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={() => step(1)} style={s.stepBtn} testID={testID ? `${testID}-plus` : undefined}>
        <Text style={s.stepSign}>+</Text>
      </Pressable>
      <Text style={s.unit}>{unit}</Text>
    </View>
  );
}

// "Step 2 of 4" with the question for this step.
export function StepHeader({ step, of, title, hint }: { step: number; of: number; title: string; hint?: string }) {
  return (
    <View style={s.head}>
      <Text style={s.stepOf} testID="simple-step">Step {step} of {of}</Text>
      <View style={s.progress}>{Array.from({ length: of }, (_, i) => <View key={i} style={[s.dot, i < step && s.dotOn]} />)}</View>
      <Text style={s.title} accessibilityRole="header">{title}</Text>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

// A short message in a coloured box: info (blue), good (green), wait (amber), problem (red).
export function Notice({ tone = 'info', children, testID }: { tone?: 'info' | 'good' | 'wait' | 'problem'; children: ReactNode; testID?: string }) {
  return <View style={[s.notice, s[`n_${tone}`]]} testID={testID} accessibilityRole={tone === 'problem' ? 'alert' : undefined}><Text style={[s.noticeText, s[`t_${tone}`]]}>{children}</Text></View>;
}

// A text box with its label and a plain-language hint underneath.
export function Field({ label, hint, error, testID, ...rest }: TextInputProps & { label: string; hint?: string; error?: string; testID?: string }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#64748B" style={[s.input, rest.multiline && s.multi, error ? s.inputBad : null]} testID={testID} {...rest} />
      {error ? <Text style={s.error}>{error}</Text> : hint ? <Text style={s.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  dim: { opacity: 0.55 },
  button: { minHeight: simple.touch, borderRadius: radius.lg, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  buttonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  buttonText: { fontSize: 18, fontWeight: '700' },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary },
  quiet: { backgroundColor: 'transparent' },
  card: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  cardOn: { borderColor: colors.primary, backgroundColor: '#EDF4FE' },
  cardIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#EDF4FE', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  cardDetail: { fontSize: 15, color: colors.textMuted, marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepBtn: { width: simple.touch, height: simple.touch, borderRadius: radius.lg, backgroundColor: '#EDF4FE', borderWidth: 2, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  stepSign: { fontSize: 28, fontWeight: '700', color: colors.primary, lineHeight: 32 },
  stepInput: { width: 96, height: simple.touch, borderWidth: 2, borderColor: colors.border, borderRadius: radius.lg, textAlign: 'center', fontSize: 22, fontWeight: '700', color: colors.text, backgroundColor: colors.surface },
  unit: { fontSize: simple.text, color: colors.text, fontWeight: '600' },
  head: { gap: spacing.xs, marginBottom: spacing.sm },
  stepOf: { fontSize: 15, fontWeight: '700', color: colors.primary },
  progress: { flexDirection: 'row', gap: 6 },
  dot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.primary },
  title: { fontSize: simple.title, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  hint: { fontSize: simple.text, color: colors.textMuted },
  notice: { borderRadius: radius.lg, padding: spacing.md, borderWidth: 1 },
  n_info: { backgroundColor: '#EDF4FE', borderColor: '#8EB0E2' },
  n_good: { backgroundColor: '#F0FDF4', borderColor: '#86EFAC' },
  n_wait: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
  n_problem: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  noticeText: { fontSize: 16, lineHeight: 23 },
  t_info: { color: '#173460' },
  t_good: { color: '#14532D' },
  t_wait: { color: '#78350F' },
  t_problem: { color: '#991B1B' },
  field: { gap: 6 },
  label: { fontSize: simple.text, fontWeight: '700', color: colors.text },
  input: { minHeight: simple.touch, borderWidth: 2, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing.md, fontSize: simple.text, color: colors.text, backgroundColor: colors.surface },
  multi: { minHeight: 96, paddingTop: spacing.sm, textAlignVertical: 'top' },
  inputBad: { borderColor: colors.danger },
  fieldHint: { fontSize: 15, color: colors.textMuted },
  error: { fontSize: 15, color: colors.danger, fontWeight: '600' },
});
