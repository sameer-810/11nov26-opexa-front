import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { useWide } from '../../../shared/ui/page';
import { CODE_LABEL, clock, dayName, type CalendarCell } from '../types';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const says = (c: CalendarCell, today: string) => (c.minutes ? clock(c.minutes) : c.date === today ? 'Today' : { W: 'Off', H: c.holiday || 'Holiday', LV: 'Leave', A: 'Absent', P: '', L: '', '': '' }[c.code]);

// A month from Monday to Sunday: hours on a working day, leave in orange, days off in grey, today with a blue line.
export function MonthGrid({ cells, today, onDay }: { cells: CalendarCell[]; today: string; onDay?: (date: string) => void }) {
  const phone = !useWide(700);
  const pad = cells.length ? (new Date(`${cells[0].date}T12:00:00`).getDay() + 6) % 7 : 0;
  return (
    <View style={styles.grid} testID="cal-grid">
      {DAYS.map((d) => <View key={d} style={styles.cell}><Text style={styles.head}>{d}</Text></View>)}
      {Array.from({ length: pad }, (_, i) => <View key={i} style={styles.cell} />)}
      {cells.map((c) => (
        <View key={c.date} style={styles.cell}>
          <Pressable onPress={() => onDay?.(c.date)} disabled={!onDay || c.date > today} accessibilityRole="button" accessibilityLabel={[dayName(c.date), CODE_LABEL[c.code], c.minutes ? `${clock(c.minutes)} hours` : ''].filter(Boolean).join(', ')} testID={`cal-${c.date}`}
            style={[styles.day, phone && styles.dayPhone, (c.code === 'W' || c.code === 'H') && styles.off, c.code === 'LV' && styles.leave, c.code === 'A' && styles.absent, c.date === today && styles.today]}>
            <Text style={styles.number}>{Number(c.date.slice(8))}</Text>
            {phone ? null : <Text style={[styles.text, c.code === 'L' && styles.late]} numberOfLines={1}>{says(c, today)}{c.code === 'L' ? ', late' : ''}</Text>}
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
  cell: { width: `${100 / 7}%`, padding: 3 },
  head: { fontSize: 14, fontWeight: '500', color: '#3C4A63', paddingLeft: 6 },
  day: { minHeight: 78, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: 9, paddingVertical: 7 },
  dayPhone: { minHeight: 44, paddingHorizontal: 6, paddingVertical: 4 },
  off: { backgroundColor: '#EDF1F7' },
  leave: { backgroundColor: '#FCEBDD', borderColor: '#F0CDB0' },
  absent: { backgroundColor: '#FBEBE9', borderColor: '#EFC9C4' },
  today: { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  number: { fontSize: 14, lineHeight: 18, fontWeight: '600', color: colors.text },
  text: { fontSize: 13.5, lineHeight: 18, color: colors.textMuted },
  late: { color: colors.warning },
});
