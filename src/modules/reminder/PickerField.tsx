import type { RefObject } from 'react';
import { Pressable, StyleSheet, View, type HostInstance, type TextInputProps } from 'react-native';
import { Icon } from '../../shared/ui/Icon';
import { TextField } from '../../shared/ui/TextField';

type Props = TextInputProps & { label: string; error?: string; testID: string; iconName: 'calendar' | 'clock'; iconLabel: string; iconRef: RefObject<HostInstance | null>; expanded: boolean; onIconPress: () => void };

// The normal text field with a small black-and-white icon button inside its right edge. Typing works exactly as before;
// the button opens a floating picker next to it (iconRef is what the popup is anchored to).
export function PickerField({ iconName, iconLabel, iconRef, expanded, onIconPress, testID, style, ...field }: Props) {
  return (
    <View>
      <TextField {...field} testID={testID} style={[styles.room, style]} />
      <Pressable ref={iconRef} onPress={onIconPress} style={styles.icon} hitSlop={4} accessibilityRole="button" accessibilityLabel={iconLabel} accessibilityState={{ expanded }} testID={`${testID}-picker`}>
        <Icon name={iconName} size={20} color="#000000" strokeWidth={1.7} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { paddingRight: 44 },
  icon: { position: 'absolute', right: 0, top: 24, width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
});
