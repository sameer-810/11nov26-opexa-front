import { useCallback, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useMorePages } from '../../../shared/api/pages';
import { formatDate, formatNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Board, BoardCard, Panel, Two, useWide } from '../../../shared/ui/page';
import { OlderRows } from '../../../shared/ui/OlderRows';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { ActionPage, b, StepStrip, type Act } from '../../inventory/blocks';
import { PickProject } from '../../inventory/components/PickProject';
import { useData } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';
import { canRecordAtSite } from '../../receiving/canRecord';
import { materialApi } from '../api/materialApi';
import { returnSteps } from '../returnSteps';
import { RETURN_STATUS_LABEL, type MaterialReturn } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Returns' | 'ProjectReturns'>;
type Place = 'asked' | 'coming' | 'supplier' | 'done';
const COLUMNS: { key: Place; title: string; note: string }[] = [
  { key: 'asked', title: 'Return Asked', note: 'The site wants to give back. No challan yet' },
  { key: 'coming', title: 'Coming To Main Store', note: 'Left the project store with a return challan' },
  { key: 'supplier', title: 'Going Back To Supplier', note: 'Wrong or broken items the supplier must take back' },
  { key: 'done', title: 'Return Finished', note: 'Counted, matched and added to the stock' },
];
const FEW = 5;

const placeOf = (r: MaterialReturn): Place => {
  if (['accepted', 'received', 'rejected'].includes(r.status)) return 'done';
  if (r.type === 'vendor') return 'supplier';
  return ['requested', 'routed'].includes(r.status) ? 'asked' : 'coming';
};
const goingTo = (r: MaterialReturn) => (r.type === 'vendor' ? `To ${r.vendor?.name ?? 'the supplier'}` : r.type === 'transfer' ? `To ${r.toProject?.name ?? 'another project'}` : '');

