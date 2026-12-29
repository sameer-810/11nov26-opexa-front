import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { colors } from '../../shared/designSystem';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, PERMS } from '../../shared/permissions';
import { formatDate, formatNumber } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Board, BoardCard, Panel, Progress as Bar, QuickLinks } from '../../shared/ui/page';
import { StatusChip } from '../../shared/ui/StatusChip';
import { ActionPage, b, noCode, rupees } from '../inventory/blocks';
import { useData } from '../inventory/ui';
import { projectApi } from '../project/api/projectApi';
import { ContractorsPage } from './ContractorsPage';
import { RetentionTab } from './RetentionTab';
import { subcontractApi, type Certificate, type WorkOrder } from './subcontractApi';
import { WorkOrderForm } from './WorkOrderForm';
import { billChip, billsOf, doneWords, orderChip, workWords } from './words';

type Props = NativeStackScreenProps<RootStackParamList, 'Subcontract'>;
type View_ = 'board' | 'new' | 'contractors' | 'orders' | 'bills' | 'kept';
const FEW = 6; // finished cards shown on the board; the rest are in the lists below it

// Work given to contractors: going on, to check, to pay and paid.
export function SubcontractScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId;
  const { user } = useAuth();
  const pm = can(user, PERMS.PROJECT_MANAGE);
  const finance = can(user, PERMS.SUPPLIER_INVOICE_VERIFY) || pm;
  const [view, setView] = useState<View_>('board');
  const { data, error, reload } = useData(useCallback(async () => {
    const [subs, agreements, wos, progress, certs, projects] = await Promise.all([subcontractApi.subcontractors(), subcontractApi.agreements(projectId), subcontractApi.workOrders(projectId), subcontractApi.progress(`?status=submitted,verified,correction_requested${projectId ? `&projectId=${projectId}` : ''}`), subcontractApi.certificates(projectId), projectApi.list().catch(() => [])]);
    return { subs, agreements, wos, progress, certs, projects };
  }, [projectId]));

  const home = () => navigation.navigate('Dashboard');
  const board = () => { setView('board'); void reload(); };
  if (error) return <AppScreen title="Contractors" onBack={home}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title="Contractors" onBack={home} testID="subcontract-screen"><ActivityIndicator /></AppScreen>;

  const sub = (id: string) => data.subs.find((x) => x.id === id)?.name ?? '';
  const place = (id: string) => (projectId ? '' : noCode(data.projects.find((p) => p.id === id)?.name)); // inside a project its name is already on the page
  const orderOf = (id: string) => data.wos.find((w) => w.id === id);
  const nameOf = (w?: WorkOrder) => (w ? `${w.number}, ${sub(w.subcontractorId)}` : '');
  const openOrder = (id: string) => navigation.navigate('SubcontractWorkOrder', { id });
  const openBill = (id: string) => navigation.navigate('SubcontractCertificate', { id });
  const billNo = (c: Certificate) => `Bill ${billsOf(data.certs.filter((x) => x.workOrderId === c.workOrderId)).findIndex((x) => x.id === c.id) + 1}`;

  if (view === 'new') return <WorkOrderForm agreements={data.agreements} subs={data.subs} projects={data.projects} onBack={board} onContractors={() => setView('contractors')} onDone={(id) => { board(); openOrder(id); }} />;
  if (view === 'contractors') return <ContractorsPage subs={data.subs} agreements={data.agreements} projects={data.projects} projectId={projectId} pm={pm} onBack={board} onChange={reload} onOpen={(id) => navigation.navigate('SubcontractorDetail', { id })} />;
  if (view === 'kept') return <AppScreen title="Money Kept Back" onBack={board}><RetentionTab agreements={data.agreements} subs={data.subs} pm={pm} finance={finance} /></AppScreen>;
  if (view === 'orders') {
    const columns: Column<WorkOrder>[] = [
      { key: 'number', label: 'Work Order', width: 130, render: (w) => w.number },
      { key: 'who', label: 'Contractor', width: 180, render: (w) => sub(w.subcontractorId) },
      { key: 'work', label: 'Work', width: 260, render: workWords },
      ...(projectId ? [] : [{ key: 'project', label: 'Project', width: 180, render: (w: WorkOrder) => place(w.projectId) }]),
      { key: 'done', label: 'Done', width: 130, align: 'right', render: (w) => doneWords(w) },
      { key: 'value', label: 'Amount', width: 130, align: 'right', render: (w) => rupees(w.value) },
      { key: 'status', label: 'Status', width: 170, render: (w) => <StatusChip {...orderChip(w)} /> },
    ];
    return <AppScreen title="All Work Orders" onBack={board}><DataTable exportName="Contractor work orders" columns={columns} rows={data.wos} keyOf={(w) => w.id} onRowPress={(w) => openOrder(w.id)} empty={pm ? 'No work orders yet. Use New Work Order to add the first one.' : 'Work orders for contractors will appear here.'} testID="wo-all" /></AppScreen>;
  }
  if (view === 'bills') {
    const columns: Column<Certificate>[] = [
      { key: 'bill', label: 'Bill', width: 200, render: (c) => `${orderOf(c.workOrderId)?.number ?? c.number}, ${billNo(c)}` },
      { key: 'who', label: 'Contractor', width: 180, render: (c) => sub(c.subcontractorId) },
      ...(projectId ? [] : [{ key: 'project', label: 'Project', width: 180, render: (c: Certificate) => place(c.projectId) }]),
      { key: 'date', label: 'Date', width: 120, render: (c) => formatDate(c.createdAt) },
      { key: 'gross', label: 'This Bill', width: 130, align: 'right', render: (c) => rupees(c.gross) },
      { key: 'net', label: 'To Pay', width: 130, align: 'right', render: (c) => rupees(c.net) },
      { key: 'left', label: 'Left To Pay', width: 130, align: 'right', render: (c) => rupees(c.outstanding) },
      { key: 'status', label: 'Status', width: 170, render: (c) => <StatusChip {...billChip(c)} /> },
    ];
    return <AppScreen title="All Contractor Bills" onBack={board}><DataTable exportName="Contractor bills" columns={columns} rows={data.certs} keyOf={(c) => c.id} onRowPress={(c) => openBill(c.id)} empty="Bills for checked contractor work will appear here." testID="cert-all" /></AppScreen>;
  }

  const going = data.wos.filter((w) => ['draft', 'pending_approval', 'sent_back'].includes(w.status) || (w.status === 'approved' && w.progressPct < 100));
  const bills = data.certs.filter((c) => c.status === 'pending_approval' || (c.status === 'approved' && c.outstanding > 0));
  const paid = data.certs.filter((c) => c.status === 'approved' && c.outstanding <= 0).slice(0, FEW);
  // Work checked at site that is on no bill yet: the next bill waits to be made.
  const unbilled = data.wos.map((w) => ({ w, amount: Math.round((w.approvedValue - data.certs.filter((c) => c.workOrderId === w.id).filter((c) => billsOf([c]).length).reduce((a, c) => a + (c.lines ?? []).reduce((x, l) => x + l.amount, 0), 0)) * 100) / 100 })).filter((x) => x.w.status === 'approved' && x.amount > 0);
  const none = (words: string) => <Text style={b.small}>{words}</Text>;

  return (
    <ActionPage title="Contractors" onBack={home} testID="subcontract-screen" actions={pm ? [{ title: 'New Work Order', icon: 'plus', primary: true, onPress: () => setView('new'), testID: 'sc-create-wo' }] : []}>
      <Board testID="sc-board" columns={[
        { key: 'going', title: 'Work Going On', count: going.length, children: (
          <>
            {going.map((w) => (
              <View key={w.id} style={st.card} testID={`wo-${w.number}`}>
                <View><Text style={b.bold}>{nameOf(w)}</Text><Text style={b.text} numberOfLines={2}>{workWords(w)}</Text>{place(w.projectId) ? <Text style={b.small}>{place(w.projectId)}</Text> : null}</View>
                <View style={st.line} />
                {w.status === 'approved' ? <View style={b.list}><Text style={b.text}>{doneWords(w)}</Text><Bar value={w.progressPct} /></View> : <StatusChip {...orderChip(w)} />}
                <Button title="Open" variant="outline" onPress={() => openOrder(w.id)} testID={`wo-open-${w.number}`} />
              </View>
            ))}
            {going.length ? null : none('No work is going on.')}
          </>
        ) },
        { key: 'check', title: 'Check Work', count: data.progress.length, children: (
          <>
            {data.progress.map((p) => {
              const w = orderOf(p.workOrderId);
              const line = w?.lines.find((l) => l.id === p.lineId);
              const back = p.status === 'correction_requested';
              return <BoardCard key={p.id} title={nameOf(w)} line={`${formatNumber(p.verifiedQty ?? p.qty)} ${line?.unit ?? ''}, ${line?.description ?? ''}`} sub={[w && place(w.projectId), formatDate(p.date)].filter(Boolean).join(', ')} detail={[...(p.photoIds?.length ? [`${p.photoIds.length} ${p.photoIds.length === 1 ? 'photo' : 'photos'} added`] : []), ...(p.status === 'verified' ? ['Checked at site'] : [])]} bad={back ? `Sent back: ${p.history.at(-1)?.note ?? ''}` : undefined} action={back ? 'Correct It' : 'Check'} primary={!back} onAction={() => openOrder(p.workOrderId)} testID={`prog-${p.id}`} />;
            })}
            {data.progress.length ? null : none('Nothing to check now.')}
          </>
        ) },
        { key: 'approve', title: 'Approve Payment', count: bills.length + unbilled.length, children: (
          <>
            {bills.map((c) => <BoardCard key={c.id} title={nameOf(orderOf(c.workOrderId))} line={`${billNo(c)}, ${rupees(c.gross)}`} sub={place(c.projectId)} detail={[...(c.lines ?? []).slice(0, 2).map((l) => `${formatNumber(l.qty)} ${l.unit} checked`), ...(c.status === 'approved' ? [`${rupees(c.outstanding)} to pay`] : [])]} action={c.status === 'approved' ? (finance ? 'Pay' : 'Open') : 'Approve'} primary={c.status !== 'approved'} onPress={() => openBill(c.id)} onAction={() => openBill(c.id)} testID={`cert-${c.number}`} />)}
            {unbilled.map(({ w, amount }) => <BoardCard key={w.id} title={nameOf(w)} line={`Work of ${rupees(amount)} is checked`} sub={place(w.projectId)} detail={['No bill made yet']} action={pm ? 'Make Bill' : 'Open'} onAction={() => openOrder(w.id)} testID={`unbilled-${w.number}`} />)}
            {bills.length + unbilled.length ? null : none('Nothing to approve or pay.')}
          </>
        ) },
        { key: 'paid', title: 'Paid', count: data.certs.filter((c) => c.status === 'approved' && c.outstanding <= 0).length, children: (
          <>
            {paid.map((c) => <BoardCard key={c.id} title={nameOf(orderOf(c.workOrderId))} line={`${billNo(c)}, ${rupees(c.gross)}`} sub={[place(c.projectId), formatDate(c.payments.at(-1)?.date ?? c.createdAt)].filter(Boolean).join('\n')} onPress={() => openBill(c.id)} testID={`cert-${c.number}`} />)}
            {paid.length ? null : none('No bill is paid yet.')}
          </>
        ) },
      ]} />
      <Panel title="More" testID="sc-more">
        <QuickLinks label="More about contractors" items={[{ label: 'Contractors And Terms', onPress: () => setView('contractors'), testID: 'sc-tab-setup' }, { label: 'All Work Orders', onPress: () => setView('orders'), testID: 'sc-tab-work' }, { label: 'All Bills', onPress: () => setView('bills'), testID: 'sc-tab-pay' }, { label: 'Money Kept Back', onPress: () => setView('kept'), testID: 'sc-tab-retention' }]} />
      </Panel>
    </ActionPage>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12, gap: 11 },
  line: { height: 1, backgroundColor: colors.border },
});
