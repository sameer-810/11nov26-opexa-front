import { useCallback, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Board, BoardCard, Panel, QuickLinks, Tabs, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ActionPage, b, type Act } from '../../inventory/blocks';
import { errText } from '../../inventory/ui';
import { COVERAGE_LABEL, COVERAGE_TONE, serviceApi, STATUS_LABEL, STATUS_TONE, type Ticket } from '../api/serviceApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Service'>;
const FEW = 6; // solved calls on the board; all of them are in the list
const TABS = [{ value: '', label: 'All' }, { value: 'active', label: 'Going On' }, { value: 'resolved', label: 'Solved' }, { value: 'closed', label: 'Client Signed' }];
const isOver = (t: Ticket) => t.status === 'resolved' || t.status === 'closed';

const columns: Column<Ticket>[] = [
  { key: 'call', label: 'Call', width: 220, render: (t) => <Two title={t.number} sub={t.title} /> },
  { key: 'client', label: 'Project', width: 180, render: (t) => t.project.name ?? '' },
  { key: 'machine', label: 'Machine', width: 200, render: (t) => (t.asset ? <Two title={t.asset.name} sub={[t.asset.location, t.asset.serialNo].filter(Boolean).join(', ')} /> : '') },
  { key: 'who', label: 'Our Engineer', width: 140, render: (t) => t.assignedTo?.name ?? 'Not chosen' },
  { key: 'cover', label: 'Who Pays', width: 140, render: (t) => (t.coverage ? <StatusChip label={COVERAGE_LABEL[t.coverage]} tone={COVERAGE_TONE[t.coverage]} /> : '') },
  { key: 'date', label: 'Date', width: 110, render: (t) => formatDate(t.createdAt) },
  { key: 'status', label: 'Status', width: 130, render: (t) => <StatusChip label={STATUS_LABEL[t.status]} tone={STATUS_TONE[t.status]} /> },
];

// Complaints and yearly visits: new, going on, due and solved. A person without the service right sees only their own calls.
export function ServiceScreen({ navigation }: Props) {
  const { user } = useAuth();
  const manager = can(user, PERMS.SERVICE_MANAGE);
  const wide = useWide(768);
  const [rows, setRows] = useState<Ticket[] | null>(null);
  const [error, setError] = useState('');
  const [list, setList] = useState(false);
  const [tab, setTab] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setRows(await serviceApi.tickets()); } catch (e) { setError(errText(e)); }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const open = (t: Ticket) => navigation.navigate('TicketDetail', { id: t.id });
  const all = rows ?? [];
  const fresh = all.filter((t) => t.status === 'open' && t.kind !== 'preventive');
  const due = all.filter((t) => t.status === 'open' && t.kind === 'preventive');
  const going = all.filter((t) => !isOver(t) && t.status !== 'open');
  const solved = all.filter(isOver);

  const card = (t: Ticket, detail: string[], more: { action?: string; primary?: boolean } = {}) => {
    const place = [t.project.name, t.asset?.location].filter(Boolean).join(', ');
    return <BoardCard key={t.id} title={wide ? t.number : `${t.number}, ${t.title}`} line={wide ? t.title : place} sub={wide ? `${place}, ${formatDate(t.createdAt)}` : formatDate(t.createdAt)} detail={detail} bad={t.priority === 'urgent' && !isOver(t) ? 'Urgent' : undefined} {...more} onPress={() => open(t)} onAction={() => open(t)} testID={`svc-row-${t.number}`} />;
  };
  const cover = (t: Ticket) => (t.coverage ? [COVERAGE_LABEL[t.coverage]] : []);
  const lastNote = (t: Ticket) => (t.status === 'in-progress' && t.visits.length ? [t.visits.at(-1)!.note] : []);
  const none = (words: string) => <Text style={b.small}>{words}</Text>;

  const actions: Act[] = manager ? [
    ...(wide ? [{ title: 'Machines', onPress: () => navigation.navigate('ServiceAssets'), testID: 'svc-assets' }, { title: 'Clients', onPress: () => navigation.navigate('Customers'), testID: 'svc-customers' }] : []),
    { title: 'New Call', icon: 'plus', primary: true, onPress: () => navigation.navigate('NewTicket'), testID: 'svc-new' },
  ] : [];
  return (
    <ActionPage title={manager ? 'Service Calls' : 'My Service Calls'} onBack={() => (list ? setList(false) : navigation.navigate('Dashboard'))} testID="service-screen" actions={actions}>
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!rows && !error ? <ActivityIndicator /> : null}
      {rows && list ? (
        <>
          <Tabs label="Calls" options={TABS} value={tab} onChange={setTab} testID="svc-filter" />
          <DataTable exportName="Service calls" columns={columns} rows={all.filter((t) => !tab || (tab === 'active' ? !isOver(t) : t.status === tab))} keyOf={(t) => t.id} onRowPress={open} rowTestID={(t) => `svc-list-${t.number}`} empty="No calls here." testID="svc-list" />
        </>
      ) : null}
      {rows && !list ? (
        <Board testID="svc-board" columns={[
          { key: 'new', title: 'New', count: fresh.length, children: fresh.length ? fresh.map((t) => card(t, cover(t), manager ? { action: 'Give To Someone', primary: true } : { action: 'Open' })) : none('No new call.') },
          { key: 'going', title: 'Going On', count: going.length, children: going.length ? going.map((t) => card(t, [`Engineer: ${t.assignedTo?.name ?? 'not chosen'}`, ...cover(t), ...lastNote(t)], { action: 'Open' })) : none('No call is going on.') },
          { key: 'due', title: 'Visit Due', count: due.length, children: due.length ? due.map((t) => card(t, [`Engineer: ${t.assignedTo?.name ?? 'not chosen'}`], { action: manager ? 'Plan Visit' : 'Open' })) : none('No yearly visit is due.') },
          { key: 'solved', title: 'Solved', count: solved.length, children: solved.length ? solved.slice(0, FEW).map((t) => card(t, [t.clientRating ? `Rated ${t.clientRating} of 5` : t.status === 'closed' ? 'Client signed' : 'Client has not signed yet'])) : none('No call is solved yet.') },
        ]} />
      ) : null}
      {rows && !list ? (
        <Panel title="More" testID="svc-more">
          <QuickLinks label="More about service" items={[{ label: 'All Calls', onPress: () => setList(true), testID: 'svc-all' }, ...(manager && !wide ? [{ label: 'Machines', onPress: () => navigation.navigate('ServiceAssets'), testID: 'svc-assets' }, { label: 'Clients', onPress: () => navigation.navigate('Customers'), testID: 'svc-customers' }] : [])]} />
        </Panel>
      ) : null}
    </ActionPage>
  );
}
