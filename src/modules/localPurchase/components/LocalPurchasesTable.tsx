import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Bar, SearchBox, Split, Tabs, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Loading, styles, useLoad } from '../../procurement/ui';
import { rupees } from '../../purchaseOrder/where';
import { CreateNew } from '../../project/components/CreateNew';
import { localPurchaseApi } from '../localPurchaseApi';
import { lpChip, type LocalPurchase } from '../types';
import { LpPanel, myLpApprovals } from './LpPanel';

const FILTERS = [{ value: '', label: 'All' }, { value: 'pending_approval', label: 'Waiting' }, { value: 'approved', label: 'Not At Site Yet' }, { value: 'received', label: 'At Site' }, { value: 'unpaid', label: 'Not Paid' }, { value: 'rejected', label: 'Rejected' }];
const what = (r: LocalPurchase) => `${r.description}, ${formatNumber(r.qty)} ${r.unit}`;
const COLS: Column<LocalPurchase>[] = [
  { key: 'item', label: 'What Was Bought', width: 230, render: (r) => <Two title={what(r)} sub={r.vendorName} />, csv: what, sort: (r) => r.description, search: (r) => `${r.description} ${r.vendorName} ${r.number} ${r.billNo}` },
  { key: 'project', label: 'Project', width: 170, render: (r) => r.projectName ?? '', sort: (r) => r.projectName, search: (r) => r.projectName },
  { key: 'by', label: 'By', width: 140, render: (r) => r.purchasedBy?.name ?? 'Not known', sort: (r) => r.purchasedBy?.name, search: (r) => r.purchasedBy?.name },
  { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (r) => (r.amount === undefined ? '' : rupees(r.amount)), csv: (r) => r.amount, sort: (r) => r.amount },
  { key: 'status', label: 'Status', width: 120, render: (r) => <StatusChip label={lpChip(r).label} tone={lpChip(r).tone} />, csv: (r) => lpChip(r).label, sort: (r) => lpChip(r).label },
];

// Things bought from a nearby shop, of one project or of all, with the chosen one beside the list on a computer.
export function LocalPurchasesTable({ projectId, mayCreate = true }: { projectId?: string; mayCreate?: boolean }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user } = useAuth();
  const wide = useWide();
  const [filter, setFilter] = useState('');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState('');
  const fetcher = useCallback(async () => {
    const unpaid = filter === 'unpaid';
    const rows = projectId ? localPurchaseApi.list(projectId, unpaid ? undefined : filter || undefined) : localPurchaseApi.listAll(unpaid ? undefined : filter || undefined, unpaid ? 'unpaid' : undefined);
    const [all, approvals] = await Promise.all([rows, myLpApprovals()]);
    return { rows: unpaid ? all.filter((r) => r.paymentStatus !== 'paid') : all, approvals };
  }, [projectId, filter]);
  const { data, error, reload } = useLoad(fetcher);
  const rows = data?.rows ?? [];
  const chosen = wide ? rows.find((r) => r.id === picked) ?? rows.find((r) => data?.approvals[r.number]) ?? rows[0] : undefined;
  // Someone without money rights gets no amounts, so there is no column for them.
  const hidden = [projectId ? 'project' : '', rows.some((r) => r.amount !== undefined) ? '' : 'amount'];
  const open = (r: LocalPurchase) => navigation.navigate('LocalPurchaseDetail', { id: r.id });
  const creates = mayCreate && [PERMS.PURCHASE_MANAGE, PERMS.RECEIVING_RECORD, PERMS.PROJECT_MANAGE].some((x) => can(user, x));
  return (
    <View style={styles.list} testID="all-local-purchases-screen">
      {creates ? <CreateNew title="Add Purchase" testID="create-lp" onGo={({ project }) => navigation.navigate('LocalPurchases', { id: project.id })} /> : null}
      {filter || rows.length > 8 ? (
        <Bar>
          <Tabs label="Show" value={filter} onChange={setFilter} options={FILTERS} testID="alp-filter" />
          {rows.length > 8 ? <SearchBox label="Search purchases" value={q} onChange={setQ} placeholder="Item, shop, bill or project" testID="alp-search" /> : null}
        </Bar>
      ) : null}
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {data ? (
        <Split
          main={(
            <DataTable columns={COLS.filter((c) => !hidden.includes(c.key))} rows={rows} keyOf={(r) => r.id} search={q} testID="alp" rowTestID={(r) => `lp-${r.number}`} exportName="Local purchase" empty={filter ? 'Nothing here.' : 'Nothing bought from a shop yet.'}
              onRowPress={(r) => (wide ? setPicked(r.id) : open(r))} rowStyle={(r) => (r.id === chosen?.id ? { backgroundColor: colors.primarySoft } : undefined)}
              phoneRow={(r) => ({ title: what(r), sub: [r.vendorName, projectId ? '' : r.projectName, r.amount !== undefined ? rupees(r.amount) : ''].filter(Boolean).join(', '), right: <StatusChip label={lpChip(r).label} tone={lpChip(r).tone} /> })} />
          )}
          side={chosen ? <LpPanel key={chosen.id} lp={chosen} approvalId={data.approvals[chosen.number]} onDone={() => void reload()} onOpen={() => open(chosen)} /> : null}
        />
      ) : null}
    </View>
  );
}
