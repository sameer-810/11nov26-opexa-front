import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { noRows, useMorePages } from '../../../shared/api/pages';
import { formatDate } from '../../../shared/format';
import { useDebouncedValue } from '../../../shared/hooks/useDebouncedValue';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Bar, SearchBox, Tabs, Two, useWide } from '../../../shared/ui/page';
import { OlderRows } from '../../../shared/ui/OlderRows';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import { ActionPage, type Act } from '../../inventory/blocks';
import { useData } from '../../inventory/ui';
import { materialApi } from '../../material/api/materialApi';
import { projectApi } from '../../project/api/projectApi';
import { receivingApi, type LotToReceive } from '../../receiving/api/receivingApi';
import { challanApi } from '../api/challanApi';
import { challanRows, type ChallanRow } from '../challanRows';
import { PickRequest } from '../components/PickRequest';
import { ReceiveTransfer } from '../components/ReceiveTransfer';

type Props = NativeStackScreenProps<RootStackParamList, 'Challans'>;
const items = (r: ChallanRow) => `${r.items} ${r.items === 1 ? 'Item' : 'Items'}`;
const COLUMNS: Column<ChallanRow>[] = [
  { key: 'number', label: 'Challan', width: 180, render: (r) => <Two title={r.number} sub={r.sub} />, sort: (r) => r.number, search: (r) => `${r.number} ${r.sub}`, csv: (r) => r.number },
  { key: 'from', label: 'From', width: 160, render: (r) => r.from, sort: (r) => r.from, search: (r) => r.from },
  { key: 'to', label: 'To', width: 160, render: (r) => r.to, sort: (r) => r.to, search: (r) => r.to },
  { key: 'items', label: 'Items', width: 80, render: items, sort: (r) => r.items },
  { key: 'date', label: 'Date', width: 110, render: (r) => formatDate(r.date), sort: (r) => r.date },
  { key: 'why', label: 'Why Made', width: 170, render: (r) => r.why, sort: (r) => r.why },
  { key: 'status', label: 'Status', width: 120, render: (r) => <StatusChip label={r.status} tone={r.tone} testID={`${r.testID}-status`} />, sort: (r) => r.status, csv: (r) => r.status },
];

// Every challan of one project, or of all projects the person can see: material received, and material sent back.
export function ChallansScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const projectId = route.params?.projectId;
  const wide = useWide(700);
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const search = useDebouncedValue(q.trim(), 300);
  const [picking, setPicking] = useState<'add' | 'excel' | null>(null);
  const [receiving, setReceiving] = useState('');
  const [pages, more] = useMorePages(projectId);
  const fetcher = useCallback(async () => {
    const none = () => [];
    const noPage = () => noRows<never>(pages);
    const [lots, challans, transfers, returns, projects] = await Promise.all([
      projectId ? receivingApi.lots(projectId).then((ls) => ls.map((l) => ({ ...l, projectId, projectName: null, projectCode: null }))).then((items) => ({ ...noRows<LotToReceive>(pages), items }), noPage) : challanApi.lots(pages).catch(noPage),
      challanApi.pages(projectId, pages), inventoryApi.transferPages(projectId, pages).catch(noPage), materialApi.returnPages(projectId, pages).catch(noPage), projectApi.list().catch(none),
    ]);
    const parts = [lots, challans, transfers, returns];
    const items = challanRows({ lots: lots.items, challans: challans.items, transfers: transfers.items, returns: returns.items, projects });
    return { items, total: items.length, asked: pages, more: parts.some((p) => p.more), problem: parts.find((p) => p.problem)?.problem };
  }, [projectId, pages]);
  const { data, error, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));

  if (receiving) return <ReceiveTransfer id={receiving} onBack={() => { setReceiving(''); void reload(); }} />;
  const open = (r: ChallanRow) => {
    if (r.kind === 'lot') navigation.navigate('LotDetail', { projectId: r.projectId, lotId: r.id });
    else if (r.kind === 'site') navigation.navigate('ChallanDetail', { id: r.id });
    else if (r.kind === 'return') navigation.navigate('ReturnDetail', { id: r.id });
    else setReceiving(r.id);
  };
  const go = (requisitionId: string) => { setPicking(null); navigation.navigate(picking === 'excel' ? 'ChallanImport' : 'MaterialReceived', { requisitionId }); };
  const rows = (data?.items ?? []).filter((r) => tab === 'all' || (tab === 'back') === (r.kind === 'return'));
  const actions: Act[] = [PERMS.RECEIVING_RECORD, PERMS.STORE_MANAGE, PERMS.PROJECT_MANAGE].some((x) => can(user, x)) ? [
    { title: 'Upload Excel', icon: 'upload', onPress: () => setPicking('excel'), testID: 'challan-excel' },
    { title: 'Add Challan', short: 'New Challan', icon: 'plus', primary: !wide, onPress: () => setPicking('add'), testID: 'create-challan' },
  ] : [];

  return (
    <ActionPage title="Challans" onBack={() => (projectId ? navigation.navigate('ProjectDetail', { id: projectId }) : navigation.navigate('Dashboard'))} testID="challans-screen" actions={actions}>
      <Bar>
        <Tabs label="Which challans" options={[{ value: 'all', label: 'All' }, { value: 'in', label: wide ? 'Received After Order' : 'Received' }, { value: 'back', label: wide ? 'Project To Main Store' : 'To Main Store' }]} value={tab} onChange={setTab} testID="challans-tab" />
        {(data?.items.length ?? 0) > 8 ? <SearchBox label="Search a challan" value={q} onChange={setQ} placeholder="Number, supplier or project" testID="dc-search" /> : null}
      </Bar>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <Skeleton /> : null}
      {data ? (
        <DataTable testID="challans-table" columns={COLUMNS} rows={rows} keyOf={(r) => r.key} search={search} onRowPress={open} rowTestID={(r) => r.testID} empty="No challans here yet."
          phoneRow={(r) => ({ title: `Challan ${r.number}`, sub: `${r.why}, ${r.kind === 'return' ? r.from : r.to}`, right: <StatusChip label={r.status} tone={r.tone} testID={`${r.testID}-status`} /> })} />
      ) : null}
      {data ? <OlderRows of={data} pages={pages} onMore={more} count={false} testID="challans-older" /> : null}
      {picking ? <PickRequest title={picking === 'excel' ? 'Upload Supplier Challan' : 'Add A Challan'} projectId={projectId} onClose={() => setPicking(null)} onPick={go} /> : null}
    </ActionPage>
  );
}
