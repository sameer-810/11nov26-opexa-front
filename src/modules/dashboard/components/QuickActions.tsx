import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Organization, User } from '../../auth/types';
import { NAV_ITEMS } from '../../../navigation/navItems';
import { hubTabs } from '../../../navigation/hubs';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, glass, touch } from '../../../shared/designSystem';
import { can, canCreateBoq, PERMS } from '../../../shared/permissions';
import { lit } from '../../../shared/ui/Glass';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { SectionTitle } from './mobile';

type Route = keyof RootStackParamList;
type Action = { route: Route; label: string; icon: IconName };
const MOST = 6;

// The few things this person does most, by what they are allowed to do. Each opens an existing page, under the same
// rule that page is registered with, so nothing is offered that would not open.
export function quickActions(u: User | null, org?: Organization | null): Action[] {
  const menu = (route: Route) => Boolean(NAV_ITEMS.find((i) => i.route === route && !i.id)?.show(u, org));
  const finance = (route: Route) => hubTabs('finance', u, org).some((t) => t.route === route);
  const all: (Action | false)[] = [
    can(u, PERMS.PROJECT_MANAGE) && { route: 'NewProject', label: 'Create project', icon: 'plus' },
    menu('Approvals') && { route: 'Approvals', label: 'Review approvals', icon: 'check' },
    menu('Boqs') && { route: 'Boqs', label: canCreateBoq(u) ? 'Create or assign a BOQ' : 'Open BOQs', icon: 'table' },
    menu('Requisitions') && { route: 'Requisitions', label: can(u, PERMS.PURCHASE_MANAGE) ? 'Process material requests' : 'Material requests', icon: 'clipboard' },
    can(u, PERMS.PURCHASE_MANAGE) && { route: 'PurchaseOrders', label: 'Purchase orders', icon: 'file' },
    menu('Challans') && { route: 'Challans', label: 'Delivery challans', icon: 'receipt' },
    menu('Store') && { route: 'Store', label: 'Store: receive, issue, transfer', icon: 'box' },
    finance('Invoices') && { route: 'Invoices', label: 'Invoices', icon: 'receipt' },
    finance('Payables') && { route: 'Payables', label: 'Supplier payments', icon: 'rupee' },
    menu('Vouchers') && { route: 'Vouchers', label: 'Expenses and vouchers', icon: 'wallet' },
    menu('Reminders') && { route: 'Reminders', label: 'Reminders', icon: 'clock' },
  ];
  return (all.filter(Boolean) as Action[]).slice(0, MOST);
}

export function QuickActions({ user, organization, go }: { user: User | null; organization?: Organization | null; go: (route: Route) => void }) {
  const actions = quickActions(user, organization);
  if (!actions.length) return null;
  return (
    <View style={styles.wrap} testID="home-actions">
      <SectionTitle>What do you want to do?</SectionTitle>
      <View style={styles.grid}>
        {actions.map((a) => (
          <Pressable key={a.route} onPress={() => go(a.route)} style={(s) => [styles.action, lit(s) && styles.lit]} accessibilityRole="button" testID={`home-action-${a.route}`}>
            <View style={styles.icon}><Icon name={a.icon} size={18} color={colors.primary} /></View>
            <Text style={styles.text} numberOfLines={2}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Two to a row on a phone, as many as fit on a wide screen.
  action: { flexGrow: 1, flexBasis: 150, maxWidth: 260, minHeight: touch + 12, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: glass.line, backgroundColor: glass.panel },
  lit: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  icon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, fontSize: 14, fontWeight: '600', color: glass.ink },
});
