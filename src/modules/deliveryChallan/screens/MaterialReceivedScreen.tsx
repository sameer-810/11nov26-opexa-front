import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { api, ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { formatNumber, parseNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { TextField } from '../../../shared/ui/TextField';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { Dialog } from '../../../shared/ui/Dialog';
import { Icon } from '../../../shared/ui/Icon';
import { FormGrid, Lines, Panel, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { downloadCsv, printGrid } from '../../../shared/tableExport';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { can, PERMS } from '../../../shared/permissions';
import { colors, radius } from '../../../shared/designSystem';
import { requisitionApi, type PickedFile } from '../../requisition/api/requisitionApi';
import { AttachmentPicker, pickAttachment } from '../../requisition/components/Attachments';
import { CloseRequest } from '../../requisition/components/CloseRequest';
import { issueGrid } from '../../requisition/components/IssueSheet';
import { emptyEntry, LotSheet, type LotEntry } from '../../requisition/components/LotSheet';
import type { IssueSheet, Requisition, RequisitionLine } from '../../requisition/types';
import { challanApi } from '../api/challanApi';
import { CHALLAN_TYPES } from '../types';
import { useIsSimple } from '../../../shared/uiMode';
import { BigButton, QtyStepper } from '../../../shared/ui/simple';

type Props = NativeStackScreenProps<RootStackParamList, 'MaterialReceived'>;
type Vendor = { id: string; name: string };

const receivable = (l: RequisitionLine) => l.receivable ?? Math.max(0, (l.qtyApproved ?? l.qtyRequested) - (l.received ?? 0));

// "Material received" on an approved MR: how much came of each item as the next lot, the delivery details, a last look,
// then the challan is made (Q7).
export function MaterialReceivedScreen({ navigation, route }: Props) {
  const { requisitionId } = route.params;
  const { user } = useAuth();
  const simple = useIsSimple();
  const wide = useWide(700);
  const [details, setDetails] = useState(false);
  const [req, setReq] = useState<Requisition | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [sheet, setSheet] = useState<IssueSheet | null>(null);
  const [held, setHeld] = useState(0); // challans waiting for confirmation: lots already, not in stock yet
  const [entries, setEntries] = useState<Record<string, LotEntry>>({});
  const [closing, setClosing] = useState(false);
  const [vendorId, setVendorId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [vendorChallanNo, setVendorChallanNo] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [receivedByName, setReceivedByName] = useState(user?.name ?? '');
  const [remarks, setRemarks] = useState('');
  const [challanType, setChallanType] = useState('normal');
  const of = (id: string) => entries[id] ?? emptyEntry;
  const setQty = (id: string, qty: string) => setEntries((all) => ({ ...all, [id]: { ...(all[id] ?? emptyEntry), qty } }));
  const rejectedQty = (id: string) => parseNumber(of(id).bad) ?? 0;
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    requisitionApi.get(requisitionId).then(setReq).catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the request'));
    // Earlier lots are for reading only: without them the page still works.
    requisitionApi.issues(requisitionId).then((x) => setSheet(x?.lines ? x : null)).catch(() => undefined);
    challanApi.list({ requisitionId }).then((all) => setHeld(all.filter((c) => c.status === 'pending_confirmation').length)).catch(() => undefined);
    api<Vendor[]>('/vendors/names').then(setVendors).catch(() => undefined);
  }, [requisitionId]);

  const back = () => navigation.navigate('RequisitionDetail', { id: requisitionId });
  if (!req) return <AppScreen title="Material Received" onBack={back}>{error ? <ErrorBanner message={error} /> : <ActivityIndicator />}</AppScreen>;

  const lines = req.lines.filter((l) => l.status !== 'rejected');
  const entered = lines.map((l) => ({ l, q: parseNumber(of(l.id).qty) ?? 0, r: rejectedQty(l.id) })).filter((x) => x.q > 0 || x.r > 0);

  const check = () => {
    setError('');
    const le: Record<string, string> = {};
    for (const l of lines) {
      const raw = of(l.id).qty.trim();
      const q = raw ? parseNumber(raw) : 0;
      if (q === null || q < 0) le[l.id] = 'Write a quantity, 0 if nothing came';
      else if (q > receivable(l) + 1e-9) le[l.id] = `Only ${formatNumber(receivable(l))} ${l.unit} pending`;
      else if (rejectedQty(l.id) > 0 && of(l.id).reason.trim().length < 3) le[l.id] = 'Write why it was not taken';
    }
    setLineErrors(le);
    if (Object.keys(le).length) return setError('Correct the quantities marked in red');
    if (!entered.length) return setError('Write how much came for at least one item');
    setConfirming(true);
  };

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const vendor = vendors.find((v) => v.id === vendorId);
      const dc = await challanApi.create({
        requisitionId,
        lines: entered.map((x) => ({ lineId: x.l.id, qty: x.q, ...(x.r > 0 ? { rejectedQty: x.r, rejectReason: of(x.l.id).reason.trim() } : {}) })),
        ...(challanType === 'returnable' ? { challanType: 'returnable' as const } : {}),
        ...(vendor ? { vendorId: vendor.id } : {}),
        supplierName: supplierName.trim() || vendor?.name || undefined,
        vendorChallanNo: vendorChallanNo.trim() || undefined,
        vehicleNo: vehicleNo.trim() || undefined,
        receivedByName: receivedByName.trim() || undefined,
        remarks: remarks.trim() || undefined,
      });
      let failed = 0;
      for (const p of picked) await challanApi.addAttachment(dc.id, p).catch(() => { failed += 1; });
      navigation.replace('ChallanDetail', { id: dc.id, justCreated: true, ...(failed ? { attachFailed: failed } : {}) });
    } catch (e) {
      if (e instanceof ApiError) {
        setLineErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
        setError(e.message);
        setConfirming(false);
      } else setError('Something went wrong');
      setBusy(false);
    }
  };

  const lotNo = (sheet?.lots.length ?? 0) + held + 1;
  const mayClose = !req.closedAt && req.status === 'open' && (req.raisedBy.id === user?.id || [PERMS.PROJECT_MANAGE, PERMS.STORE_MANAGE, PERMS.PURCHASE_MANAGE].some((p) => can(user, p)));
  if (closing) return <CloseRequest req={req} page={(p) => <AppScreen {...p} testID="material-received-screen">{p.children}</AppScreen>} onKeep={() => setClosing(false)} onClosed={back} />;

  // Nothing pending on any item: no entry form, nothing to create.
  if (lines.every((l) => (l.pending ?? receivable(l)) <= 1e-9)) {
    const done: Column<RequisitionLine>[] = [
      { key: 'item', label: 'Item', width: 220, render: (l) => l.description },
      { key: 'asked', label: 'Asked', width: 100, align: 'right', render: (l) => `${formatNumber(l.qtyApproved ?? l.qtyRequested)} ${l.unit}` },
      { key: 'came', label: 'Received', width: 100, align: 'right', render: (l) => `${formatNumber(l.received ?? 0)} ${l.unit}` },
    ];
    return (
      <AppScreen title={req.number} help="Nothing more has to come on this request." onBack={back} right={<Button title="Save Lot" onPress={() => undefined} disabled testID="mr-recv-create" />} testID="material-received-screen">
        <Panel>
          <Text style={styles.b} testID="mr-recv-all-done">Everything on this request has been received.</Text>
          <DataTable testID="mr-recv-lines" serial compactBelow={0} columns={done} rows={lines} keyOf={(l) => l.id} rowTestID={(l) => `mr-recv-line-${l.serialNo}`} />
        </Panel>
      </AppScreen>
    );
  }
  const save = simple ? 'Save' : `Save Delivery ${lotNo}`;
  const confirmColumns: Column<(typeof entered)[number]>[] = [
    { key: 'item', label: 'Item', width: 200, render: ({ l }) => l.description },
    { key: 'came', label: 'Came', width: 100, align: 'right', render: ({ l, q }) => `${formatNumber(q)} ${l.unit}` },
    { key: 'left', label: 'Still To Come After', width: 130, align: 'right', render: ({ l, q }) => `${formatNumber(Math.max(0, receivable(l) - q))} ${l.unit}` },
    { key: 'rejected', label: 'Not Taken', width: 100, align: 'right', hidden: !entered.some((x) => x.r > 0), render: ({ l, r }) => (r > 0 ? `${formatNumber(r)} ${l.unit}` : '') },
  ];
  const facts = [supplierName || vendors.find((v) => v.id === vendorId)?.name, vendorChallanNo && `supplier challan ${vendorChallanNo}`, vehicleNo && `vehicle ${vehicleNo}`, picked.length ? `${picked.length} file${picked.length === 1 ? '' : 's'}` : null].filter(Boolean).join(', ');
  const lastLook = confirming ? (
    <Dialog title={simple ? 'Check And Save' : `Check Delivery ${lotNo}`} help="The store or the project manager checks it. Stock is added only after they confirm." onClose={() => setConfirming(false)} testID="material-received-confirm"
      footer={<><Button title="Change" variant="outline" onPress={() => setConfirming(false)} disabled={busy} /><Button title={save} icon="check" onPress={create} loading={busy} testID="mr-recv-create" /></>}>
      {error ? <ErrorBanner message={error} testID="mr-recv-error" /> : null}
      <DataTable testID="mr-confirm-lines" serial compactBelow={0} columns={confirmColumns} rows={entered} keyOf={(x) => x.l.id} rowTestID={(x) => `mr-confirm-${x.l.serialNo}`} />
      {facts ? <Text style={styles.muted}>{facts}</Text> : null}
    </Dialog>
  ) : null;

  const deliveryDetails = (
    <>
      <TextField label="Supplier Challan" value={vendorChallanNo} onChangeText={setVendorChallanNo} placeholder="SC-2241" testID="mr-recv-vendor-challan" />
      <TextField label="Vehicle Number" value={vehicleNo} onChangeText={setVehicleNo} autoCapitalize="characters" testID="mr-recv-vehicle" />
      {vendors.length ? <SelectField label="Supplier" value={vendorId} onChange={setVendorId} placeholder="Choose the supplier" options={[{ value: '', label: 'Not in the list' }, ...vendors.map((v) => ({ value: v.id, label: v.name }))]} testID="mr-recv-vendor" /> : null}
      {vendorId ? null : <TextField label="Supplier Name" value={supplierName} onChangeText={setSupplierName} placeholder="Our own store, or a supplier" testID="mr-recv-supplier" />}
      <TextField label="Received By" value={receivedByName} onChangeText={setReceivedByName} testID="mr-recv-received-by" />
      <TextField label="Remarks" value={remarks} onChangeText={setRemarks} testID="mr-recv-remarks" />
    </>
  );

  // Simple Mode: how much came of each item, with "All came" for the usual case; delivery details are optional.
  if (simple) {
    const columns: Column<RequisitionLine>[] = [
      { key: 'item', label: 'Item', width: 200, render: (l) => (
        <View>
          <Text style={styles.b}>{l.description}</Text>
          {(l.awaitingConfirmation ?? 0) > 0 ? <Text style={styles.muted}>{formatNumber(l.awaitingConfirmation ?? 0)} {l.unit} already recorded, waiting for confirmation.</Text> : null}
        </View>
      ) },
      { key: 'left', label: 'Still To Come', width: 110, align: 'right', render: (l) => `${formatNumber(receivable(l))} ${l.unit}` },
      { key: 'came', label: 'Came Today', width: 300, render: (l) => (
        <View>
          {receivable(l) > 0 ? <QtyStepper value={of(l.id).qty} onChange={(v) => setQty(l.id, v)} unit={l.unit} testID={`mr-recv-qty-${l.serialNo}`} /> : <Text style={styles.muted}>Nothing more to receive here</Text>}
          {lineErrors[l.id] ? <Text style={styles.err}>{lineErrors[l.id]}</Text> : null}
        </View>
      ) },
      { key: 'all', label: '', width: 180, noExport: true, render: (l) => (receivable(l) > 0 ? <BigButton title={`All ${formatNumber(receivable(l))} Came`} variant="secondary" onPress={() => setQty(l.id, String(receivable(l)))} testID={`mr-recv-all-${l.serialNo}`} /> : null) },
    ];
    return (
      <AppScreen title={`${req.number}, Delivery ${lotNo}`} help="Write how much came today." onBack={back} footer={<Button title="Next" onPress={check} style={styles.flex} testID="mr-recv-ok" />} testID="material-received-screen">
        <Text style={styles.head}>How much came today?</Text>
        <DataTable testID="mr-recv-lines" serial compactBelow={0} columns={columns} rows={lines} keyOf={(l) => l.id} rowTestID={(l) => `mr-recv-line-${l.serialNo}`} />
        <BigButton title={details ? 'Hide Delivery Details' : 'Add Supplier, Vehicle Or Note'} variant="quiet" onPress={() => setDetails((d) => !d)} testID="mr-recv-more" />
        {details ? deliveryDetails : null}
        <AttachmentPicker picked={picked} onPick={setPicked} />
        {error && !confirming ? <ErrorBanner message={error} testID="mr-recv-error" /> : null}
        {lastLook}
      </AppScreen>
    );
  }

  const grow = wide ? undefined : styles.flex;
  const main = (
    <>
      {mayClose ? <Button title="Close MR" variant="outline" onPress={() => setClosing(true)} style={grow} testID="mr-recv-close" /> : null}
      <Button title={save} icon="check" onPress={check} style={grow} testID="mr-recv-ok" />
    </>
  );
  const photo = async () => { const f = await pickAttachment(); if (f) setPicked((all) => [...all, f]); };
  const openAfter = lines.filter((l) => (l.pending ?? 0) - (parseNumber(of(l.id).qty) ?? 0) > 1e-9).length;
  return (
    <AppScreen title={wide ? req.number : `${req.number}, Delivery ${lotNo}`} help={wide ? 'Write how much came today as a new delivery. The request stays open until everything comes.' : 'Write how much came today.'} onBack={back} testID="material-received-screen"
      right={wide ? <>{sheet ? <><Button title="Excel" icon="download" variant="outline" onPress={() => { downloadCsv(`${req.number}.csv`, issueGrid(sheet)); }} testID="mr-recv-excel" /><Button title="PDF" icon="download" variant="outline" onPress={() => { printGrid(issueGrid(sheet)); }} testID="mr-recv-pdf" /></> : null}{main}</> : undefined}
      footer={wide ? undefined : main}>
      {error && !confirming ? <ErrorBanner message={error} testID="mr-recv-error" /> : null}
      <LotSheet req={req} lines={lines} lots={sheet?.lots ?? []} lotNo={lotNo} came={(id, lot) => sheet?.lines.find((l) => l.lineId === id)?.lots[lot - 1] ?? 0} most={receivable} value={entries} onChange={(id, v) => setEntries((all) => ({ ...all, [id]: v }))} errors={lineErrors} />
      {wide ? null : (
        <Pressable onPress={() => void photo()} accessibilityRole="button" style={styles.photo} testID="mr-recv-photo"><Icon name="camera" size={26} color={colors.text} /><Text style={styles.b}>{picked.length ? `${picked.length} File${picked.length === 1 ? '' : 's'} Added` : 'Photo Of The Challan'}</Text></Pressable>
      )}
      <View style={[styles.three, wide && styles.across]}>
        <Panel title={`Delivery ${lotNo}`} style={wide ? styles.wideCard : undefined}>
          <FormGrid>{deliveryDetails}</FormGrid>
          <ChoiceChips label="Challan Type" options={CHALLAN_TYPES} value={challanType} onChange={setChallanType} testID="mr-recv-type" />
          {wide || picked.length ? <AttachmentPicker picked={picked} onPick={setPicked} /> : null}
        </Panel>
        <Panel title="When You Save" style={wide ? styles.flex : undefined}>
          <Lines items={[{ label: 'Challan made', value: 'New number' }, { label: 'Added to', value: 'Project Store' }, { label: 'Request still open', value: openAfter ? `${openAfter} Item${openAfter === 1 ? '' : 's'}` : 'No' }]} />
          <Text style={styles.muted}>The store or the project manager confirms the challan. The stock is added then.</Text>
          {req.deliveryAddress ? <Text style={styles.muted}>Deliver to: {req.deliveryAddress}</Text> : null}
        </Panel>
        <Panel title={`When Does ${req.number} Close`} style={wide ? styles.flex : undefined}>
          <Text style={styles.text}>{req.number} stays open until everything comes. If something will not come, press Close MR. Until then you can keep adding lots.</Text>
        </Panel>
      </View>
      {lastLook}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  three: { gap: 12 },
  across: { flexDirection: 'row', alignItems: 'flex-start' },
  wideCard: { flex: 1.5 },
  photo: { alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 104, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong, borderRadius: radius.lg, backgroundColor: colors.surface },
  head: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  err: { fontSize: 14, lineHeight: 19, color: colors.danger },
});
