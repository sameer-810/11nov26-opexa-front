import type { ReactNode } from 'react';
import { StyleSheet, View, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';
import { glass } from '../designSystem';


// Hover (web) or press (phone) highlight for Pressable styles; react-native-web adds `hovered`.
export const lit = (s: PressableStateCallbackType) => Boolean((s as { hovered?: boolean }).hovered || s.pressed);

// White bordered panel used by the dashboard, sidebar and top bar.
export function GlassCard({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return <View style={[styles.card, style]} testID={testID}>{children}</View>;
}

// Plain white page background behind the shell.
export function Backdrop() {
  return <View style={[StyleSheet.absoluteFill, styles.canvas]} pointerEvents="none" />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: glass.panel,
    borderColor: glass.panelBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 20,
  },
  canvas: { backgroundColor: glass.canvas },
});
