import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Organization, User } from '../../auth/types';
import { NAV_ITEMS } from '../../../navigation/navItems';
import { hubTabs } from '../../../navigation/hubs';
import type { RootStackParamList } from '../../../navigation/types';
import { colors } from '../../../shared/designSystem';
import { can, PERMS } from '../../../shared/permissions';
import { lit } from '../../../shared/ui/Glass';
import type { IconName } from '../../../shared/ui/Icon';

type Route = keyof RootStackParamList;
type Action = { route: Route; label: string; icon: IconName };
const MOST = 6;

// The few things this person does most, by what they are allowed to do. Each opens an existing page, under the same
// rule that page is registered with, so nothing is offered that would not open.
export function quickActions(u: User | null, org?: Organization | null): Action[] {
  const menu = (route: Route) => Boolean(NAV_ITEMS.find((i) => i.route === route && !i.id)?.show(u, org));
  const finance = (route: Route) => hubTabs('finance', u, org).some((t) => t.route === route);
  const all: (Action | false)[] = [
    can(u, PERMS.PROJECT_MANAGE) && { route: 'NewProject', label: 'New Project', icon: 'plus' },
    menu('Approvals') && { route: 'Approvals', label: 'Approvals', icon: 'check' },
    menu('Boqs') && { route: 'Boqs', label: 'BOQ', icon: 'table' },
    menu('Requisitions') && { route: 'Requisitions', label: 'MR', icon: 'clipboard' },
    can(u, PERMS.PURCHASE_MANAGE) && { route: 'PurchaseOrders', label: 'PO', icon: 'file' },
    menu('Challans') && { route: 'Challans', label: 'Challans', icon: 'receipt' },
    menu('Store') && { route: 'Store', label: 'Main Store', icon: 'box' },
    finance('Invoices') && { route: 'Invoices', label: 'Bills', icon: 'receipt' },
    finance('Payables') && { route: 'Payables', label: 'Pay Suppliers', icon: 'rupee' },
    menu('Vouchers') && { route: 'Vouchers', label: 'Vouchers', icon: 'wallet' },
    menu('Reminders') && { route: 'Reminders', label: 'Reminders', icon: 'clock' },
  ];
  return (all.filter(Boolean) as Action[]).slice(0, MOST);
}

export function QuickActions({ user, organization, go }: { user: User | null; organization?: Organization | null; go: (route: Route) => void }) {
  const actions = quickActions(user, organization);
  if (!actions.length) return null;
  return (
    <View style={styles.wrap} testID="home-actions">
      <View style={styles.grid}>
        {actions.map((a) => (
          <Pressable key={a.route} onPress={() => go(a.route)} style={(s) => [styles.action, lit(s) && styles.lit]} accessibilityRole="button" testID={`home-action-${a.route}`}>
            <Text style={styles.text} numberOfLines={1}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {},
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 7, backgroundColor: '#E7EDF7' },
  lit: { backgroundColor: '#D6E1F3' },
  text: { fontSize: 14.5, fontWeight: '600', color: colors.primaryDark },
});
