import { StyleSheet, Text, View } from 'react-native';

const TONES = {
  neutral: { bg: '#E7EDF7', fg: '#12203A' },
  success: { bg: '#E3F1E8', fg: '#1D5C37' },
  danger: { bg: '#FBE5E1', fg: '#A62E1B' },
  info: { bg: '#DFE8F6', fg: '#173460' },
  warning: { bg: '#FBEADD', fg: '#8A3F0C' },
};

export function StatusChip({ label, tone = 'neutral', testID }: { label: string; tone?: keyof typeof TONES; testID?: string }) {
  const t = TONES[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]} testID={testID}>
      <Text style={[styles.text, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Always a word: the status never depends on colour alone.
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 5, alignSelf: 'flex-start' },
  text: { fontSize: 13.5, fontWeight: '600', textTransform: 'capitalize' },
});
