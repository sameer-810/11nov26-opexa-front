import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../designSystem';

export type Blocker = { level: 'error' | 'warning'; message: string };

// What stands in the way, or needs a look, before deciding. Goes at the top of a record; errors first.
export function Blockers({ items, testID = 'blockers' }: { items?: Blocker[]; testID?: string }) {
  if (!items?.length) return null;
  return (
    <View style={styles.list} accessibilityRole="alert" testID={testID}>
      {[...items].sort((a, b) => Number(a.level !== 'error') - Number(b.level !== 'error')).map((x, i) => (
        <View key={`${i}-${x.message}`} style={[styles.box, x.level === 'error' ? styles.error : styles.warning]}>
          <Text style={[styles.text, x.level === 'error' && styles.errorText]}>{x.level === 'error' ? 'Problem: ' : 'Check: '}{x.message}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  box: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  error: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  warning: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  text: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: '#92400E' },
  errorText: { color: colors.danger },
});
