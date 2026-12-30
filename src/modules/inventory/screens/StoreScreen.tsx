import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { QuickLinks } from '../../../shared/ui/page';
import { StoreBoard } from '../components/StoreBoard';
import { SendMaterial } from '../components/SendMaterial';
import { StockTab } from '../components/StockTab';
import { LedgerTab } from '../components/LedgerTab';
import { TransfersTab } from '../components/TransfersTab';
import { IssuesTab } from '../components/IssuesTab';
import { ToolsTab } from '../components/ToolsTab';
import { MaterialsTab } from '../components/MaterialsTab';
import { CountsTab } from '../components/CountsTab';
import { WarehousesTab } from '../components/WarehousesTab';

type Props = NativeStackScreenProps<RootStackParamList, 'Store'>;

// The less used parts of the store, opened from "More" at the bottom of the main store.
const PARTS = [
  { tab: 'stock', label: 'All Stock', help: 'Every material in the main store and the project stores, with its value and minimum.', View: StockTab },
  { tab: 'ledger', label: 'Stock In And Out', help: 'Every movement of material, in and out, newest first.', View: LedgerTab },
  { tab: 'transfers', label: 'Transfers', help: 'Material sent from the main store to a project or to another store.', View: TransfersTab },
  { tab: 'issues', label: 'Issues', help: 'Material given from a store to a contractor or a person, and what came back.', View: IssuesTab },
  { tab: 'materials', label: 'Materials', help: 'The list of materials we keep, and corrections waiting for approval.', View: MaterialsTab },
];
const STORES = { tab: 'warehouses', label: 'Main Stores', help: 'The company’s stores, where they are and who looks after them.', View: WarehousesTab };

export function StoreScreen({ navigation, route }: Props) {
  const tab = route.params?.tab ?? '';
  const row = useRowPage(navigation, route);
  const { user } = useAuth();
  const go = (t?: string) => navigation.navigate('Store', t ? { tab: t } : undefined);
  // Main stores: owner, store managers and purchasers with "Create and edit main stores" (or company settings).
  const parts = can(user, PERMS.WAREHOUSE_MANAGE) || can(user, PERMS.SETTINGS_MANAGE) ? [...PARTS, STORES] : PARTS;
  const links = (from: typeof parts) => from.map((p) => ({ label: p.label, onPress: () => go(p.tab), testID: `store-tab-${p.tab}` }));
  if (tab === 'tools') return <ToolsTab onBack={() => go()} row={row} />;
  if (tab.startsWith('count')) return <CountsTab openId={tab.slice('counts-'.length)} onOpen={(id) => go(id ? `counts-${id}` : 'counts')} onBack={() => go()} />;
  if (tab.startsWith('send-')) return <SendMaterial id={tab.slice(5)} onBack={() => go()} />;
  const part = parts.find((p) => p.tab === tab);
  if (!part) return <StoreBoard go={go} more={links(parts)} />;
  if (row.open) return <AppScreen title={`${part.label} Details`} onBack={row.hide} testID="store-screen"><part.View row={row} /></AppScreen>;
  return (
    <AppScreen title={part.label} help={part.help} onBack={() => go()} testID="store-screen" links={<QuickLinks items={[{ label: 'Main Store', onPress: () => go(), testID: 'store-home' }, ...links(parts.filter((p) => p !== part))]} label="Parts of the store" />}>
      <part.View row={row} />
    </AppScreen>
  );
}
