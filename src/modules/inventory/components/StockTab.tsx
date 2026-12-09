import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../../navigation/types';
import { formatMoney, formatMoneyOpt, formatNumber } from '../../../shared/format';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { inventoryApi } from '../api/inventoryApi';
import { s, useData } from '../ui';
import { Button } from '../../../shared/ui/Button';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { DamagedStockActions } from './DamagedStockActions';
import { ReceiptSettings } from './ReceiptSettings';
import { StockLevelForm } from './StockLevelForm';

const VIEWS = [{ value: '', label: 'All locations' }, { value: 'warehouse', label: 'Warehouses' }, { value: 'site', label: 'Sites' }, { value: 'transit', label: 'In transit' }, { value: 'low', label: 'Low stock' }];

// Stock by warehouse / site / in transit, with reserved and available quantity and value.
export function StockTab() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const [view, setView] = useState('');
  const [store, setStore] = useState('');
  const [acting, setActing] = useState('');
  const { user } = useAuth();
  const storeStaff = can(user, PERMS.STORE_MANAGE) || can(user, PERMS.SETTINGS_MANAGE);
  const fetcher = useCallback(async () => {
    const [rows, val, rec] = await Promise.all([inventoryApi.stock(view === 'low' ? { low: 'true' } : store ? { kind: 'warehouse', locationId: store } : { kind: view || undefined }), inventoryApi.valuation(), inventoryApi.reconciliation().catch(() => null)]);
    return { rows, val, rec };
  }, [view, store]);
  const pickView = (v: string) => { setView(v); setStore(''); };
  const { data, error, reload } = useData(fetcher);
  return (
    <View style={s.list} testID="stock-tab">
      <ChoiceChips label="Show" options={VIEWS} value={view} onChange={pickView} testID="stock-view" />
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {can(user, PERMS.SETTINGS_MANAGE) ? <ReceiptSettings /> : null}
      {data ? (
        <>
          {['', 'warehouse'].includes(view) && data.val.locations.some((l) => l.location.kind === 'warehouse') ? (
            <ChoiceChips label="Store" value={store} onChange={setStore} testID="stock-store" options={[{ value: '', label: 'All stores', hint: formatMoney(data.val.locations.filter((l) => l.location.kind === 'warehouse').reduce((a, l) => a + l.value, 0)) }, ...data.val.locations.filter((l) => l.location.kind === 'warehouse').map((l) => ({ value: l.location.id, label: l.location.name, hint: `${l.items} items · ${formatMoney(l.value)}` }))]} />
          ) : null}
          <View style={s.row}>
            <Text style={s.title} testID="stock-total">Stock value {formatMoney(data.val.total)}</Text>
            {data.rec ? <StatusChip label={data.rec.ok ? 'Ledger reconciled' : `${data.rec.mismatches.length} ledger mismatch(es)`} tone={data.rec.ok ? 'success' : 'danger'} /> : null}
          </View>
          {data.rows.length === 0 ? <Text style={s.muted}>Nothing in stock here.</Text> : null}
          {data.rows.map((r) => {
            const key = `${r.materialId}-${r.location.kind}-${r.location.id}`;
            return (
              <View key={key} style={s.card} testID={`stock-${r.code}-${r.location.kind}`}>
                <View style={s.row}><Text style={s.title}>{r.name}</Text><Button title="History" variant="ghost" onPress={() => navigation.navigate('MaterialHistory', { id: r.materialId })} testID={`history-${r.code}-${r.location.kind}`} />{r.low ? <StatusChip label={`Below minimum ${formatNumber(r.minStock)}${r.reorderQty ? ` · reorder ${formatNumber(r.reorderQty)}` : ''}`} tone="danger" /> : null}</View>
                <Text style={s.muted}>{r.location.name} · on hand {formatNumber(r.onHand)} {r.unit}{r.reserved ? ` · reserved ${formatNumber(r.reserved)} · available ${formatNumber(r.available)}` : ''}{r.damaged ? ` · damaged ${formatNumber(r.damaged)}` : ''} · {formatMoneyOpt(r.value)} (avg {formatMoneyOpt(r.avgRate)})</Text>
                {storeStaff && r.location.kind === 'warehouse' ? (
                  <Button title={acting === key ? 'Close' : 'Damaged stock'} variant="ghost" onPress={() => setActing(acting === key ? '' : key)} testID={`damaged-open-${r.code}`} style={s.self} />
                ) : null}
                {(storeStaff || (r.location.kind === 'site' && can(user, PERMS.PROJECT_MANAGE))) && ['warehouse', 'site'].includes(r.location.kind) ? (
                  <Button title={acting === `min-${key}` ? 'Close' : `Minimum${r.minStock ? ` ${formatNumber(r.minStock)}` : ''}`} variant="ghost" onPress={() => setActing(acting === `min-${key}` ? '' : `min-${key}`)} testID={`level-open-${r.code}`} style={s.self} />
                ) : null}
                {acting === key ? <DamagedStockActions row={r} onDone={reload} /> : null}
                {acting === `min-${key}` ? <StockLevelForm row={r} onDone={() => { setActing(''); void reload(); }} /> : null}
              </View>
            );
          })}
        </>
      ) : null}
    </View>
  );
}
