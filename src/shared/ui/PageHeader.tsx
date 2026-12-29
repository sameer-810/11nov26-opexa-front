import { useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { breakpoints, colors, onNavy, palette, spacing, touch, type } from '../designSystem';
import { lit } from './Glass';
import { Icon } from './Icon';
import { usePhoneFrame } from './shell';

type Props = { title: string; help?: string; note?: string; onBack?: () => void; right?: ReactNode; links?: ReactNode; record?: boolean };

// The top of every page: its name, one line that says what it is for, and its buttons. On a phone it is the navy bar
// with the open project and the bell; on a computer it is one row (name, links, buttons) with the
// line under it; there the side menu leads back, so the arrow is only for a tablet and for
// the page of one record (record), which goes back to its list.
export function PageHeader({ title, help, note, onBack, right, links, record }: Props) {
  const frame = usePhoneFrame();
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const { width } = useWindowDimensions();
  const narrow = width < breakpoints.tablet;
  if (!frame) {
    return (
      <View>
      <View style={styles.wide}>
        {onBack && (record || width < breakpoints.desktop) ? (
          <Pressable onPress={onBack} accessibilityRole="link" accessibilityLabel="Back" hitSlop={8} style={(s) => [styles.backWide, lit(s) && styles.backLit]} testID="back">
            <Icon name="chevronLeft" size={20} color={colors.text} />
          </Pressable>
        ) : null}
        <Text style={[styles.title, narrow && styles.titleNarrow]} accessibilityRole="header">{title}</Text>
        {links}
        <View style={styles.grow} />
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
        {help ? <Text style={styles.help}>{help}</Text> : null}
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
    );
  }
  return (
    <View style={[styles.bar, { paddingTop: 10 + top }]} testID="phone-header">
      <View style={styles.row}>
        <Pressable onPress={onBack ?? frame.openPlace} accessibilityRole="link" accessibilityLabel={onBack ? `Back, ${frame.place}` : `Open ${frame.place}`} style={styles.place} testID={onBack ? 'back' : 'phone-place'}>
          {onBack || frame.inProject ? <Icon name="chevronLeft" size={18} color={onNavy.muted} /> : null}
          <Text style={styles.placeText} numberOfLines={1}>{frame.place}</Text>
        </Pressable>
        <View style={styles.grow} />
        {right}
        <Pressable onPress={frame.openMessages} accessibilityRole="button" accessibilityLabel={frame.unread ? `Notifications, ${frame.unread} unread` : 'Notifications'} style={styles.bell} testID="tab-Notifications">
          <Icon name="bell" size={22} color={onNavy.text} />
          {frame.unread ? <View style={styles.badge}><Text style={styles.badgeText}>{frame.unread > 99 ? '99+' : frame.unread}</Text></View> : null}
        </Pressable>
      </View>
      <Text style={styles.barTitle} accessibilityRole="header">{title}</Text>
      {help ? <Text style={styles.barHelp}>{help}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  wide: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, columnGap: 12, minHeight: 42 },
  backWide: { width: 38, height: 38, borderRadius: 7, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  backLit: { backgroundColor: colors.primarySoft },
  right: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  title: { flexShrink: 1, fontSize: type.title, lineHeight: 34, fontWeight: '600', color: colors.text, textTransform: 'capitalize' },
  titleNarrow: { fontSize: type.titlePhone, lineHeight: 28 },
  help: { fontSize: type.body, lineHeight: 20, color: colors.textMuted, marginTop: 2 },
  note: { fontSize: 14, lineHeight: 19, color: colors.text, marginTop: 4 },
  bar: { backgroundColor: palette.navy, paddingHorizontal: spacing.md, paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  place: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: touch, paddingRight: spacing.md },
  placeText: { flexShrink: 1, color: onNavy.muted, fontSize: 15 },
  bell: { width: touch, height: touch, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 3, right: 1, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.action, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  barTitle: { color: onNavy.text, fontSize: type.titlePhone, lineHeight: 28, fontWeight: '600', textTransform: 'capitalize' },
  barHelp: { color: onNavy.muted, fontSize: 14, lineHeight: 19, marginTop: 2 },
});
