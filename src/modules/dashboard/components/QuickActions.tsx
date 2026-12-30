import type { Organization, User } from '../../auth/types';
import { NAV_ITEMS } from '../../../navigation/navItems';
import { hubTabs } from '../../../navigation/hubs';
import type { RootStackParamList } from '../../../navigation/types';
import { can, PERMS } from '../../../shared/permissions';
import { QuickLinks } from '../../../shared/ui/page';
import type { IconName } from '../../../shared/ui/Icon';

type Route = keyof RootStackParamList;
type Action = { route: Route; label: string; icon: IconName };

// The few things this person does most, by what they are allowed to do. Each opens an existing page, under the same
// rule that page is registered with, so nothing is offered that would not open.
export function quickActions(u: User | null, org?: Organization | null): Action[] {
  const menu = (route: Route) => Boolean(NAV_ITEMS.find((i) => i.route === route && !i.id)?.show(u, org));
  const finance = (route: Route) => hubTabs('finance', u, org).some((t) => t.route === route);
  const all: (Action | false)[] = [
    menu('Boqs') && { route: 'Boqs', label: 'BOQ', icon: 'table' },
    menu('Requisitions') && { route: 'Requisitions', label: 'Material', icon: 'clipboard' },
    can(u, PERMS.PURCHASE_MANAGE) && { route: 'PurchaseOrders', label: 'PO', icon: 'file' },
    menu('Store') && { route: 'Store', label: 'Main Store', icon: 'box' },
    menu('Challans') && { route: 'Challans', label: 'Challans', icon: 'receipt' },
    finance('Invoices') && { route: 'Invoices', label: 'Bills', icon: 'receipt' },
    can(u, PERMS.PROJECT_MANAGE) ? { route: 'Overview', label: 'Reports', icon: 'chart' } : menu('Vouchers') && { route: 'Vouchers', label: 'Vouchers', icon: 'wallet' },
  ];
  return all.filter(Boolean) as Action[];
}

export function QuickActions({ user, organization, go }: { user: User | null; organization?: Organization | null; go: (route: Route) => void }) {
  return <QuickLinks testID="home-actions" items={quickActions(user, organization).map((a) => ({ label: a.label, onPress: () => go(a.route), testID: `home-action-${a.route}` }))} />;
}
