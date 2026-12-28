import { StyleSheet, Text } from 'react-native';
import { colors, type } from '../designSystem';

// Shown where something is sent for approval. Nobody is picked or named: everyone above is told, and one of them decides.
export const AskedAbove = ({ testID }: { testID?: string }) => (
  <Text style={styles.text} testID={testID}>Everyone above you gets a message. One of them approves.</Text>
);

const styles = StyleSheet.create({ text: { fontSize: type.small, color: colors.textMuted, lineHeight: 20 } });
