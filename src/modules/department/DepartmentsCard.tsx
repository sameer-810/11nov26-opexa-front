import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../shared/api/apiClient';
import { Button } from '../../shared/ui/Button';
import { TextField } from '../../shared/ui/TextField';
import { StatusChip } from '../../shared/ui/StatusChip';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Panel } from '../../shared/ui/page';
import { colors } from '../../shared/designSystem';
import { departmentApi, type Department } from './departmentApi';

// Department master (Q9): add departments and switch them off or on. Never deleted, so old records stay readable.
// title: empty inside a window that already says Departments.
export function DepartmentsCard({ title = 'Departments' }: { title?: string }) {
  const [items, setItems] = useState<Department[] | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setItems(await departmentApi.list(true)); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load departments'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError(''); setBusy(true);
    try { await fn(); await load(); } catch (e) { setError(e instanceof ApiError ? e.message : 'Try again'); } finally { setBusy(false); }
  };
  const add = () => (name.trim().length < 2 ? setError('Enter a department name') : run(async () => { await departmentApi.create({ name: name.trim() }); setName(''); }));

  return (
    <Panel title={title} testID="departments-card">
      {items?.length === 0 ? <Text style={styles.none}>Departments will show here. Type a name below and press Add.</Text> : null}
      {items?.map((d) => (
        <View key={d.id} style={styles.row} testID={`department-${d.code}`}>
          <Text style={styles.name}>{d.name}</Text>
          <StatusChip label={d.isActive ? 'On' : 'Off'} tone={d.isActive ? 'success' : 'neutral'} />
          <Button title={d.isActive ? 'Switch Off' : 'Switch On'} variant="outline" onPress={() => run(() => departmentApi.update(d.id, { isActive: !d.isActive }))} testID={`department-toggle-${d.code}`} />
        </View>
      ))}
      <View style={styles.add}>
        <View style={styles.flex}><TextField label="New Department" value={name} onChangeText={setName} maxLength={80} testID="department-name" /></View>
        <Button title="Add" icon="plus" variant="outline" onPress={add} loading={busy} testID="department-add" />
      </View>
      {error ? <ErrorBanner message={error} testID="department-error" /> : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  add: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  none: { fontSize: 15, color: colors.textMuted },
  name: { flex: 1, fontSize: 15.5, fontWeight: '600', color: colors.text },
});
