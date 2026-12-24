import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../shared/designSystem';
import { formatClock12, parseClock, type Clock12, type Period } from './timeInput';

type Props = {
  value: string; // the time as typed; may be empty or half typed
  onChange: (text: string) => void; // every tap fills the input straight away, as "04:30 PM"
  onDone: () => void; // keep what is in the input (also called by itself once hour, minute and AM/PM have all been chosen)
  onCancel: () => void; // the form puts the input back as it was when the popup opened
  testID: string;
};

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const PERIODS: Period[] = ['AM', 'PM'];

// A compact 12-hour picker: hour, minute (5-minute steps; any minute can still be typed) and AM/PM.
export function TimePopup({ value, onChange, onDone, onCancel, testID }: Props) {
  const current = parseClock(value);
  // Tapping before anything is chosen starts from 12:00 AM and changes only the part tapped.
  // A time already in the input counts as chosen, so changing just AM to PM closes the popup; from empty, all three are needed.
  const chosen = useRef(new Set<keyof Clock12>(current ? ['hour', 'minute', 'period'] : []));
  const set = (part: Partial<Clock12>) => {
    onChange(formatClock12({ hour: 12, minute: 0, period: 'AM', ...current, ...part }));
    (Object.keys(part) as (keyof Clock12)[]).forEach((k) => chosen.current.add(k));
    if (chosen.current.size === 3) onDone();
  };
  const minutes = current && !MINUTES.includes(current.minute) ? [...MINUTES, current.minute].sort((a, b) => a - b) : MINUTES;

  return (
    <View style={styles.box} testID={testID}>
      <Text style={styles.label}>Hour</Text>
      <View style={styles.wrap}>
        {HOURS.map((h) => <Chip key={h} text={String(h)} on={current?.hour === h} onPress={() => set({ hour: h })} testID={`${testID}-hour-${h}`} />)}
      </View>
      <Text style={styles.label}>Minute</Text>
      <View style={styles.wrap}>
        {minutes.map((m) => <Chip key={m} text={String(m).padStart(2, '0')} on={current?.minute === m} onPress={() => set({ minute: m })} testID={`${testID}-min-${m}`} />)}
      </View>
      <View style={styles.foot}>
        <View style={styles.wrap}>
          {PERIODS.map((p) => <Chip key={p} text={p} on={current?.period === p} onPress={() => set({ period: p })} testID={`${testID}-${p.toLowerCase()}`} wide />)}
        </View>
        <View style={styles.wrap}>
          <Pressable onPress={onCancel} style={styles.action} accessibilityRole="button" testID={`${testID}-cancel`}><Text style={styles.cancelText}>Cancel</Text></Pressable>
          <Pressable onPress={onDone} style={styles.action} accessibilityRole="button" testID={`${testID}-done`}><Text style={styles.doneText}>Done</Text></Pressable>
        </View>
      </View>
    </View>
  );
}

function Chip({ text, on, onPress, testID, wide }: { text: string; on: boolean; onPress: () => void; testID: string; wide?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, wide && styles.chipWide, on && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={text} testID={testID}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { width: 264, padding: spacing.sm, gap: 6 }, // border, shadow and position come from FloatingPopup
  label: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center' },
  chip: { minWidth: 36, height: 38, paddingHorizontal: 6, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipWide: { minWidth: 52 },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 14, color: colors.text },
  chipTextOn: { color: '#FFFFFF', fontWeight: '700' },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingTop: 4 },
  action: { paddingVertical: 8, paddingHorizontal: spacing.sm },
  cancelText: { color: colors.textMuted, fontWeight: '600', fontSize: 14 },
  doneText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
});
