import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { formatDate, formatNumber } from '../../../shared/format';
import { CreateNew } from '../../project/components/CreateNew';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { projectApi } from '../../project/api/projectApi';
import { canRecordAtSite } from '../../receiving/canRecord';
import { can, PERMS } from '../../../shared/permissions';
import { materialApi } from '../api/materialApi';
import { RETURN_STATUS_LABEL, RETURN_TONE, RETURN_TYPE_LABEL, type MaterialReturn } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Returns' | 'ProjectReturns'>;

const COLS: Column<MaterialReturn>[] = [
  { key: 'number', label: 'Return', width: 110, render: (r) => r.number, sort: (r) => r.number },
  { key: 'type', label: 'Type', width: 130, render: (r) => RETURN_TYPE_LABEL[r.type], sort: (r) => r.type },
  { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.createdAt), sort: (r) => r.createdAt },
  { key: 'from', label: 'From', width: 200, render: (r) => r.projectName, sort: (r) => r.projectName },
  { key: 'to', label: 'To', width: 180, render: (r) => r.toProject?.name ?? r.vendor?.name ?? 'Store' },
  { key: 'by', label: 'By', width: 130, render: (r) => r.createdBy?.name ?? '—' },
  { key: 'lines', label: 'Items', width: 320, render: (r) => r.lines.map((l) => `${l.serialNo}. ${l.description}: ${formatNumber(l.qty)} ${l.unit}`).join(' · ') },
  { key: 'status', label: 'Status', width: 170, render: (r) => <StatusChip label={RETURN_STATUS_LABEL[r.status]} tone={RETURN_TONE[r.status]} />, sort: (r) => r.status },
];

// Used two ways: all returns (managers/buyers confirm them here) or one project's returns.
export function ReturnsScreen({ navigation, route }: Props) {
  const projectId = route.name === 'ProjectReturns' ? (route.params as { id: string }).id : undefined;
  const { user } = useAuth();
  const [rows, setRows] = useState<MaterialReturn[] | null>(null);
  const [filter, setFilter] = useState(projectId ? 'all' : 'open');
  const [mayAdd, setMayAdd] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setRows(await materialApi.returns(projectId));
      if (projectId) {
        const p = await projectApi.get(projectId);
        setMayAdd(p.status !== 'closed' && (canRecordAtSite(user, p.memberIds) || can(user, PERMS.PURCHASE_MANAGE)));
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [projectId, user]);
  useFocusEffect(useCallback(() => void load(), [load]));

  // Still to finish: one-step returns waiting, and routed store returns before (or short at) receipt (Phase 8).
  const OPEN = ['pending', 'requested', 'routed', 'dispatched', 'discrepancy'];
  const DONE = ['accepted', 'received'];
  const pending = rows?.filter((r) => OPEN.includes(r.status)).length ?? 0;
  const shown = (rows ?? []).filter((r) => filter === 'all' || (filter === 'open' ? OPEN.includes(r.status) : filter === 'accepted' ? DONE.includes(r.status) : r.status === filter));
  return (
    <AppScreen
      title={projectId ? 'Returns & transfers' : 'Returns to confirm'}
      subtitle={projectId ? 'Material sent back to store, to a vendor, or to another site' : 'Confirm when returned material reaches the store, vendor or other site'}
      onBack={() => (projectId ? navigation.navigate('ProjectDetail', { id: projectId }) : navigation.navigate('Dashboard'))}
      testID="returns-screen"
    >
      {mayAdd && projectId ? <Button title="+ Create return" onPress={() => navigation.navigate('NewReturn', { id: projectId })} testID="return-new" style={styles.self} /> : null}
      {!projectId && [PERMS.RECEIVING_RECORD, PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE].some((x) => can(user, x)) ? <CreateNew title="+ Create return" testID="create-return" onGo={({ project }) => navigation.navigate('NewReturn', { id: project.id })} /> : null}
      <ChoiceChips label="Show" value={filter} onChange={setFilter} testID="returns-filter" options={[{ value: 'open', label: `Waiting (${pending})` }, { value: 'accepted', label: 'Confirmed' }, { value: 'rejected', label: 'Rejected' }, { value: 'all', label: 'All' }]} />
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!rows && !error ? <ActivityIndicator /> : null}
      {rows && shown.length === 0 ? <EmptyState title={filter === 'open' ? 'Nothing waiting' : 'No returns'} /> : null}
      {shown.length ? <DataTable exportName="Material returns" columns={COLS} rows={shown} keyOf={(r) => r.id} testID="returns" serial rowTestID={(r) => `return-${r.number}`} onRowPress={(r) => navigation.navigate('ReturnDetail', { id: r.id })} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({ self: { alignSelf: 'flex-start' } });
