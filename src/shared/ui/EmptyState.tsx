import { StyleSheet, Text, View } from 'react-native';
import { Button } from './Button';
import { colors, radius, spacing, type } from '../designSystem';

// Nothing to show yet: says so, says what to do, and offers that action when the screen has one.
export function EmptyState({ title, body, action, onAction, testID }: { title: string; body?: string; action?: string; onAction?: () => void; testID?: string }) {
  return (
    <View style={styles.box} testID={testID}>
      <Text style={styles.title}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {action && onAction ? <Button title={action} onPress={onAction} testID={testID ? `${testID}-action` : undefined} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: spacing.lg, alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
  title: { fontSize: type.heading, fontWeight: '700', color: colors.text, textAlign: 'center' },
  body: { fontSize: type.body, color: colors.textMuted, textAlign: 'center', maxWidth: 460 },
});
