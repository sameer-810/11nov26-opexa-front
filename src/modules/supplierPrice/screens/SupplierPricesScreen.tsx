import { useCallback, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate } from '../../../shared/format';
import { PERMS, can } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable } from '../../../shared/ui/DataTable';
import { QuickLinks, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Done, Loading, useLoad } from '../../procurement/ui';
import { plural, rupees } from '../../purchaseOrder/where';
import { CompareTab } from '../components/CompareTab';
import { ImportHistoryTab, ImportTab } from '../components/ImportTab';
import { PriceTable } from '../components/PriceTable';
import { PricesTab } from '../components/PricesTab';
import { PLAN_LABEL, PLAN_TONE, supplierPriceApi } from '../supplierPriceApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SupplierPrices'>;
type View = { title: string; help?: string; manage?: boolean };
const VIEWS: Record<string, View> = {
  list: { title: 'Prices' },
  import: { title: 'Upload Price List', help: 'Choose the Excel file of the supplier. Check the rows, then save them.', manage: true },
  prices: { title: 'All Old Prices', help: 'Every price written till today. Add a new one or cancel a wrong one.' },
  compare: { title: 'Choose Suppliers', help: 'Choose the supplier of each item and save the choice.', manage: true },
  plans: { title: 'Saved Choices', help: 'Which supplier was chosen for each item, and what it costs.' },
  history: { title: 'Uploaded Files', help: 'The price lists uploaded till today.', manage: true },
};

function PlansTab({ onOpen }: { onOpen: (id: string) => void }) {
  const fetcher = useCallback(() => supplierPriceApi.plans(), []);
  const { data, error, reload } = useLoad(fetcher);
  return (
    <>
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {data ? (
        <DataTable testID="plans-tab" rows={data} keyOf={(p) => p.id} rowTestID={(p) => `plan-${p.number}`} onRowPress={(p) => onOpen(p.id)} empty="Nothing saved yet. Choose the suppliers of some items and save the choice." columns={[
          { key: 'name', label: 'Choice', width: 220, render: (p) => <Two title={p.title || plural(p.lineCount, 'item')} sub={p.number} />, csv: (p) => `${p.title || p.number}`, sort: (p) => p.number },
          { key: 'project', label: 'Project', width: 170, render: (p) => p.projectName || '-', sort: (p) => p.projectName },
          { key: 'date', label: 'Date', width: 110, render: (p) => formatDate(p.createdAt), sort: (p) => p.createdAt },
          { key: 'items', label: 'Items', width: 70, align: 'right', render: (p) => String(p.lineCount), sort: (p) => p.lineCount },
          { key: 'total', label: 'Total', width: 130, align: 'right', render: (p) => rupees(p.selectedAmount), sort: (p) => p.selectedAmount },
          { key: 'above', label: 'Above The Lowest', width: 140, align: 'right', render: (p) => (p.difference > 0 ? rupees(p.difference) : '-') },
          { key: 'status', label: 'Status', width: 120, csv: (p) => PLAN_LABEL[p.status], render: (p) => <StatusChip label={PLAN_LABEL[p.status]} tone={PLAN_TONE[p.status]} /> },
        ]} />
      ) : null}
    </>
  );
}

// Prices of the same item side by side. The other price pages open from here: upload, old prices, choosing suppliers.
export function SupplierPricesScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const wide = useWide(900);
  const manage = can(user, PERMS.PURCHASE_MANAGE);
  const requisitionId = route.params?.requisitionId;
  const [asked, setView] = useState(route.params?.tab ?? (requisitionId ? 'compare' : 'list'));
  const [note, setNote] = useState('');
  const view = VIEWS[asked] && (manage || !VIEWS[asked].manage) ? asked : 'list';
  const go = (v: string) => { setNote(''); setView(v); };
  const openPlan = (id: string) => navigation.navigate('PurchasePlan', { id });
  const grow = wide ? undefined : { flex: 1 };
  const button = view !== 'list' ? <Button title="Back To Prices" variant="outline" onPress={() => go('list')} style={grow} testID="sp-back" /> : manage ? <Button title="Upload Price List" icon="upload" variant="outline" onPress={() => go('import')} style={grow} testID="sp-tab-import" /> : null;
  const more = Object.entries(VIEWS).filter(([k, v]) => !['list', 'import'].includes(k) && (manage || !v.manage)).map(([k, v]) => ({ label: v.title, onPress: () => go(k), testID: `sp-tab-${k}` }));

  return (
    <AppScreen title={VIEWS[view].title} help={VIEWS[view].help} onBack={() => (view !== 'list' ? go('list') : navigation.navigate(manage ? 'Procurement' : 'Dashboard'))} right={wide ? button : null} footer={wide ? null : button} testID="supplier-prices-screen">
      {note ? <Done message={note} testID="sp-note" /> : null}
      {view === 'list' ? <><PriceTable /><QuickLinks label="More" items={more} /></> : null}
      {view === 'compare' ? <CompareTab requisitionId={requisitionId} onSaved={openPlan} /> : null}
      {view === 'prices' ? <PricesTab canManage={manage} /> : null}
      {view === 'import' ? <ImportTab onDone={(m) => { setNote(m); setView('list'); }} /> : null}
      {view === 'plans' ? <PlansTab onOpen={openPlan} /> : null}
      {view === 'history' ? <ImportHistoryTab /> : null}
    </AppScreen>
  );
}
