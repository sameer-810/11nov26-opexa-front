import type { ComponentRef, ReactNode, RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { OfflineBar } from './OfflineBar';
import { breakpoints, colors, spacing, touch, type } from '../designSystem';

// Breadcrumbs: where this page sits, e.g. Projects > ABC Mall > Ground Floor. The last one is the current page.
export type Crumb = { label: string; onPress?: () => void };
type Props = { title: string; subtitle?: string; onBack?: () => void; right?: ReactNode; children: ReactNode; testID?: string; hideOfflineBar?: boolean; crumbs?: Crumb[]; scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null> };

// Standard page inside the signed-in app: back link, title, content.
export function AppScreen({ title, subtitle, onBack, right, children, testID, hideOfflineBar, crumbs, scrollRef }: Props) {
  const navigation = useNavigation();
  const phone = useWindowDimensions().width < breakpoints.tablet;
  return (
    <ScrollView ref={scrollRef} contentContainerStyle={[styles.page, phone && styles.pagePhone]} testID={testID} keyboardShouldPersistTaps="handled">
      {onBack || crumbs?.length ? (
        <View style={styles.trail}>
          {onBack ? (
            <Pressable onPress={onBack} accessibilityRole="link" accessibilityLabel="Back" hitSlop={8} style={styles.backTap} testID="back">
              <Text style={styles.back}>‹ Back</Text>
            </Pressable>
          ) : null}
          {crumbs?.length ? (
            <View style={styles.crumbs} accessibilityRole="toolbar" accessibilityLabel="You are here" testID="breadcrumbs">
              {crumbs.map((c, i) => (
                <View key={`${i}-${c.label}`} style={styles.crumbRow}>
                  {i ? <Text style={styles.sep}>›</Text> : null}
                  {c.onPress && i < crumbs.length - 1
                    ? <Pressable onPress={c.onPress} accessibilityRole="link" testID={`crumb-${i}`}><Text style={styles.crumbLink} numberOfLines={1}>{c.label}</Text></Pressable>
                    : <Text style={styles.crumbHere} numberOfLines={1}>{c.label}</Text>}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      {hideOfflineBar ? null : <OfflineBar onOpenOutbox={() => (navigation.navigate as (n: string) => void)('Outbox')} />}
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={[styles.title, phone && styles.titlePhone]} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }, // pages use the full width beside the sidebar
  pagePhone: { padding: spacing.md, paddingBottom: spacing.xl }, // one column, less edge on a phone
  back: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  backTap: { minHeight: touch, justifyContent: 'center' },
  trail: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  crumbs: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, flexShrink: 1 },
  crumbRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 260 },
  sep: { color: colors.textMuted, fontSize: 14 },
  crumbLink: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  crumbHere: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap' },
  flex: { flexShrink: 1 },
  title: { fontSize: type.title, fontWeight: '800', color: colors.text },
  titlePhone: { fontSize: type.titlePhone },
  subtitle: { fontSize: type.body, color: colors.textMuted, marginTop: 2, maxWidth: 720 },
});