// Material going back: all projects together, or one project's own returns.
export function ReturnsScreen({ navigation, route }: Props) {
  const projectId = route.name === 'ProjectReturns' ? (route.params as { id: string }).id : undefined;
  const { user } = useAuth();
  const wide = useWide(768);
  const [picking, setPicking] = useState(false);
  const [all, setAll] = useState(false);
  const [list, setList] = useState(false);
  const [pages, more] = useMorePages(projectId);
  const fetcher = useCallback(async () => {
    const [returns, project] = await Promise.all([materialApi.returnPages(projectId, pages), projectId ? projectApi.get(projectId) : null]);
    return { returns, mayAdd: project ? project.status !== 'closed' && (canRecordAtSite(user, project.memberIds) || can(user, PERMS.PURCHASE_MANAGE)) : [PERMS.RECEIVING_RECORD, PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE].some((x) => can(user, x)) };
  }, [projectId, pages, user]);
  const { data, error, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));

  const open = (r: MaterialReturn) => navigation.navigate('ReturnDetail', { id: r.id });
  // The one thing this person can do next with a return.
  const next = (r: MaterialReturn): { action: string; primary?: boolean } => {
    const store = can(user, PERMS.STORE_MANAGE);
    const sender = store || can(user, PERMS.RECEIVING_RECORD) || can(user, PERMS.PROJECT_MANAGE);
    if (r.status === 'requested' && can(user, PERMS.PURCHASE_MANAGE)) return { action: 'Choose Main Store', primary: true };
    if (r.status === 'routed' && sender) return { action: 'Make Challan', primary: true };
    if (r.type === 'store' && ['dispatched', 'pending'].includes(r.status) && (store || user?.role === 'owner') && !(r.flow === 'issue' && r.createdBy?.id === user?.id)) return { action: 'Count It', primary: true };
    return { action: 'Open' };
  };
  const card = (r: MaterialReturn) => {
    const place = placeOf(r);
    const sent = r.dispatchedAt ?? (r.flow === 'routed' ? null : r.createdAt);
    const matched = ['accepted', 'received'].includes(r.status) && !r.lines.some((l) => (l.qtyReceived ?? l.qty) < (l.qtyDispatched ?? l.qty));
    const detail = r.lines.slice(0, 3).map((l) => `${l.description}, ${formatNumber(l.qtyDispatched ?? l.qty)} ${l.unit}`);
    if (r.lines.length > 3) detail.push(`${r.lines.length - 3} more`);
    const title = `${sent ? 'Challan' : 'Return'} ${r.number}`;
    if (place === 'done') {
      return (
        <Pressable key={r.id} onPress={() => open(r)} accessibilityRole="link" accessibilityLabel={title} testID={`return-${r.number}-open`}>
          <Panel testID={`return-${r.number}`}>
            <Two title={title} sub={formatDate(r.receivedAt ?? r.decidedAt ?? r.createdAt)} />
            {projectId ? null : <Text style={b.text}>{r.projectName}</Text>}
            {detail.map((d) => <Text key={d} style={b.text}>{d}</Text>)}
            <StatusChip label={r.status === 'rejected' ? 'Rejected' : matched ? 'Quantity Matched' : 'Came Short'} tone={r.status === 'rejected' ? 'neutral' : matched ? 'success' : 'warning'} />
          </Panel>
        </Pressable>
      );
    }
    return (
      <BoardCard key={r.id} title={title} line={projectId ? goingTo(r) || undefined : r.projectName ?? undefined} testID={`return-${r.number}`} onPress={() => open(r)} detail={detail} {...next(r)} onAction={() => open(r)} bad={r.status === 'discrepancy' ? 'Quantity does not match' : undefined}
        sub={place === 'asked' ? `${r.createdBy?.name ?? 'Site'}, ${formatDate(r.createdAt)}` : [projectId ? '' : goingTo(r), `Left ${formatDate(sent ?? r.createdAt)}`].filter(Boolean).join(', ')} />
    );
  };
  const title = (r: MaterialReturn) => `${r.dispatchedAt ?? (r.flow === 'routed' ? null : r.createdAt) ? 'Challan' : 'Return'} ${r.number}`;
  const material = (r: MaterialReturn) => r.lines.map((l) => `${l.description}, ${formatNumber(l.qtyDispatched ?? l.qty)} ${l.unit}`).join('; ');
  const cols: Column<MaterialReturn>[] = [
    { key: 'no', label: 'Return', width: 150, render: title, sort: (r) => r.number, search: (r) => r.number },
    ...(projectId ? [] : [{ key: 'project', label: 'Project', width: 170, render: (r: MaterialReturn) => r.projectName ?? '', sort: (r: MaterialReturn) => r.projectName, search: (r: MaterialReturn) => r.projectName }]),
    { key: 'to', label: 'Going To', width: 160, render: (r) => goingTo(r) || 'Main Store' },
    { key: 'items', label: 'Material', width: 300, render: material },
    { key: 'date', label: 'Date', width: 110, render: (r) => formatDate(r.createdAt), sort: (r) => r.createdAt },
    { key: 'status', label: 'Status', width: 160, render: (r) => RETURN_STATUS_LABEL[r.status], sort: (r) => RETURN_STATUS_LABEL[r.status] },
    { key: 'act', label: '', width: 170, align: 'right', noExport: true, render: (r) => <Button title={next(r).action} variant={next(r).primary ? 'primary' : 'outline'} onPress={() => open(r)} testID={`return-${r.number}-action`} /> },
  ];
  const actions: Act[] = data?.mayAdd ? [{ title: 'Return Material', icon: 'undo', onPress: () => (projectId ? navigation.navigate('NewReturn', { id: projectId }) : setPicking(true)), testID: projectId ? 'return-new' : 'create-return' }] : [];

  return (
    <ActionPage title="Returns" actions={actions} onBack={() => (projectId ? navigation.navigate('ProjectDetail', { id: projectId }) : navigation.navigate('Dashboard'))} testID="returns-screen">
      {wide && !list ? <StepStrip steps={returnSteps()} /> : null}
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <Skeleton kind="board" /> : null}
      {data && list ? (
        <>
          <Button title="Back To The Board" variant="outline" onPress={() => setList(false)} style={b.self} testID="returns-board-back" />
          <DataTable columns={cols} rows={data.returns.items} keyOf={(r) => r.id} testID="returns-list" rowTestID={(r) => `return-${r.number}`} onRowPress={open} empty="No returns yet." exportName="Returns" />
        </>
      ) : null}
      {data && !list ? (
        <Board part={data.returns.more} testID="returns-board" columns={COLUMNS.map((c) => {
          const rows = data.returns.items.filter((r) => placeOf(r) === c.key);
          const few = c.key === 'done' && !all && rows.length > FEW;
          return { ...c, count: rows.length, children: (
            <>
              {(few ? rows.slice(0, FEW) : rows).map(card)}
              {few ? <Button title={`See All ${rows.length}`} variant="ghost" onPress={() => setAll(true)} testID="returns-all" /> : null}
              {!rows.length ? <Text style={b.small}>Nothing here now.</Text> : null}
            </>
          ) };
        })} />
      ) : null}
      {data && !list ? <Button title="See All As A List" variant="ghost" onPress={() => setList(true)} style={b.self} testID="returns-list-open" /> : null}
      {data ? <OlderRows of={data.returns} pages={pages} onMore={more} testID="returns-older" /> : null}
      {picking ? <PickProject title="Return Material" testID="create-return" onClose={() => setPicking(false)} onPick={(id) => { setPicking(false); navigation.navigate('NewReturn', { id }); }} /> : null}
    </ActionPage>
  );
}
