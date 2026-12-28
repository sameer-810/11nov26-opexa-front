import { StyleSheet, Text, View } from 'react-native';
import { colors, palette } from '../../../shared/designSystem';

const TO_COME = '#E3A070';

// Money received (blue) and money still to come (orange) of what was billed.
export function ReceivedBar({ received, toCome, legend }: { received: number; toCome: number; legend?: boolean }) {
  const all = received + toCome;
  const pct = all > 0 ? Math.round((received / all) * 100) : 0;
  return (
    <View style={styles.box}>
      <View style={styles.bar} accessibilityRole="progressbar" accessibilityLabel={`${pct}% received`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <View style={{ width: `${pct}%`, backgroundColor: palette.blue }} />
        {all > 0 ? <View style={styles.rest} /> : null}
      </View>
      {legend ? (
        <View style={styles.legend}>
          <View style={[styles.key, { backgroundColor: palette.blue }]} /><Text style={styles.text}>Received</Text>
          <View style={[styles.key, { backgroundColor: TO_COME }]} /><Text style={styles.text}>To Come</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minWidth: 60, gap: 8, alignSelf: 'stretch' },
  bar: { flexDirection: 'row', gap: 2, height: 14, borderRadius: 4, overflow: 'hidden', backgroundColor: '#E6EBF1' },
  rest: { flex: 1, backgroundColor: TO_COME },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  key: { width: 12, height: 12, borderRadius: 3 },
  text: { fontSize: 14, color: colors.text, marginRight: 8 },
});
