import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useNetState } from '../offline/connectivity';
import { colors } from '../designSystem';

// Says so while a screen shows what was last seen and the server's answer is still on its way.
export function UpdatingNote() {
  if (!useNetState().refreshing) return null;
  return (
    <View style={styles.row} accessibilityRole="progressbar" accessibilityLabel="Updating" testID="updating-note">
      <ActivityIndicator size="small" color={colors.textMuted} />
      <Text style={styles.text}>Updating…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text: { fontSize: 12.5, color: colors.textMuted },
});
