import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../../shared/designSystem';

type Step = { label: string; note?: string };

// The way of the work as one line on the navy pages: blue is done, the orange ring is now, white is still to come.
export function StoryLine({ steps, at, labels = true }: { steps: Step[]; at: number; labels?: boolean }) {
  return (
    <View style={styles.line} accessible accessibilityLabel={`The steps: ${steps.map((s) => s.label).join(', ')}`}>
      {steps.map((s, i) => (
        <View key={s.label} style={[i < steps.length - 1 ? styles.flex : null, !labels || i < steps.length - 1 ? null : styles.last]}>
          <View style={styles.row}>
            <View style={[styles.dot, i < at && styles.done, i === at && styles.now]} />
            {i < steps.length - 1 ? <View style={[styles.bar, i < at && styles.done]} /> : null}
          </View>
          {labels ? <Text style={styles.label}>{s.label}</Text> : null}
          {labels && s.note ? <Text style={styles.note}>{s.note}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', width: '100%' },
  flex: { flex: 1 },
  last: { width: 120 },
  row: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 19, height: 19, borderRadius: 10, backgroundColor: '#E3E9F2' },
  bar: { flex: 1, height: 5, backgroundColor: '#E3E9F2' },
  done: { backgroundColor: palette.blue },
  now: { backgroundColor: '#fff', borderWidth: 6, borderColor: palette.orange },
  label: { marginTop: 8, fontSize: 15.5, fontWeight: '500', color: '#fff' },
  note: { marginTop: 2, paddingRight: 12, fontSize: 14, lineHeight: 19, color: '#D5DFEE' },
});
