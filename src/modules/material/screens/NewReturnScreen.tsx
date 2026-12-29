import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { api, ApiError } from '../../../shared/api/apiClient';
import { formatNumber, parseNumber } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { FromTo, Lines, Panel, QuickLinks, SearchBox, Split, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, QtyBox, StepStrip } from '../../inventory/blocks';
import { receivingApi } from '../../receiving/api/receivingApi';
import { projectApi } from '../../project/api/projectApi';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { AttachmentPicker } from '../../requisition/components/Attachments';
import { materialApi, type TargetItem, type TransferTarget } from '../api/materialApi';
import { useSubmitKey } from '../submitKey';
import { returnSteps } from '../returnSteps';
import type { ReturnType, WarehouseChoice } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'NewReturn'>;
type Item = TargetItem & { available: number };
const FEW = 12;
const WHY = [{ value: 'Work done', label: 'Work Done' }, { value: 'Wrong', label: 'Wrong' }, { value: 'Broken', label: 'Broken' }];

// Everything lying at the project; write how much of each goes back. Nothing is written for what stays.
export function NewReturnScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const nav = useEnterNav();
  const submitKey = useSubmitKey();
  const wide = useWide(768);
  const [items, setItems] = useState<Item[] | null>(null);
  const [project, setProject] = useState('Project');
  const [type, setType] = useState<ReturnType>(route.params.type ?? 'store');
  const [vendors, setVendors] = useState<{ id: string; name: string }[]>([]);
  const [vendorId, setVendorId] = useState('');
  const [projects, setProjects] = useState<TransferTarget[]>([]);
  const [toProjectId, setToProjectId] = useState('');
  const [toItems, setToItems] = useState<TargetItem[]>([]);
  const [same, setSame] = useState<Record<string, string>>({}); // our item -> the item it becomes in the other project
  const [send, setSend] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const [why, setWhy] = useState(WHY[0].value);
  const [note, setNote] = useState('');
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

  useEffect(() => {
    receivingApi.material(id)
      .then((m) => setItems(m.items.filter((r) => r.atSite > 0).map((r) => ({ id: r.workOrderItemId, serialNo: r.serialNo, description: r.description, unit: r.unit, available: r.atSite }))))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load'));
    projectApi.get(id).then((p) => setProject(p.name)).catch(() => undefined);
    api<{ id: string; name: string }[]>('/vendors/names').then(setVendors).catch(() => undefined);
    materialApi.transferTargets().then((ps) => setProjects(ps.filter((p) => p.id !== id))).catch(() => undefined);
    materialApi.warehouses().then((ws) => {
      setWarehouses(ws);
      setWarehouseId((cur) => cur || ws.find((w) => w.isCentral)?.id || ws[0]?.id || '');
    }).catch(() => undefined);
  }, [id]);
  useEffect(() => {
    setToItems([]);
    setSame({});
    if (toProjectId) materialApi.transferTargetItems(toProjectId).then(setToItems).catch(() => undefined);
  }, [toProjectId]);

  const back = () => navigation.navigate('ProjectReturns', { id });
  if (!items) return <AppScreen title="Return To Main Store" onBack={back}>{error ? <ErrorBanner message={error} /> : <ActivityIndicator />}</AppScreen>;

  const chosen = items.filter((i) => (parseNumber(send[i.id] ?? '') ?? 0) !== 0);
  const save = async () => {
    setError('');
    const e: Record<string, string> = {};
    const le: Record<string, string> = {};
    if (type === 'vendor' && !vendorId) e.vendorId = 'Choose the supplier';
    if (type === 'transfer' && !toProjectId) e.toProjectId = 'Choose the project';
    for (const i of chosen) {
      const n = parseNumber(send[i.id]) ?? 0;
      if (n < 0) le[i.id] = 'Enter the quantity';
      else if (n > i.available) le[i.id] = `Only ${formatNumber(i.available)} ${i.unit} at site`;
      else if (type === 'transfer' && !same[i.id]) le[i.id] = 'Choose the matching item in the other project';
    }
    setErrors(e);
    setLineErrors(le);
    if (!chosen.length) return setError('Write how much of at least one item goes back');
    if (Object.keys(e).length || Object.keys(le).length) return setError('Please check the marked places');
    setBusy(true);
    try {
      const body = {
        type, reason: [why, note.trim()].filter(Boolean).join(', '), challanNo: challanNo.trim() || undefined,
        lines: chosen.map((i) => ({ workOrderItemId: i.id, qty: parseNumber(send[i.id]) ?? 0, ...(type === 'transfer' ? { toWorkOrderItemId: same[i.id] } : {}) })),
        ...(type === 'vendor' ? { vendorId } : {}), ...(type === 'transfer' ? { toProjectId } : {}),
        ...(type === 'store' ? { warehouseId: warehouseId || undefined, returnable: returnable === 'yes', vehicleNo: vehicleNo.trim() || undefined } : {}),
      };
      const r = await materialApi.createReturn(id, body, submitKey.keyFor(body));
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

  const t = q.trim().toLowerCase();
  const found = items.filter((i) => !t || i.serialNo.toLowerCase() === t || i.description.toLowerCase().includes(t));
  // What is already being sent always stays in view.
  const shown = all || t ? found : found.filter((i, n) => n < FEW || chosen.includes(i));
  const box = (i: Item) => <QtyBox {...nav.cell(shown.indexOf(i), 0)} label={`Send now, ${i.description}, in ${i.unit}`} value={send[i.id] ?? ''} placeholder="0" onChangeText={(v) => setSend((s) => ({ ...s, [i.id]: v }))} bad={chosen.includes(i)} testID={`rt-qty-${i.serialNo}`} />;
  const problem = (i: Item) => (lineErrors[i.id] ? <Text style={b.bad}>{lineErrors[i.id]}</Text> : null);
  const columns: Column<Item>[] = [
    { key: 'item', label: 'What Is Going Back', width: 300, render: (i) => <View><Text style={b.text}>{i.serialNo} {i.description}</Text>{problem(i)}</View> },
    { key: 'type', label: 'Type', width: 100, render: () => 'Material' },
    { key: 'here', label: 'In Project Store', width: 130, align: 'right', render: (i) => `${formatNumber(i.available)} ${i.unit}` },
    { key: 'send', label: 'Send Now', width: 110, align: 'right', render: box },
  ];
  const to = type === 'store' ? 'Main Store' : type === 'vendor' ? vendors.find((v) => v.id === vendorId)?.name ?? 'Supplier' : projects.find((p) => p.id === toProjectId)?.name ?? 'Another Project';

  return (
    <ActionPage title={type === 'store' ? 'Return To Main Store' : type === 'vendor' ? 'Return To Supplier' : 'Send To Another Project'} onBack={back} testID="new-return-screen" actions={[
      ...(wide ? [{ title: 'Cancel', onPress: back, testID: 'rt-cancel' }] : []), { title: 'Make Return Challan', onPress: () => void save(), loading: busy, primary: true, testID: 'rt-save' },
    ]}>
      {error ? <ErrorBanner message={error} testID="rt-error" /> : null}
      <FromTo from={`${project} ${wide ? 'Project Store' : 'Store'}`} to={to} text={type === 'store' ? 'Mark what you are sending. The main store will count the same list.' : 'Mark what you are sending. It leaves this project store when you save.'} />
      {type === 'store' && wide ? <StepStrip steps={returnSteps(1)} /> : null}
      <Split
        main={(
          <>
            {items.length > 8 ? <SearchBox label="Search an item" value={q} onChange={setQ} placeholder="Number or name" testID="rt-search" /> : null}
            <DataTable testID="rt-items" columns={columns} rows={shown} keyOf={(i) => i.id} rowTestID={(i) => `rt-line-${i.serialNo}`} empty={t ? 'No item with this name.' : 'Nothing is lying at this project now.'}
              phoneRow={(i) => ({ title: i.description, sub: `Material, ${formatNumber(i.available)} ${i.unit} in store`, right: box(i), extra: problem(i) })} />
            {shown.length < found.length ? <Button title={`See All ${found.length} Lines`} variant="ghost" onPress={() => setAll(true)} style={b.self} testID="rt-all" /> : null}
            {type === 'transfer' && toProjectId && chosen.length ? (
              <Panel title="Same Item In The Other Project">
                {chosen.map((i) => <SelectField key={i.id} label={i.description} value={same[i.id] ?? ''} onChange={(v) => setSame((s) => ({ ...s, [i.id]: v }))} options={toItems.map((x) => ({ value: x.id, label: `${x.serialNo} ${x.description}`, hint: x.unit }))} placeholder="Choose the item" testID={`rt-to-${i.serialNo}`} />)}
              </Panel>
            ) : null}
            {type === 'store' ? <QuickLinks label="Tools" items={[{ label: 'Return Tools Too', onPress: () => navigation.navigate('ProjectTools', { projectId: id }), testID: 'rt-tools' }]} /> : null}
          </>
        )}
        side={(
          <Panel title="Return Challan">
            <ChoiceChips label="Going To" value={type} onChange={(v) => setType(v as ReturnType)} testID="rt-type" options={[{ value: 'store', label: 'Main Store' }, { value: 'vendor', label: 'Supplier' }, { value: 'transfer', label: 'Another Project' }]} />
            {type === 'vendor' ? <SelectField label="Supplier" value={vendorId} onChange={setVendorId} options={vendors.map((v) => ({ value: v.id, label: v.name }))} placeholder={vendors.length ? 'Choose the supplier' : 'No suppliers yet'} testID="rt-vendor" /> : null}
            {errors.vendorId ? <Text style={b.bad}>{errors.vendorId}</Text> : null}
            {type === 'transfer' ? <SelectField label="Project" value={toProjectId} onChange={setToProjectId} options={projects.map((p) => ({ value: p.id, label: p.name }))} placeholder={projects.length ? 'Choose the project' : 'No other open project'} testID="rt-project" /> : null}
            {errors.toProjectId ? <Text style={b.bad}>{errors.toProjectId}</Text> : null}
            <TextField label="Collected By" value={user?.name ?? ''} editable={false} />
            <ChoiceChips label="Why" value={why} onChange={setWhy} options={WHY} testID="rt-why" />
            <TextField label="Note" value={note} onChangeText={setNote} placeholder="Optional" testID="rt-reason" />
            {type === 'store' ? (
              <>
                <TextField label="Vehicle Number" value={vehicleNo} onChangeText={setVehicleNo} placeholder="Optional" autoCapitalize="characters" testID="rt-vehicle" />
                {warehouses.length > 1 ? <SelectField label="Main Store" value={warehouseId} onChange={setWarehouseId} options={warehouses.map((w) => ({ value: w.id, label: w.name }))} testID="rt-warehouse" /> : null}
                <ChoiceChips label="Comes Back To Site Later" value={returnable} onChange={setReturnable} testID="rt-returnable" options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]} />
              </>
            ) : null}
            <TextField label="Reference Number" value={challanNo} onChangeText={setChallanNo} placeholder="Optional" testID="rt-challan" />
            <AttachmentPicker picked={picked} onPick={setPicked} />
            <Lines items={[{ label: 'Lines on challan', value: String(chosen.length), testID: 'rt-count' }]} />
          </Panel>
        )}
      />
    </ActionPage>
  );
}
