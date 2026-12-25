import { StyleSheet, Text, View } from 'react-native';

const TONES = {
  neutral: { bg: '#F1F5F9', fg: '#334155' },
  success: { bg: '#DCFCE7', fg: '#166534' },
  danger: { bg: '#FEE2E2', fg: '#991B1B' },
  info: { bg: '#CCE9F2', fg: '#003B5C' },
  warning: { bg: '#FEF3C7', fg: '#92400E' },
};

export function StatusChip({ label, tone = 'neutral', testID }: { label: string; tone?: keyof typeof TONES; testID?: string }) {
  const t = TONES[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]} testID={testID}>
      <View style={[styles.dot, { backgroundColor: t.fg }]} />
      <Text style={[styles.text, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // A dot and a word: the status never depends on colour alone.
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontSize: 12, fontWeight: '700' },
});
