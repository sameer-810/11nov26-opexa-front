import { Pressable, StyleSheet, Text, View, type TextInputProps } from 'react-native';
import { TextField } from '../../shared/ui/TextField';

type Props = TextInputProps & { label: string; testID: string; icon: string; iconLabel: string; expanded: boolean; onIconPress: () => void };

// The normal text field with a small button inside its right edge. Typing works exactly as before; the button opens a picker.
export function PickerField({ icon, iconLabel, expanded, onIconPress, testID, style, ...field }: Props) {
  return (
    <View>
      <TextField {...field} testID={testID} style={[styles.room, style]} />
      <Pressable onPress={onIconPress} style={styles.icon} hitSlop={4} accessibilityRole="button" accessibilityLabel={iconLabel} accessibilityState={{ expanded }} testID={`${testID}-picker`}>
        <Text style={styles.glyph}>{icon}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { paddingRight: 44 },
  icon: { position: 'absolute', right: 0, bottom: 0, width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 18 },
});
