import { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { s } from '../ui';
import { StockTab, type StoreKind } from '../components/StockTab';
import { LedgerTab } from '../components/LedgerTab';
import { TransfersTab } from '../components/TransfersTab';
import { IssuesTab } from '../components/IssuesTab';
import { ToolsTab } from '../components/ToolsTab';
import { MaterialsTab } from '../components/MaterialsTab';
import { CountsTab } from '../components/CountsTab';
import { WarehousesTab } from '../components/WarehousesTab';

type Props = NativeStackScreenProps<RootStackParamList, 'Store'>;
const TABS = [{ value: 'stock', label: 'Stock' }, { value: 'ledger', label: 'Ledger' }, { value: 'transfers', label: 'Transfers' }, { value: 'issues', label: 'Issues' }, { value: 'counts', label: 'Physical count' }, { value: 'tools', label: 'Tools' }, { value: 'materials', label: 'Materials' }];

const STORES = [{ value: 'site', label: 'Project store' }, { value: 'warehouse', label: 'Main store' }];

export function StoreScreen({ navigation }: Props) {
  const [tab, setTab] = useState('stock');
  const { user } = useAuth();
  // Store staff land on the main stores; project managers and purchasers on the project stores.
  const [store, setStore] = useState<StoreKind>(can(user, PERMS.STORE_MANAGE) || can(user, PERMS.WAREHOUSE_MANAGE) ? 'warehouse' : 'site');
  // Main stores: owner, store managers and purchasers with "Create and edit main stores" (or company settings).
  const tabs = can(user, PERMS.WAREHOUSE_MANAGE) || can(user, PERMS.SETTINGS_MANAGE) ? [...TABS, { value: 'warehouses', label: 'Main stores' }] : TABS;
  return (
    <AppScreen
      title="Store"
      subtitle="Project store and main store stock, receipts, issues, transfers with gate pass, returns, physical counts and tools"
      onBack={() => navigation.navigate('Dashboard')}
      crumbs={[{ label: 'Dashboard', onPress: () => navigation.navigate('Dashboard') }, { label: 'Store' }]}
      testID="store-screen"
    >
      <ChoiceChips label="Store" options={STORES} value={store} onChange={(v) => { setStore(v as StoreKind); setTab('stock'); }} testID="store-kind" />
      <View style={s.row} testID="store-actions">
        <Button title="Receive material" variant="outline" onPress={() => navigation.navigate('Challans')} testID="store-receive" />
        <Button title="Issue material" variant="outline" onPress={() => setTab('issues')} testID="store-issue" />
        <Button title="Transfer material" variant="outline" onPress={() => setTab('transfers')} testID="store-transfer" />
        <Button title="Return material" variant="outline" onPress={() => navigation.navigate('Returns')} testID="store-return" />
        <Button title="View history" variant="outline" onPress={() => setTab('ledger')} testID="store-history" />
      </View>
      <ChoiceChips label="Section" options={tabs} value={tab} onChange={setTab} testID="store-tab" />
      {tab === 'stock' ? <StockTab key={store} kind={store} /> : null}
      {tab === 'ledger' ? <LedgerTab /> : null}
      {tab === 'transfers' ? <TransfersTab /> : null}
      {tab === 'issues' ? <IssuesTab /> : null}
      {tab === 'counts' ? <CountsTab /> : null}
      {tab === 'tools' ? <ToolsTab /> : null}
      {tab === 'materials' ? <MaterialsTab /> : null}
      {tab === 'warehouses' ? <WarehousesTab /> : null}
    </AppScreen>
  );
}
