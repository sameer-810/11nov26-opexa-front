import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';

// What this step asks. The numbers above it show how many steps there are.
export const StepTitle = ({ title, hint }: { title: string; hint: string }) => (
  <View style={s.head}><Text style={s.title} accessibilityRole="header">{title}</Text><Text style={s.hint}>{hint}</Text></View>
);

const s = StyleSheet.create({
  head: { gap: 2 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: colors.text },
  hint: { fontSize: 15, lineHeight: 21, color: colors.textMuted },
});
