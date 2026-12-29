import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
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
import { s, useAction, useData } from '../ui';

const ACTIVE = [{ value: 'yes', label: 'In Use' }, { value: 'no', label: 'Not In Use' }];

// Main stores (Phase 4): add one, or edit its store name, location name, managers, address and whether it is in use.
// Owner, store managers and purchasers with "Create and edit main stores" (the server checks it again).
export function WarehousesTab() {
  const { data, error, reload } = useData(inventoryApi.warehouses);
  const [editing, setEditing] = useState(''); // '' none, 'new', or a store id
  const done = () => { setEditing(''); void reload(); };
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton />;
  return (
    <View style={s.list} testID="warehouses-tab">
      {editing === 'new' ? <WarehouseForm onDone={done} onCancel={() => setEditing('')} /> : <Button title="New Main Store" icon="plus" onPress={() => setEditing('new')} testID="warehouse-add" style={s.self} />}
      {data.length || editing ? null : <EmptyState title="No Main Store Yet" body="Add the store where the company keeps its material." />}
      {data.map((w) => (
        <View key={w.id} style={s.card} testID={`warehouse-${w.code}`}>
          <View style={s.row}>
            <Text style={s.title}>{w.locationName}</Text>
            {w.locationName !== w.name ? <Text style={s.muted}>{w.name}</Text> : null}
            <Text style={s.muted}>{w.code}</Text>
            {w.isCentral ? <StatusChip label="Central Store" tone="info" /> : null}
            <StatusChip label={w.isActive ? 'In Use' : 'Not In Use'} tone={w.isActive ? 'success' : 'neutral'} testID={`warehouse-status-${w.code}`} />
          </View>
          <Text style={s.muted}>Looked after by {w.managers.length ? w.managers.map((m) => m.name).join(', ') : 'any store person'}</Text>
          {w.address ? <Text style={s.muted}>{w.address}</Text> : null}
          {editing === w.id ? <WarehouseForm w={w} onDone={done} onCancel={() => setEditing('')} /> : <Button title="Change" variant="outline" onPress={() => setEditing(w.id)} testID={`warehouse-edit-${w.code}`} style={s.self} />}
        </View>
      ))}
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
