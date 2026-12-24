import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../shared/designSystem';

type Props = {
  value: string; // YYYY-MM-DD as typed; may be empty or half typed
  minDate: string; // YYYY-MM-DD: earlier days cannot be picked (a reminder is for today or later)
  onPick: (date: string) => void;
  onClose: () => void;
  testID: string;
};

const two = (n: number) => String(n).padStart(2, '0');
const key = (y: number, m: number, d: number) => `${y}-${two(m + 1)}-${two(d)}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const monthOf = (iso: string): { y: number; m: number } | null => {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return p && Number(p[2]) >= 1 && Number(p[2]) <= 12 ? { y: Number(p[1]), m: Number(p[2]) - 1 } : null;
};

// A compact month calendar. The input keeps the date as YYYY-MM-DD; this only fills it in.
export function DatePopup({ value, minDate, onPick, onClose, testID }: Props) {
  const min = monthOf(minDate) ?? { y: new Date().getFullYear(), m: new Date().getMonth() };
  const shown = monthOf(value);
  const [cursor, setCursor] = useState(shown && key(shown.y, shown.m, 31) >= minDate ? shown : min);

  const first = new Date(cursor.y, cursor.m, 1).getDay();
  const days = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const atMin = cursor.y === min.y && cursor.m === min.m;
  const step = (by: number) => setCursor((c) => { const d = new Date(c.y, c.m + by, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  return (
    <View style={styles.box} testID={testID}>
      <View style={styles.head}>
        <Pressable onPress={() => step(-1)} disabled={atMin} style={[styles.nav, atMin && styles.off]} accessibilityRole="button" accessibilityLabel="Previous month" testID={`${testID}-prev`}><Text style={styles.navText}>{'\u2039'}</Text></Pressable>
        <Text style={styles.month} testID={`${testID}-month`}>{MONTHS[cursor.m]} {cursor.y}</Text>
        <Pressable onPress={() => step(1)} style={styles.nav} accessibilityRole="button" accessibilityLabel="Next month" testID={`${testID}-next`}><Text style={styles.navText}>{'\u203A'}</Text></Pressable>
      </View>
      <View style={styles.grid}>
        {WEEKDAYS.map((w, i) => <Text key={`w${i}`} style={styles.weekday}>{w}</Text>)}
        {cells.map((d, i) => {
          if (d === null) return <View key={`e${i}`} style={styles.cell} />;
          const id = key(cursor.y, cursor.m, d);
          const past = id < minDate;
          const picked = id === value.trim();
          return (
            <Pressable key={id} disabled={past} onPress={() => onPick(id)} style={styles.cell} accessibilityRole="button" accessibilityLabel={id} accessibilityState={{ disabled: past, selected: picked }} testID={`${testID}-day-${id}`}>
              <View style={[styles.day, picked && styles.picked, id === minDate && !picked && styles.today]}>
                <Text style={[styles.dayText, past && styles.pastText, picked && styles.pickedText]}>{d}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" testID={`${testID}-close`}><Text style={styles.closeText}>Close</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.sm, gap: spacing.sm, alignSelf: 'stretch', maxWidth: 340 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nav: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  navText: { fontSize: 24, color: colors.primary, fontWeight: '700' },
  off: { opacity: 0.25 },
  month: { fontSize: 15, fontWeight: '700', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: '14.2857%', textAlign: 'center', fontSize: 12, fontWeight: '600', color: colors.textMuted, paddingBottom: 4 },
  cell: { width: '14.2857%', height: 40, alignItems: 'center', justifyContent: 'center' },
  day: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  picked: { backgroundColor: colors.primary },
  today: { borderWidth: 1, borderColor: colors.primary },
  dayText: { fontSize: 14, color: colors.text },
  pastText: { color: '#CBD5E1' },
  pickedText: { color: '#FFFFFF', fontWeight: '700' },
  close: { alignSelf: 'flex-end', paddingVertical: 6, paddingHorizontal: spacing.md },
  closeText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
});
