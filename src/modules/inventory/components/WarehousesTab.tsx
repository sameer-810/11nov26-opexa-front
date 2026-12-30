import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Text, View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Two } from '../../../shared/ui/page';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { inventoryApi } from '../api/inventoryApi';
import type { Warehouse } from '../types';
import { TickRow } from '../blocks';
import { s, useAction, useData, type RowPage } from '../ui';

const ACTIVE = [{ value: 'yes', label: 'In Use' }, { value: 'no', label: 'Not In Use' }];

// Main stores (Phase 4): add one, or edit its store name, location name, managers, address and whether it is in use.
// Owner, store managers and purchasers with "Create and edit main stores" (the server checks it again).
export function WarehousesTab({ row }: { row: RowPage }) {
  const { data, error, reload } = useData(inventoryApi.warehouses);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  const [adding, setAdding] = useState(false);
  const editing = row.open || (adding ? 'new' : ''); // a store's own page, or a new one written here
  const done = () => { if (row.open) row.hide(); else { setAdding(false); void reload(); } };
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton />;
  // A store being written has the page to itself.
  if (editing) return <View style={s.list} testID="warehouses-tab"><WarehouseForm key={editing} w={data.find((w) => w.id === editing)} onDone={done} onCancel={() => (row.open ? row.hide() : setAdding(false))} /></View>;
  const lookedBy = (w: Warehouse) => (w.managers.length ? w.managers.map((m) => m.name).join(', ') : 'any store person');
  const name = (w: Warehouse) => [w.locationName !== w.name ? w.name : '', w.code, w.isCentral ? 'Central Store' : ''].filter(Boolean).join(', ');
  const columns: Column<Warehouse>[] = [
    { key: 'store', label: 'Store', width: 240, render: (w) => <Two title={w.locationName} sub={name(w)} />, csv: (w) => `${w.locationName}, ${name(w)}`, sort: (w) => w.locationName },
    { key: 'by', label: 'Looked After By', width: 200, render: lookedBy, sort: lookedBy },
    { key: 'address', label: 'Address', width: 220, render: (w) => w.address || '-' },
    { key: 'status', label: 'Status', width: 120, csv: (w) => (w.isActive ? 'In Use' : 'Not In Use'), render: (w) => <StatusChip label={w.isActive ? 'In Use' : 'Not In Use'} tone={w.isActive ? 'success' : 'neutral'} testID={`warehouse-status-${w.code}`} /> },
    { key: 'act', label: '', width: 110, align: 'right', noExport: true, render: (w) => <Button title="Change" variant="outline" onPress={() => row.show(w.id)} testID={`warehouse-edit-${w.code}`} /> },
  ];
  return (
    <View style={s.list} testID="warehouses-tab">
      <Button title="New Main Store" icon="plus" onPress={() => setAdding(true)} testID="warehouse-add" style={s.self} />
      {data.length ? <DataTable columns={columns} rows={data} keyOf={(w) => w.id} rowTestID={(w) => `warehouse-${w.code}`} testID="warehouses" onRowPress={(w) => row.show(w.id)} />
        : <EmptyState title="No Main Store Yet" body="Add the store where the company keeps its material." />}
    </View>
  );
}

function WarehouseForm({ w, onDone, onCancel }: { w?: Warehouse; onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState(w?.name ?? '');
  const [locationName, setLocationName] = useState(w?.locationName ?? '');
  const [code, setCode] = useState(w?.code ?? '');
  const [address, setAddress] = useState(w?.address ?? '');
  const [managers, setManagers] = useState<string[]>(w?.managerIds ?? []);
  const [options, setOptions] = useState<{ id: string; name: string }[]>([]);
  const [active, setActive] = useState(w?.isActive === false ? 'no' : 'yes');
  const { busy, problem, run, setProblem } = useAction(onDone);
  useEffect(() => { inventoryApi.warehouseManagers().then(setOptions).catch(() => setOptions([])); }, []);
  const toggle = (id: string) => setManagers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const save = () => {
    if (name.trim().length < 2) return setProblem('Write the store name');
    if (locationName.trim().length < 2) return setProblem('Write the name people see, like Mumbai Main Store');
    const body = { name: name.trim(), locationName: locationName.trim(), code: code.trim() || undefined, address: address.trim(), managerIds: managers };
    return run('save', () => (w ? inventoryApi.updateWarehouse(w.id, { ...body, isActive: w.isCentral ? undefined : active === 'yes' }) : inventoryApi.createWarehouse({ ...body, address: body.address || undefined })));
  };
  return (
    <View style={s.form} testID="warehouse-form">
      {problem ? <ErrorBanner message={problem} testID="warehouse-problem" /> : null}
      <View style={s.row}>
        <View style={s.cell}><TextField label="Store Name" value={name} onChangeText={setName} maxLength={120} placeholder="Central Store" testID="warehouse-name" /></View>
        <View style={s.cell}><TextField label="Name People See" value={locationName} onChangeText={setLocationName} maxLength={120} placeholder="Mumbai Main Store" testID="warehouse-location" /></View>
      </View>
      <Text style={s.muted}>People choose this name when they receive, give or send material.</Text>
      <View style={s.row}>
        <View style={s.cell}><TextField label="Code" value={code} onChangeText={setCode} maxLength={20} autoCapitalize="characters" placeholder={w ? undefined : 'Made by itself if empty'} testID="warehouse-code" /></View>
        <View style={s.cell}><TextField label="Address (If Any)" value={address} onChangeText={setAddress} maxLength={300} placeholder="Chembur, Mumbai" testID="warehouse-address" /></View>
      </View>
      {options.length ? (
        <View style={s.list}>
          <Text style={s.muted}>Who Looks After It (nobody chosen: any store person)</Text>
          <View style={s.row}>
            {options.map((o) => <TickRow key={o.id} label={o.name} on={managers.includes(o.id)} onPress={() => toggle(o.id)} testID={`warehouse-manager-${o.id}`} />)}
          </View>
        </View>
      ) : null}
      {w && !w.isCentral ? <ChoiceChips label="Status" options={ACTIVE} value={active} onChange={setActive} testID="warehouse-active" /> : null}
      <View style={s.row}>
        <Button title={w ? 'Save' : 'Save Store'} onPress={() => void save()} loading={busy === 'save'} testID="warehouse-save" />
        <Button title="Cancel" variant="outline" onPress={onCancel} />
      </View>
    </View>
  );
}
