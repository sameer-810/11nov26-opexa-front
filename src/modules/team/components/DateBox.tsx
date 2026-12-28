import { createElement } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { DateField } from '../../../shared/ui/DateField';
import { TextField } from '../../../shared/ui/TextField';
import { colors, radius } from '../../../shared/designSystem';

type Props = { label: string; value: string; onChange: (v: string) => void; type?: 'date' | 'month' | 'time'; min?: string; max?: string; error?: string; editable?: boolean; testID?: string };
const SHAPE = { date: 'Year-month-day', month: 'Year-month', time: '24-hour time, 18:30' };

// A date from the calendar. A month or a time: on the web the browser's own picker, on a phone app a plain box. The value stays 2026-12-25, 2026-12 or 18:30.
export function DateBox({ label, value, onChange, type = 'date', min, max, error, editable = true, testID }: Props) {
  if (type === 'date' && editable) return <DateField label={label} value={value} onChange={onChange} minDate={min || undefined} error={error} testID={testID ?? 'date'} />;
  if (Platform.OS !== 'web') return <TextField label={label} value={value} onChangeText={onChange} placeholder={SHAPE[type]} error={error} editable={editable} testID={testID} />;
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      {createElement('input', {
        type, value, min, max, disabled: !editable, 'aria-label': label, 'data-testid': testID,
        onChange: (e: { target: { value: string } }) => onChange(e.target.value),
        style: { boxSizing: 'border-box', width: '100%', height: 44, padding: '0 12px', border: `1px solid ${error ? colors.danger : colors.borderStrong}`, borderRadius: radius.md, background: colors.surface, color: colors.text, font: 'inherit', fontSize: 16 },
      })}
      {error ? <Text style={styles.error} testID={testID ? `${testID}-error` : undefined}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 15, fontWeight: '500', color: colors.textMuted, textTransform: 'capitalize' },
  error: { fontSize: 13, color: colors.danger },
});
