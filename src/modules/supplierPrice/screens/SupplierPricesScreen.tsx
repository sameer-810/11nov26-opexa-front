import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatMoney } from '../../../shared/format';
import { PERMS, can } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Loading, styles, useLoad } from '../../procurement/ui';
import { CompareTab } from '../components/CompareTab';
import { ImportHistoryTab, ImportTab } from '../components/ImportTab';
import { PricesTab } from '../components/PricesTab';
import { PLAN_LABEL, PLAN_TONE, supplierPriceApi } from '../supplierPriceApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SupplierPrices'>;

function PlansTab({ onOpen }: { onOpen: (id: string) => void }) {
  const fetcher = useCallback(() => supplierPriceApi.plans(), []);
  const { data, error, reload } = useLoad(fetcher);
  return (
    <View style={styles.list} testID="plans-tab">
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {data?.length === 0 ? <EmptyState title="No purchase plans" body="Compare suppliers, choose one for each product and save the choices as a plan." /> : null}
      {data?.map((p) => (
        <Pressable key={p.id} accessibilityRole="button" onPress={() => onOpen(p.id)} style={({ pressed }) => [styles.card, pressed && styles.pressed]} testID={`plan-${p.number}`}>
          <View style={styles.row}><Text style={styles.number}>{p.number}</Text><StatusChip label={PLAN_LABEL[p.status]} tone={PLAN_TONE[p.status]} /></View>
          <Text style={styles.title}>{p.title || `${p.lineCount} product(s)`}{p.projectName ? ` · ${p.projectName}` : ''}</Text>
          <Text style={styles.muted}>{formatDate(p.createdAt)} · {p.lineCount} product(s) · {formatMoney(p.selectedAmount)}{p.difference > 0 ? ` · ${formatMoney(p.difference)} above the lowest prices` : ''}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// Supplier price comparison: history from Excel or typed in, suppliers side by side, one supplier chosen per product.
export function SupplierPricesScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const manage = can(user, PERMS.PURCHASE_MANAGE);
  const requisitionId = route.params?.requisitionId;
  const [tab, setTab] = useState(route.params?.tab ?? 'compare');
  const [note, setNote] = useState('');
  const tabs = [{ value: 'compare', label: 'Compare' }, { value: 'prices', label: 'Price history' }, ...(manage ? [{ value: 'import', label: 'Import from Excel' }] : []), { value: 'plans', label: 'Purchase plans' }, ...(manage ? [{ value: 'history', label: 'Import history' }] : [])];
  const openPlan = (id: string) => navigation.navigate('PurchasePlan', { id });

  return (
    <AppScreen title="Supplier price comparison" subtitle="What each supplier charged or quoted, side by side. Choose a supplier for each product." onBack={() => navigation.navigate(manage ? 'Procurement' : 'Dashboard')} testID="supplier-prices-screen">
      <ChoiceChips label="View" options={tabs} value={tab} onChange={(t) => { setNote(''); setTab(t); }} testID="sp-tab" />
      {note ? <Text style={styles.title} testID="sp-note">{note}</Text> : null}
      {tab === 'compare' ? (manage ? <CompareTab requisitionId={requisitionId} onSaved={openPlan} /> : <Text style={styles.muted}>Only the purchase team prepares a comparison. Open "Purchase plans" to see saved decisions.</Text>) : null}
      {tab === 'prices' ? <PricesTab /> : null}
      {tab === 'import' && manage ? <ImportTab onDone={(m) => { setNote(m); setTab('prices'); }} /> : null}
      {tab === 'plans' ? <PlansTab onOpen={openPlan} /> : null}
      {tab === 'history' && manage ? <ImportHistoryTab /> : null}
    </AppScreen>
  );
}
