import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDateTime, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { TextField } from '../../../shared/ui/TextField';
import { materialApi } from '../api/materialApi';
import type { MaterialReturn, WarehouseChoice } from '../types';

type Props = { r: MaterialReturn; onChange: (r: MaterialReturn) => void };
type Action = 'found' | 'shortage' | 'back_to_site';
const STEPS: [string, string][] = [['requested', 'Requested'], ['routed', 'Purchaser routed'], ['dispatched', 'Dispatched'], ['received', 'Received']];
const ORDER = ['requested', 'routed', 'dispatched', 'received'];
const ACTIONS = [{ value: 'found', label: 'Arrived later' }, { value: 'shortage', label: 'Lost on the way' }, { value: 'back_to_site', label: 'Back at site' }];

// Phase 8 returnable challan: the step tracker and the one action this person can take now. Each step is checked again
// on the server (who may do it, and that it has not been done already).
export function RoutedReturnFlow({ r, onChange }: Props) {
  const { user } = useAuth();
  // Enter moves through the quantity boxes, row after row (it only moves the cursor).
  const nav = useEnterNav();
  const [stores, setStores] = useState<WarehouseChoice[]>([]);
  const [store, setStore] = useState(r.warehouseId ?? '');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [dmg, setDmg] = useState<Record<string, string>>({});
  const [act, setAct] = useState<Record<string, Action>>({});
  const [note, setNote] = useState('');
  const [vehicle, setVehicle] = useState(r.vehicleNo ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => { if (r.status === 'requested') materialApi.warehouses().then(setStores).catch(() => setStores([])); }, [r.status]);
  const run = async (key: string, fn: () => Promise<MaterialReturn>) => {
    setBusy(key); setError('');
    try { onChange(await fn()); setNote(''); setQty({}); } catch (e) { setError(e instanceof ApiError ? (e.details.length ? `${e.message}: ${e.details.map((d) => d.message).join('; ')}` : e.message) : 'Something went wrong'); }
    setBusy('');
  };
  const lines = (pick: (l: MaterialReturn['lines'][number]) => number) => r.lines.map((l) => ({ lineId: l.id, value: (qty[l.id] ?? '').trim() === '' ? pick(l) : parseNumber(qty[l.id]) ?? -1 }));
  const purchaser = can(user, PERMS.PURCHASE_MANAGE);
  const manager = can(user, PERMS.PROJECT_MANAGE) || purchaser;
  const sender = can(user, PERMS.STORE_MANAGE) || can(user, PERMS.RECEIVING_RECORD) || can(user, PERMS.PROJECT_MANAGE);
  const storeTeam = (can(user, PERMS.STORE_MANAGE) || can(user, PERMS.SETTINGS_MANAGE) || user?.role === 'owner') && r.dispatchedBy?.id !== user?.id;
  const reached = r.status === 'discrepancy' ? 3 : ORDER.indexOf(r.status);
  const short = r.lines.filter((l) => (l.qtyDispatched ?? 0) - (l.qtyReceived ?? 0) > 1e-9);

  return (
    <View style={styles.gap} testID="return-flow">
      <View style={styles.steps}>
        {STEPS.map(([key, label], i) => {
          const done = r.status !== 'rejected' && i <= reached;
          const text = key === 'received' && r.status === 'discrepancy' ? 'Discrepancy' : label;
          return (
            <View key={key} style={[styles.step, done && styles.stepDone, key === 'received' && r.status === 'discrepancy' && styles.stepBad]} testID={`return-step-${key}`}>
              <Text style={[styles.stepText, done && styles.stepTextDone]}>{i + 1}. {text}</Text>
            </View>
          );
        })}
        {r.status === 'rejected' ? <View style={[styles.step, styles.stepBad]}><Text style={styles.stepText}>Rejected</Text></View> : null}
      </View>

      {r.status === 'requested' ? (purchaser ? (
        <View style={styles.box} testID="return-route">
          <Text style={styles.h}>Choose the main store it goes to</Text>
          <ChoiceChips label="Destination main store" value={store} onChange={setStore} options={stores.map((w) => ({ value: w.id, label: w.name }))} testID="return-route-store" />
          <TextField label="Note (optional)" value={note} onChangeText={setNote} testID="return-route-note" />
          <View style={styles.row}>
            <Button title="Route to this store" onPress={() => (store ? void run('route', () => materialApi.routeReturn(r.id, store, note || undefined)) : setError('Choose the store'))} loading={busy === 'route'} testID="return-route-save" />
            <Button title="Reject request" variant="ghost" onPress={() => (note.trim().length < 3 ? setError('Write why it is rejected in the note') : void run('reject', () => materialApi.rejectReturn(r.id, note.trim())))} loading={busy === 'reject'} testID="return-reject-request" />
          </View>
        </View>
      ) : <Text style={styles.muted} testID="return-waiting">Waiting for the purchaser to choose the main store.</Text>) : null}

      {r.status === 'routed' ? (sender ? (
        <View style={styles.box} testID="return-dispatch">
          <Text style={styles.h}>Record the dispatch to {r.warehouseName ?? 'the store'}</Text>
          {r.lines.map((l, i) => (
            <View key={l.id} style={styles.row}>
              <Text style={[styles.text, styles.flex]}>{l.serialNo}. {l.description}: {formatNumber(l.qty)} {l.unit} asked</Text>
              <TextInput {...nav.cell(i, 0)} value={qty[l.id] ?? ''} onChangeText={(v) => setQty((q) => ({ ...q, [l.id]: v }))} placeholder={formatNumber(l.qty)} keyboardType="decimal-pad" inputMode="decimal" style={styles.input} accessibilityLabel={`Quantity sent of ${l.description}`} testID={`return-send-${l.serialNo}`} />
            </View>
          ))}
          <TextField label="Vehicle no." value={vehicle} onChangeText={setVehicle} placeholder="MH04AB1234" testID="return-vehicle" />
          <Text style={styles.muted}>Stock leaves the site now and the gate pass is numbered.</Text>
          <Button title="Dispatch (gate pass)" onPress={() => void run('dispatch', () => materialApi.dispatchReturn(r.id, { vehicleNo: vehicle || undefined, lines: lines((l) => l.qty).map((x) => ({ lineId: x.lineId, qty: x.value })) }))} loading={busy === 'dispatch'} testID="return-dispatch-save" style={styles.self} />
        </View>
      ) : <Text style={styles.muted}>Routed to {r.warehouseName}; waiting for the site to dispatch it.</Text>) : null}

      {r.status === 'dispatched' ? (storeTeam ? (
        <View style={styles.box} testID="return-receive">
          <Text style={styles.h}>Confirm what arrived at {r.warehouseName}</Text>
          <Text style={styles.muted}>Second box: how many of those arrived damaged (they wait in the damaged area, not on the shelf).</Text>
          {r.lines.map((l, i) => (
            <View key={l.id} style={styles.row}>
              <Text style={[styles.text, styles.flex]}>{l.serialNo}. {l.description}: {formatNumber(l.qtyDispatched ?? 0)} {l.unit} sent</Text>
              <TextInput {...nav.cell(i, 0)} value={qty[l.id] ?? ''} onChangeText={(v) => setQty((q) => ({ ...q, [l.id]: v }))} placeholder={formatNumber(l.qtyDispatched ?? 0)} keyboardType="decimal-pad" inputMode="decimal" style={styles.input} accessibilityLabel={`Quantity received of ${l.description}`} testID={`return-got-${l.serialNo}`} />
              <TextInput {...nav.cell(i, 1)} value={dmg[l.id] ?? ''} onChangeText={(v) => setDmg((q) => ({ ...q, [l.id]: v }))} placeholder="damaged 0" keyboardType="decimal-pad" inputMode="decimal" style={styles.input} accessibilityLabel={`Of which damaged, ${l.description}`} testID={`return-damaged-${l.serialNo}`} />
            </View>
          ))}
          <TextField label="Note (optional)" value={note} onChangeText={setNote} testID="return-receive-note" />
          <Button title="Confirm receipt" onPress={() => void run('receive', () => materialApi.receiveReturn(r.id, { note: note || undefined, lines: lines((l) => l.qtyDispatched ?? 0).map((x) => ({ lineId: x.lineId, qtyReceived: x.value, qtyDamaged: (dmg[x.lineId] ?? '').trim() === '' ? undefined : parseNumber(dmg[x.lineId]) ?? -1 })) }))} loading={busy === 'receive'} testID="return-receive-save" style={styles.self} />
        </View>
      ) : <Text style={styles.muted} testID="return-waiting">On the way; {r.warehouseName}'s store team confirms what arrives.</Text>) : null}

      {r.status === 'discrepancy' ? (manager && r.receivedBy?.id !== user?.id ? (
        <View style={styles.box} testID="return-resolve">
          <Text style={styles.h}>Less arrived than was sent: settle each line</Text>
          {short.map((l) => (
            <View key={l.id} style={styles.gap}>
              <Text style={styles.text}>{l.serialNo}. {l.description}: sent {formatNumber(l.qtyDispatched ?? 0)}, received {formatNumber(l.qtyReceived ?? 0)} {l.unit}</Text>
              <ChoiceChips label="What happened to the rest?" value={act[l.id] ?? ''} onChange={(v) => setAct((a) => ({ ...a, [l.id]: v as Action }))} options={ACTIONS} testID={`return-resolve-${l.serialNo}`} />
            </View>
          ))}
          <TextField label="Remarks" value={note} onChangeText={setNote} placeholder="What was checked" testID="return-resolve-note" />
          <Button title="Settle discrepancy" onPress={() => void run('resolve', () => materialApi.resolveReturn(r.id, { remarks: note.trim(), lines: short.filter((l) => act[l.id]).map((l) => ({ lineId: l.id, action: act[l.id] })) }))} loading={busy === 'resolve'} testID="return-resolve-save" style={styles.self} />
        </View>
      ) : <Text style={styles.muted}>Discrepancy: a manager settles the short quantity.</Text>) : null}

      {error ? <ErrorBanner message={error} testID="return-flow-error" /> : null}
      {r.history?.length ? (
        <View style={styles.box} testID="return-history">
          <Text style={styles.h}>History</Text>
          {r.history.map((h, i) => <Text key={`${h.at}-${i}`} style={styles.text}>{formatDateTime(h.at)} · {h.action.replace(/_/g, ' ')}{h.by ? ` by ${h.by.name}` : ''}{h.note ? ` · ${h.note}` : ''}</Text>)}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sm },
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  step: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  stepDone: { backgroundColor: '#E8F7EE', borderColor: colors.success },
  stepBad: { backgroundColor: '#FDECEC', borderColor: colors.danger },
  stepText: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  stepTextDone: { color: '#166534' },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  h: { fontSize: 16, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 200 },
  text: { fontSize: 14, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, width: 110, color: colors.text },
  self: { alignSelf: 'flex-start' },
});
