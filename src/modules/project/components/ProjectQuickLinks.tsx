import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { CHALLAN_VIEWERS } from '../../../navigation/navItems';
import { can, canSeeCosting, PERMS } from '../../../shared/permissions';
import type { User } from '../../auth/types';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Link = { title: string; testID: string; go: () => void; show?: boolean; primary?: boolean };
type Props = { navigation: Nav; user: User | null; projectId: string; canRequest: boolean };

// The project's actions grouped the way the work flows: material, purchase & inventory, progress & billing, project.
// Each group shows only what this person may use (the server checks every action again).
export function ProjectQuickLinks({ navigation, user, projectId: id, canRequest }: Props) {
  const any = (perms: string[]) => perms.some((p) => can(user, p));
  const groups: { title: string; links: Link[] }[] = [
    {
      title: 'Material',
      links: [
        { title: 'Material requests', testID: 'project-requisitions', go: () => navigation.navigate('Requisitions', { projectId: id }), primary: true },
        { title: 'New material request', testID: 'project-new-requisition', go: () => navigation.navigate('NewRequisition', { projectId: id }), show: canRequest },
        { title: 'Material status', testID: 'project-material', go: () => navigation.navigate('MaterialStatus', { id }) },
        { title: 'Quantities', testID: 'project-quantities', go: () => navigation.navigate('ProjectQuantities', { id }) },
        { title: 'Site verification', testID: 'project-site-verification', go: () => navigation.navigate('SiteVerification', { id }), show: any([PERMS.REQUISITION_CREATE, PERMS.PROJECT_MANAGE, PERMS.BOQ_EDIT, PERMS.PURCHASE_MANAGE]) },
        { title: 'BOQ variations', testID: 'project-variations', go: () => navigation.navigate('ProjectVariations', { id }), show: any([PERMS.REQUISITION_CREATE, PERMS.PROJECT_MANAGE, PERMS.BOQ_EDIT, PERMS.PURCHASE_MANAGE, PERMS.REPORTS_VIEW, PERMS.APPROVAL_ACT]) },
      ],
    },
    {
      title: 'Purchase & inventory',
      links: [
        { title: 'Deliveries (lots)', testID: 'project-lots', go: () => navigation.navigate('ProjectLots', { id }) },
        { title: 'Delivery challans', testID: 'project-challans', go: () => navigation.navigate('Challans', { projectId: id }), show: any(CHALLAN_VIEWERS) },
        { title: 'Local purchase', testID: 'project-local-purchase', go: () => navigation.navigate('LocalPurchases', { id }) },
        { title: 'Returns & transfers', testID: 'project-returns', go: () => navigation.navigate('ProjectReturns', { id }) },
        { title: 'Stock count', testID: 'project-stock-count', go: () => navigation.navigate('StockCount', { id }) },
      ],
    },
    {
      title: 'Progress & billing',
      links: [
        { title: 'Installation log', testID: 'project-usage', go: () => navigation.navigate('Usage', { id }) },
        { title: 'Schedule', testID: 'project-milestones', go: () => navigation.navigate('ProjectMilestones', { id }) },
        { title: 'Client billing', testID: 'project-billing', go: () => navigation.navigate('ProjectBilling', { id }), show: any([PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE, PERMS.RECEIVING_RECORD]) },
        { title: 'Costing', testID: 'project-costing', go: () => navigation.navigate('ProjectDetail', { id, tab: 'costing' }), show: canSeeCosting(user) },
        { title: 'Estimate & profit', testID: 'project-finance', go: () => navigation.navigate('ProjectFinance', { id }), show: any([PERMS.PROJECT_MANAGE, PERMS.REPORTS_VIEW]) },
        { title: 'Closing check', testID: 'project-closing', go: () => navigation.navigate('ProjectClosing', { id }), show: any([PERMS.PROJECT_MANAGE, PERMS.RECEIVING_RECORD, PERMS.STORE_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.PROJECT_VIEW]) },
        { title: 'Handover & AMC', testID: 'project-handover', go: () => navigation.navigate('HandoverAmc', { id }), show: any([PERMS.PROJECT_MANAGE, PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.REPORTS_VIEW]) },
      ],
    },
    {
      title: 'Project',
      links: [
        { title: 'Site', testID: 'project-sites', go: () => navigation.navigate('SiteDetail', { projectId: id }) },
        { title: 'Documents', testID: 'project-documents', go: () => navigation.navigate('ProjectDocuments', { id }) },
        { title: 'Activity', testID: 'project-activity', go: () => navigation.navigate('ProjectActivity', { id }) },
        { title: 'Manage project team', testID: 'manage-team', go: () => navigation.navigate('ProjectTeam', { id }), show: can(user, PERMS.PROJECT_MANAGE) },
      ],
    },
  ];
  return (
    <View style={styles.groups} testID="project-quick-links">
      {groups.map((g) => {
        const links = g.links.filter((l) => l.show !== false);
        return links.length ? (
          <View key={g.title} style={styles.group}>
            <Text style={styles.groupTitle}>{g.title}</Text>
            <View style={styles.row}>
              {links.map((l) => <Button key={l.testID} title={l.title} variant={l.primary ? 'primary' : 'outline'} onPress={l.go} testID={l.testID} />)}
            </View>
          </View>
        ) : null;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  group: { flexGrow: 1, flexBasis: 300, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  groupTitle: { fontSize: 13, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase' },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
