import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { api, ApiError } from '../../../shared/api/apiClient';
import { formatNumber, parseNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, spacing } from '../../../shared/designSystem';
import { receivingApi } from '../../receiving/api/receivingApi';
import { materialApi, type TransferTarget } from '../api/materialApi';
import { ItemSearch, LineList, type Line, type PickItem } from '../ItemLines';
import type { ReturnType, WarehouseChoice } from '../types';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { projectApi } from '../../project/api/projectApi';
import { SitePicker } from '../../project/components/SitePicker';
import { AttachmentPicker } from '../../requisition/components/Attachments';
import { useIsSimple } from '../../../shared/uiMode';
import { BigButton, ChoiceCard } from '../../../shared/ui/simple';

const TYPES: { value: ReturnType; label: string; detail: string }[] = [
  { value: 'store', label: 'Back to store', detail: 'Not needed at this site any more' },
  { value: 'vendor', label: 'Back to the supplier', detail: 'Wrong or damaged material' },
  { value: 'transfer', label: 'To another project', detail: 'Needed at another site' },
];

type Props = NativeStackScreenProps<RootStackParamList, 'NewReturn'>;

export function NewReturnScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const simple = useIsSimple();
  const [more, setMore] = useState(false);
  const [items, setItems] = useState<PickItem[] | null>(null);
  const [type, setType] = useState<ReturnType>(route.params.type ?? 'store');
  const [vendors, setVendors] = useState<{ id: string; name: string }[]>([]);
  const [vendorId, setVendorId] = useState('');
  const [projects, setProjects] = useState<TransferTarget[]>([]);
  const [toProjectId, setToProjectId] = useState('');
  const [toItems, setToItems] = useState<PickItem[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [reason, setReason] = useState('');
  const [challanNo, setChallanNo] = useState('');
  const [warehouses, setWarehouses] = useState<WarehouseChoice[]>([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [returnable, setReturnable] = useState('no');
  const [vehicleNo, setVehicleNo] = useState('');
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Phase 3: the site it leaves from (its own stock), and for a transfer the other project's site.
  const [siteId, setSiteId] = useState(route.params.siteId ?? '');
  const [toSiteId, setToSiteId] = useState('');
  const [siteAvail, setSiteAvail] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    if (!siteId) return;
    projectApi.siteStock(id, siteId).then((rows) => setSiteAvail(new Map(rows.filter((r) => r.workOrderItemId).map((r) => [r.workOrderItemId as string, r.onHand])))).catch(() => setSiteAvail(new Map()));
  }, [id, siteId]);

  useEffect(() => {
    receivingApi.material(id)
      .then((m) => setItems(m.items.filter((r) => r.atSite > 0).map((r) => ({ id: r.workOrderItemId, serialNo: r.serialNo, description: r.description, unit: r.unit, available: r.atSite }))))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load'));
    api<{ id: string; name: string }[]>('/vendors/names').then(setVendors).catch(() => undefined);
    materialApi.transferTargets().then((ps) => setProjects(ps.filter((p) => p.id !== id))).catch(() => undefined);
    materialApi.warehouses().then((ws) => {
      setWarehouses(ws);
      setWarehouseId((cur) => cur || ws.find((w) => w.isCentral)?.id || ws[0]?.id || '');
    }).catch(() => undefined);
  }, [id]);

  useEffect(() => {
    setToItems([]);
    setLines((ls) => ls.map((l) => ({ ...l, extra: undefined })));
    if (toProjectId) materialApi.transferTargetItems(toProjectId).then(setToItems).catch(() => undefined);
  }, [toProjectId]);

  const back = () => navigation.navigate('ProjectReturns', { id });
  if (!items) return <AppScreen title="Send material back" onBack={back}>{error ? <ErrorBanner message={error} /> : <ActivityIndicator />}</AppScreen>;
  // Available = what is at the chosen site (items never booked per site keep the project figure).
  const shown = items.map((i) => (siteAvail.has(i.id) ? { ...i, available: siteAvail.get(i.id) } : i));

  const save = async () => {
    setError('');
    const e: Record<string, string> = {};
    const le: Record<string, string> = {};
    if (type === 'vendor' && !vendorId) e.vendorId = 'Choose the vendor';
    if (type === 'transfer' && !toProjectId) e.toProjectId = 'Choose the project';
    if (reason.trim().length < 3) e.reason = 'Say why it is going back';
    if (!lines.length) e.items = 'Add at least one item';
    const body = lines.map((l) => {
      const q = parseNumber(l.qty);
      const i = shown.find((x) => x.id === l.itemId)!;
      if (!q || q <= 0) le[l.itemId] = 'Enter the quantity';
      else if (q > (i.available ?? 0)) le[l.itemId] = `Only ${formatNumber(i.available ?? 0)} ${i.unit} at site`;
      if (type === 'transfer' && !l.extra) le[l.itemId] = 'Choose the matching item in the other project';
      return { workOrderItemId: l.itemId, qty: q ?? 0, ...(type === 'transfer' ? { toWorkOrderItemId: l.extra } : {}) };
    });
    setErrors(e);
    setLineErrors(le);
    if (Object.keys(e).length || Object.keys(le).length) return setError('Please fix the highlighted fields');
    setBusy(true);
    try {
      const r = await materialApi.createReturn(id, {
        type, reason: reason.trim(), challanNo: challanNo.trim() || undefined, lines: body, ...(siteId ? { siteId } : {}),
        ...(type === 'vendor' ? { vendorId } : {}), ...(type === 'transfer' ? { toProjectId, ...(toSiteId ? { toSiteId } : {}) } : {}),
        ...(type === 'store' ? { warehouseId: warehouseId || undefined, returnable: returnable === 'yes', vehicleNo: vehicleNo.trim() || undefined } : {}),
      });
      let failed = 0;
      for (const p of picked) await materialApi.addAttachment(r.id, p).catch(() => { failed += 1; });
      navigation.replace('ReturnDetail', { id: r.id, ...(failed ? { attachFailed: failed } : {}) });
    } catch (err) {
      if (err instanceof ApiError) {
        setLineErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
        setError(err.message);
      } else setError('Something went wrong');
      setBusy(false);
    }
  };

  return (
    <AppScreen title="Send material back" subtitle={type === 'store' ? 'A request: the purchaser chooses the main store; stock leaves the site when it is dispatched' : "It leaves this site's stock now; the manager or buyer confirms when it reaches"} onBack={back} testID="new-return-screen">
      <SitePicker projectId={id} value={siteId} onChange={setSiteId} label="From site" testID="rt-site" />
      {simple ? (
        <>
          <Text style={styles.ask}>Where is it going?</Text>
          {TYPES.map((t) => <ChoiceCard key={t.value} title={t.label} detail={t.detail} selected={type === t.value} onPress={() => setType(t.value)} testID={`rt-type-${t.value}`} />)}
        </>
      ) : (
        <ChoiceChips label="Where is it going?" value={type} onChange={(v) => setType(v as ReturnType)} testID="rt-type"
          options={[{ value: 'store', label: 'Back to store' }, { value: 'vendor', label: 'Back to vendor' }, { value: 'transfer', label: 'Another project' }]} />
      )}
      {type === 'vendor' ? (
        vendors.length ? <ChoiceChips label="Vendor" value={vendorId} onChange={setVendorId} testID="rt-vendor" options={vendors.map((v) => ({ value: v.id, label: v.name }))} />
          : <Text style={styles.muted}>No vendors yet. Ask the buyer to add one.</Text>
      ) : null}
      {errors.vendorId ? <Text style={styles.err}>{errors.vendorId}</Text> : null}
      {type === 'transfer' ? (
        projects.length ? <ChoiceChips label="To project" value={toProjectId} onChange={setToProjectId} testID="rt-project" options={projects.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }))} />
          : <Text style={styles.muted}>No other open project.</Text>
      ) : null}
      {errors.toProjectId ? <Text style={styles.err}>{errors.toProjectId}</Text> : null}
      {type === 'transfer' && toProjectId ? <SitePicker projectId={toProjectId} value={toSiteId} onChange={setToSiteId} label="To site" testID="rt-to-site" /> : null}
      {type === 'store' && warehouses.length && !simple ? (
        <ChoiceChips label="Suggested store (optional - the purchaser decides)" value={warehouseId} onChange={setWarehouseId} error={errors.warehouseId} testID="rt-warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
      ) : null}
      {type === 'store' ? (
        <ChoiceChips label="Returnable (comes back to site later)?" value={returnable} onChange={setReturnable} testID="rt-returnable" options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes, returnable' }]} />
      ) : null}

      <ItemSearch items={items} exclude={lines.map((l) => l.itemId)} onPick={(i) => setLines((ls) => [...ls, { itemId: i.id, qty: '' }])} testID="rt-search" error={errors.items} />
      <LineList lines={lines} items={shown} errors={lineErrors} testID="rt"
        onQty={(itemId, v) => setLines((ls) => ls.map((l) => (l.itemId === itemId ? { ...l, qty: v } : l)))}
        onRemove={(itemId) => setLines((ls) => ls.filter((l) => l.itemId !== itemId))}
        renderExtra={type === 'transfer' && toProjectId ? (l) => {
          const chosen = toItems.find((t) => t.id === l.extra);
          const from = shown.find((x) => x.id === l.itemId)!;
          return chosen ? (
            <Text style={styles.muted} testID={`rt-to-${from.serialNo}`}>Becomes S.No {chosen.serialNo}. {chosen.description} there · <Text style={styles.link} onPress={() => setLines((ls) => ls.map((x) => (x.itemId === l.itemId ? { ...x, extra: undefined } : x)))}>change</Text></Text>
          ) : (
            <ItemSearch items={toItems} label="Same item in the other project" testID={`rt-to-search-${from.serialNo}`} onPick={(t) => setLines((ls) => ls.map((x) => (x.itemId === l.itemId ? { ...x, extra: t.id } : x)))} />
          );
        } : undefined} />
      <TextField label="Reason" value={reason} onChangeText={setReason} error={errors.reason} placeholder="e.g. extra, wrong model, not needed here" testID="rt-reason" />
      {simple ? <BigButton title={more ? 'Hide more details' : 'Add vehicle or reference no. (optional)'} variant="quiet" onPress={() => setMore((m) => !m)} testID="rt-more" /> : null}
      {type === 'store' && (!simple || more) ? <TextField label="Vehicle no." value={vehicleNo} onChangeText={setVehicleNo} autoCapitalize="characters" testID="rt-vehicle" /> : null}
      {!simple || more ? <TextField label={type === 'store' ? 'Reference no. (optional; the gate pass number is given automatically)' : 'Challan / gate pass no. (optional)'} value={challanNo} onChangeText={setChallanNo} testID="rt-challan" /> : null}
      <AttachmentPicker picked={picked} onPick={setPicked} />
      {error ? <ErrorBanner message={error} testID="rt-error" /> : null}
      {simple ? <BigButton title="Send back" icon="undo" onPress={save} loading={busy} testID="rt-save" />
        : <Button title="Send back" onPress={save} loading={busy} testID="rt-save" style={styles.self} />}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  self: { alignSelf: 'flex-start' },
  ask: { fontSize: 20, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  err: { fontSize: 13, color: colors.danger, marginTop: -spacing.xs },
  link: { color: colors.primary },
});
