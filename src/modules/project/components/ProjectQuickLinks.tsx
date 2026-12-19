import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { CHALLAN_VIEWERS } from '../../../navigation/navItems';
import { can, canSeeCosting, PERMS } from '../../../shared/permissions';
import type { User } from '../../auth/types';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { lit } from '../../../shared/ui/Glass';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Link = { title: string; icon: IconName; testID: string; go: () => void; show?: boolean };
type Props = { navigation: Nav; user: User | null; projectId: string; canRequest: boolean };

// The project's actions grouped the way the work flows: material, purchase & inventory, progress & billing, project.
// Each group shows only what this person may use (the server checks every action again).
export function ProjectQuickLinks({ navigation, user, projectId: id, canRequest }: Props) {
  const any = (perms: string[]) => perms.some((p) => can(user, p));
  const groups: { title: string; icon: IconName; links: Link[] }[] = [
    {
      title: 'Material', icon: 'box',
      links: [
        { title: 'Material Requests', icon: 'clipboard', testID: 'project-requisitions', go: () => navigation.navigate('Requisitions', { projectId: id }) },
        { title: 'New Material Request', icon: 'plus', testID: 'project-new-requisition', go: () => navigation.navigate('NewRequisition', { projectId: id }), show: canRequest },
        { title: 'Material Status', icon: 'list', testID: 'project-material', go: () => navigation.navigate('MaterialStatus', { id }) },
        { title: 'Quantities', icon: 'ruler', testID: 'project-quantities', go: () => navigation.navigate('ProjectQuantities', { id }) },
        { title: 'Site Verification', icon: 'check', testID: 'project-site-verification', go: () => navigation.navigate('SiteVerification', { id }), show: any([PERMS.REQUISITION_CREATE, PERMS.PROJECT_MANAGE, PERMS.BOQ_EDIT, PERMS.PURCHASE_MANAGE]) },
        { title: 'BOQ Variations', icon: 'swap', testID: 'project-variations', go: () => navigation.navigate('ProjectVariations', { id }), show: any([PERMS.REQUISITION_CREATE, PERMS.PROJECT_MANAGE, PERMS.BOQ_EDIT, PERMS.PURCHASE_MANAGE, PERMS.REPORTS_VIEW, PERMS.APPROVAL_ACT]) },
      ],
    },
    {
      title: 'Purchase & Inventory', icon: 'cart',
      links: [
        { title: 'Deliveries (Lots)', icon: 'truck', testID: 'project-lots', go: () => navigation.navigate('ProjectLots', { id }) },
        { title: 'Delivery Challans', icon: 'file', testID: 'project-challans', go: () => navigation.navigate('Challans', { projectId: id }), show: any(CHALLAN_VIEWERS) },
        { title: 'Local Purchase', icon: 'bag', testID: 'project-local-purchase', go: () => navigation.navigate('LocalPurchases', { id }) },
        { title: 'Returns & Transfers', icon: 'undo', testID: 'project-returns', go: () => navigation.navigate('ProjectReturns', { id }) },
        { title: 'Stock Count', icon: 'layers', testID: 'project-stock-count', go: () => navigation.navigate('StockCount', { id }) },
      ],
    },
    {
      title: 'Progress & Billing', icon: 'trend',
      links: [
        { title: 'Installation Log', icon: 'tool', testID: 'project-usage', go: () => navigation.navigate('Usage', { id }) },
        { title: 'Schedule', icon: 'calendar', testID: 'project-milestones', go: () => navigation.navigate('ProjectMilestones', { id }) },
        { title: 'Client Billing', icon: 'rupee', testID: 'project-billing', go: () => navigation.navigate('ProjectBilling', { id }), show: any([PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE, PERMS.RECEIVING_RECORD]) },
        { title: 'Costing', icon: 'pie', testID: 'project-costing', go: () => navigation.navigate('ProjectDetail', { id, tab: 'costing' }), show: canSeeCosting(user) },
        { title: 'Estimate & Profit', icon: 'chart', testID: 'project-finance', go: () => navigation.navigate('ProjectFinance', { id }), show: any([PERMS.PROJECT_MANAGE, PERMS.REPORTS_VIEW]) },
        { title: 'Closing Check', icon: 'flag', testID: 'project-closing', go: () => navigation.navigate('ProjectClosing', { id }), show: any([PERMS.PROJECT_MANAGE, PERMS.RECEIVING_RECORD, PERMS.STORE_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.PROJECT_VIEW]) },
        { title: 'Handover & AMC', icon: 'key', testID: 'project-handover', go: () => navigation.navigate('HandoverAmc', { id }), show: any([PERMS.PROJECT_MANAGE, PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.REPORTS_VIEW]) },
      ],
    },
    {
      title: 'Project', icon: 'folder',
      links: [
        { title: 'Site', icon: 'pin', testID: 'project-sites', go: () => navigation.navigate('SiteDetail', { projectId: id }) },
        { title: 'Documents', icon: 'folder', testID: 'project-documents', go: () => navigation.navigate('ProjectDocuments', { id }) },
        { title: 'Activity', icon: 'activity', testID: 'project-activity', go: () => navigation.navigate('ProjectActivity', { id }) },
        { title: 'Manage Project Team', icon: 'users', testID: 'manage-team', go: () => navigation.navigate('ProjectTeam', { id }), show: can(user, PERMS.PROJECT_MANAGE) },
      ],
    },
  ];
  return (
    <View style={styles.groups} testID="project-quick-links">
      {groups.map((g) => {
        const links = g.links.filter((l) => l.show !== false);
        return links.length ? (
          <View key={g.title} style={styles.group} accessibilityRole="menu" accessibilityLabel={g.title}>
            <View style={styles.head}>
              <View style={styles.badge}><Icon name={g.icon} size={15} color={colors.primary} /></View>
              <Text style={styles.groupTitle}>{g.title}</Text>
            </View>
            <View style={styles.tiles}>
              {links.map((l) => (
                <Pressable key={l.testID} onPress={l.go} accessibilityRole="link" accessibilityLabel={l.title} testID={l.testID} style={(s) => [styles.tile, lit(s) && styles.tileHover, s.pressed && styles.tilePressed]}>
                  {(s) => (
                    <>
                      <Icon name={l.icon} size={16} color={lit(s) ? colors.primary : colors.textMuted} />
                      <Text style={[styles.tileText, lit(s) && styles.tileTextHover]} numberOfLines={1}>{l.title}</Text>
                    </>
                  )}
                </Pressable>
              ))}
            </View>
          </View>
        ) : null;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Four across on a wide screen, two on a tablet, one on a phone (each card is at least 250 wide).
  groups: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  group: { flexGrow: 1, flexShrink: 1, flexBasis: 250, minWidth: 0, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: radius.md, padding: 12, gap: 10, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.sm, borderBottomWidth: 1, borderColor: '#EEF0F3' },
  badge: { width: 26, height: 26, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  groupTitle: { fontSize: 12, fontWeight: '800', color: colors.primaryDark, textTransform: 'uppercase', letterSpacing: 0.8 },
  tiles: { gap: 4 },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 36, paddingHorizontal: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: 'transparent', backgroundColor: '#F8FAFC' },
  tileHover: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  tilePressed: { backgroundColor: '#D5ECF3' },
  tileText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: colors.text },
  tileTextHover: { color: colors.primaryDark },
});
