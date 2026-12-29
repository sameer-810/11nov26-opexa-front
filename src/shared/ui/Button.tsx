import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, type ViewStyle } from 'react-native';
import { breakpoints, colors, radius, spacing, touch } from '../designSystem';
import { lit } from './Glass';
import { Icon, type IconName } from './Icon';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'ghost';
  icon?: IconName;
  style?: ViewStyle;
  testID?: string;
  loading?: boolean;
  disabled?: boolean;
};

// Primary is orange: the one main action of a page. Everything else is outline or ghost.
export function Button({ title, onPress, variant = 'primary', icon, style, testID, loading, disabled }: Props) {
  const phone = useWindowDimensions().width < breakpoints.tablet;
  const inactive = loading || disabled;
  const ink = variant === 'primary' ? '#FFFFFF' : variant === 'ghost' ? colors.primary : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={(s) => [styles.base, phone && styles.finger, styles[variant], variant !== 'primary' && lit(s) && styles.hover, (s.pressed || inactive) && styles.pressed, style]}
    >
      {loading ? <ActivityIndicator color={ink} /> : (
        <>
          {icon ? <Icon name={icon} size={17} color={ink} /> : null}
          <Text style={[styles.label, { color: ink }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, minHeight: 42, paddingVertical: 9, paddingHorizontal: 16, borderRadius: radius.md, alignItems: 'center' },
  finger: { minHeight: touch },
  primary: { backgroundColor: colors.action },
  outline: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  ghost: { backgroundColor: 'transparent' },
  hover: { backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.75 },
  label: { fontWeight: '600', fontSize: 15, textTransform: 'capitalize', textAlign: 'center' },
});
