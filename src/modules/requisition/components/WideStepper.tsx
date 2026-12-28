import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, palette, radius } from '../../../shared/designSystem';
import { formatNumber, parseNumber } from '../../../shared/format';

// A quantity with a big minus and plus beside it, sharing the whole width: easy to press at site.
export function WideStepper({ label, value, onChange, unit, testID }: { label: string; value: string; onChange: (v: string) => void; unit: string; testID?: string }) {
  const n = parseNumber(value) ?? 0;
  const step = (d: number) => onChange(formatNumber(Math.max(0, n + d)).replace(/,/g, ''));
  const button = (sign: string, name: string, d: number) => (
    <Pressable onPress={() => step(d)} disabled={d < 0 && n <= 0} accessibilityRole="button" accessibilityLabel={`${name}, ${label}`} style={[s.button, d < 0 && n <= 0 && s.off]} testID={testID ? `${testID}-${d < 0 ? 'minus' : 'plus'}` : undefined}><Text style={s.sign}>{sign}</Text></Pressable>
  );
  return (
    <View style={s.gap}>
      <Text style={s.label}>{label}</Text>
      <View style={s.row}>
        {button('−', 'Less', -1)}
        <View style={s.box}>
          <TextInput value={value} onChangeText={(t) => onChange(t.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" selectTextOnFocus placeholder="0" placeholderTextColor={colors.textMuted} accessibilityLabel={`${label}${unit ? ` in ${unit}` : ''}`} style={s.input} testID={testID} />
          {unit ? <Text style={s.unit}>{unit}</Text> : null}
        </View>
        {button('+', 'More', 1)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  gap: { gap: 6 },
  label: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  row: { flexDirection: 'row', gap: 10 },
  button: { width: 60, minHeight: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  off: { opacity: 0.45 },
  sign: { fontSize: 24, lineHeight: 28, fontWeight: '600', color: colors.text },
  box: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderColor: palette.orange, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 52, textAlign: 'center', fontSize: 24, fontWeight: '600', color: colors.text },
  unit: { fontSize: 16, color: colors.text },
});
