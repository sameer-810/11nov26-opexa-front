import { useContext, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { NavigationRouteContext, useNavigation } from '@react-navigation/native';
import { OfflineBar } from './OfflineBar';
import { PageHeader } from './PageHeader';
import { Button } from './Button';
import { HeaderToolsContext, useHeaderToolsHost } from './headerTools';
import { usePhoneFrame } from './shell';
import { RemindMe } from '../../modules/reminder/RemindMe';
import { pageHelp, remindAbout } from '../pageHelp';
import { breakpoints, colors, spacing } from '../designSystem';
import { useIsOwner } from '../../shared/useIsOwner';

// Breadcrumbs: where this page sits, e.g. Projects > ABC Mall > Ground Floor. The last one is the current page.
export type Crumb = { label: string; onPress?: () => void };
// help: the one line that says what the page is for; left out, it comes from the list in pageHelp.ts.
// links: small links or tabs beside the title. subtitle: facts about this record (project, date, person), shown under it. footer: buttons kept at the bottom.
type Props = { title: string; subtitle?: string; help?: string; onBack?: () => void; right?: ReactNode; links?: ReactNode; footer?: ReactNode; children: ReactNode; testID?: string; hideOfflineBar?: boolean; crumbs?: Crumb[]; scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null> };

// The page of one record or one form, opened from a list: it has a way back to that list on a computer too.
const RECORD = /Detail$|^New|Form$|Certificate$|WorkOrder$|^PayrollRun$|Comparison$/;

// Standard page inside the signed-in app: name, what it is for, content.
export function AppScreen({ title, subtitle, help, onBack, right: buttons, links, footer, children, testID, hideOfflineBar, crumbs, scrollRef }: Props) {
  const owner = useIsOwner();
  const navigation = useNavigation();
  const route = useContext(NavigationRouteContext);
  const frame = usePhoneFrame();
  const { width } = useWindowDimensions();
  const phone = width < breakpoints.tablet;
  const { tools, context } = useHeaderToolsHost();
  const listed = help ?? (route ? pageHelp(route.name, Boolean((route.params as { projectId?: string } | undefined)?.projectId)) : undefined);
  const line = owner ? listed?.replace(/send (it|the payment) for approval/g, 'approve $1') : listed;
  const record = Boolean(route && (RECORD.test(route.name) && route.name !== 'ProjectDetail' || (route.params as { open?: string } | undefined)?.open));
  const remind = route ? remindAbout(route.name, route.params) : null;
  const tool = tools.length === 1 && !phone ? tools[0] : null; // files are for the computer; a phone keeps the page clear
  const files = tool ? (
    <>
      <Button title="Excel" icon="download" variant="outline" onPress={tool.excel} testID={tool.testID ? `${tool.testID}-excel` : undefined} />
      <Button title="PDF" icon="download" variant="outline" onPress={tool.print} testID={tool.testID ? `${tool.testID}-print` : undefined} />
    </>
  ) : null;
  const right = (remind && !frame) || files ? <>{remind && !frame ? <RemindMe {...remind} /> : null}{files}{buttons}</> : buttons;
  const page = (
    <ScrollView ref={scrollRef} style={styles.fill} contentContainerStyle={[styles.page, phone && styles.pagePhone]} keyboardShouldPersistTaps="handled">
      {crumbs?.length && !frame && width < breakpoints.desktop ? (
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
      {hideOfflineBar ? null : <OfflineBar onOpenOutbox={() => (navigation.navigate as (n: string) => void)('Outbox')} />}
      {frame ? (subtitle || right || links ? <View style={styles.under}>{links}{subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}{right ? <View style={styles.right}>{right}</View> : null}</View> : null)
        : <PageHeader title={title} help={line} note={subtitle} onBack={onBack} right={right} links={links} record={record} />}
      <HeaderToolsContext.Provider value={context}>{children}</HeaderToolsContext.Provider>
    </ScrollView>
  );
  return (
    <View style={styles.fill} testID={testID}>
      {frame ? <PageHeader title={title} help={line} onBack={onBack} right={remind ? <RemindMe {...remind} onBar /> : null} /> : null}
      {page}
      {footer ? <View style={[styles.footer, !phone && styles.footerWide]}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { width: '100%', padding: spacing.lg, paddingTop: 14, gap: 14, paddingBottom: spacing.xxl }, // pages use the full width beside the sidebar
  pagePhone: { padding: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xl }, // one column, less edge on a phone
  crumbs: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, flexShrink: 1 },
  crumbRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 260 },
  sep: { color: colors.textMuted, fontSize: 14 },
  crumbLink: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  crumbHere: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  under: { gap: spacing.sm },
  subtitle: { fontSize: 14, lineHeight: 19, color: colors.text },
  right: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, paddingVertical: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border },
  footerWide: { justifyContent: 'flex-end', paddingHorizontal: spacing.lg },
});
