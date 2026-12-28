import { StackActions, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { HUBS, hubTabs, type HubKey } from '../../navigation/hubs';
import { useWindowDimensions } from 'react-native';
import { breakpoints } from '../designSystem';
import { usePhoneFrame } from './shell';
import { useAuth } from '../store/useAuthStore';
import { ChoiceChips } from './ChoiceChips';

// The tab row of a grouped page (Finance, HR & Payroll): only the tabs this person may open; hidden with one tab.
// Also hidden when the page was opened from somewhere else and is not one of this person's tabs (a purchaser on
// Supplier invoices), and wherever the side menu or the phone menu already lists the same pages. A tab replaces the page (no pile of tab pages on Back).
export function HubTabs({ hub }: { hub: HubKey }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute();
  const { user, organization } = useAuth();
  const menuShown = Boolean(usePhoneFrame()) || useWindowDimensions().width >= breakpoints.desktop;
  const tabs = hubTabs(hub, user, organization);
  if (menuShown || tabs.length < 2 || !tabs.some((t) => t.route === route.name)) return null;
  return <ChoiceChips label={HUBS[hub].label} value={route.name} onChange={(r) => navigation.dispatch(StackActions.replace(r))} options={tabs.map((t) => ({ value: t.route, label: t.label }))} testID={`hub-${hub}`} />;
}
