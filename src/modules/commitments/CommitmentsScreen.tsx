import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { brandFile } from '../../shared/brand';
import { colors } from '../../shared/designSystem';
import { saveBlob } from '../../shared/download';
import { useRowPage } from '../../shared/hooks/useRowPage';
import { brandName, formatDate, parseNumber } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { HubTabs } from '../../shared/ui/HubTabs';
import { Panel, Row, Two, useWide } from '../../shared/ui/page';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { useAction, useData } from '../inventory/ui';
import { openPrint } from '../invoice/invoiceApi';
import { rupees } from '../invoice/money';
import { commitmentsApi, type Guarantee, type Kept } from './commitmentsApi';
import { AddGuarantee, GuaranteeDetails } from './components/GuaranteeDialogs';
import { KeptMoneyDetails } from './components/KeptMoneyDialog';

type Props = NativeStackScreenProps<RootStackParamList, 'Commitments'>;

const Status = ({ row: r }: { row: Kept }) => (r.due && r.claimedOpen < r.outstanding ? <StatusChip label="Ask Now" tone="warning" /> : r.claimedOpen ? <StatusChip label="Asked" tone="info" />
  : r.released && r.outstanding <= 0.5 ? <StatusChip label="Received" tone="success" /> : <StatusChip label={r.releaseDueDate ? 'Warranty Going On' : 'Work Going On'} />);
const GuaranteeStatus = ({ row: b }: { row: Guarantee }) => (b.status !== 'active' ? <StatusChip label={b.status === 'released' ? 'Given Back' : b.status} />
  : b.expiredNotClosed ? <StatusChip label="Ended" tone="danger" /> : b.expiringSoon ? <StatusChip label={`Ends In ${b.daysToExpiry} Days`} tone="danger" /> : <StatusChip label="Good" tone="success" />);

export function CommitmentsScreen({ navigation, route }: Props) {
  const phone = !useWide(600);
  const { data, error, reload } = useData(useCallback(async () => ({ kept: await commitmentsApi.kept(), bgs: await commitmentsApi.guarantees() }), []));
  const { busy, problem, run } = useAction(() => void reload());
  const { open, show, hide } = useRowPage(navigation, route);
  const [adding, setAdding] = useState(false);
  const [days, setDays] = useState('');
  // Money asked or a guarantee renewed on its own page shows here on coming back.
  useEffect(() => navigation.addListener?.('focus', () => { void reload(); }), [navigation, reload]);
  const back = () => navigation.navigate('Dashboard');
  const title = 'Money Clients Keep Back';
  if (error) return <AppScreen title={title} onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;

  if (open) {
    const one = open.startsWith('ret:') ? data?.kept.rows.find((r) => `ret:${r.projectId}` === open) : undefined;
    const bg = open.startsWith('bg:') ? data?.bgs.rows.find((b) => `bg:${b.id}` === open) : undefined;
    return (
      <AppScreen title={one?.projectName ?? bg?.beneficiary ?? title} subtitle={one ? `Money kept back by ${one.client}` : bg ? `${bg.bank}, ${bg.number}` : undefined} onBack={hide} testID="commitments-screen">
        {one ? <KeptMoneyDetails row={one} onDone={() => void reload()} /> : bg ? <GuaranteeDetails row={bg} onClose={hide} onDone={() => void reload()} />
          : data ? <EmptyState title="Not Found" body="It is not on this list any more." /> : <ActivityIndicator />}
      </AppScreen>
    );
  }

  const file = (key: string, get: () => Promise<Blob>, name: string) => run(key, async () => { saveBlob(await get(), name); });
  const act = (r: Kept) => { const ask = r.due && r.claimedOpen < r.outstanding; return <Button title={ask ? 'Ask Client' : 'Open'} variant={ask ? 'primary' : 'outline'} onPress={() => show(`ret:${r.projectId}`)} testID={`ret-open-${r.projectCode}`} />; };
  const actBg = (b: Guarantee) => <Button title={b.expiringSoon || b.expiredNotClosed ? 'Renew' : 'Open'} variant="outline" onPress={() => show(`bg:${b.id}`)} testID={`bg-open-${b.number}`} />;
  const askFrom = (r: Kept) => (r.releaseDueDate ? formatDate(r.releaseDueDate) : 'Handover not done');
  const kept: Column<Kept>[] = [
    { key: 'project', label: 'Project', width: 240, render: (r) => <Two title={r.projectName} sub={brandName(r.client)} />, sort: (r) => r.projectName },
    { key: 'held', label: 'Kept Back', width: 130, align: 'right', render: (r) => rupees(r.outstanding), sort: (r) => r.outstanding, total: () => rupees(data?.kept.totalOutstanding ?? 0) },
    { key: 'from', label: 'Can Ask From', width: 170, render: askFrom, sort: (r) => r.releaseDueDate ?? '9' },
    { key: 'status', label: 'Status', width: 170, render: (r) => <Status row={r} /> },
    { key: 'act', label: '', width: 130, render: act },
  ];
  const guarantees: Column<Guarantee>[] = [
    { key: 'to', label: 'Bank Guarantee', width: 240, render: (b) => <Two title={b.beneficiary} sub={b.bank} />, sort: (b) => b.beneficiary },
    { key: 'amount', label: 'Amount', width: 130, align: 'right', render: (b) => rupees(b.amount), sort: (b) => b.amount },
    { key: 'ends', label: 'Ends', width: 170, render: (b) => formatDate(b.expiryDate), sort: (b) => b.expiryDate },
    { key: 'status', label: 'Status', width: 170, render: (b) => <GuaranteeStatus row={b} /> },
    { key: 'act', label: '', width: 130, render: actBg },
  ];
  const add = <Button title="Add Bank Guarantee" icon="plus" variant="outline" onPress={() => setAdding(true)} testID="bg-add" style={phone ? styles.flex : undefined} />;
  const excel = <Button title="Download Excel" icon="download" variant="outline" onPress={() => file('rx', commitmentsApi.keptExcel, brandFile('retention-register.xlsx'))} loading={busy === 'rx'} testID="ret-export" />;

  return (
    <AppScreen title={title} onBack={back} right={phone ? undefined : <>{excel}{add}</>} footer={phone ? add : undefined} testID="commitments-screen">
      <HubTabs hub="finance" />
      {problem ? <ErrorBanner message={problem} testID="cm-problem" /> : null}
      {!data ? <ActivityIndicator /> : (
        <>
          <DataTable columns={kept} rows={data.kept.rows} keyOf={(r) => r.projectId} testID="ret-table" onRowPress={(r) => show(`ret:${r.projectId}`)} rowTestID={(r) => `ret-${r.projectCode}`} footLabel="All Projects" empty="No money is kept back yet. It adds up from bills of projects where the client keeps a part."
            phoneRow={(r) => ({ title: r.projectName, sub: `Kept back ${rupees(r.outstanding)}, ask from ${askFrom(r)}`, right: act(r), extra: <View style={styles.row}><Status row={r} /></View> })} />
          <DataTable columns={guarantees} rows={data.bgs.rows} keyOf={(b) => b.id} testID="bg-table" onRowPress={(b) => show(`bg:${b.id}`)} rowTestID={(b) => `bg-${b.number}`} empty="No bank guarantee yet. Use Add Bank Guarantee to write the first one."
            phoneRow={(b) => ({ title: b.beneficiary, sub: `${b.bank}, ${rupees(b.amount)}, ends ${formatDate(b.expiryDate)}`, right: actBg(b), extra: <View style={styles.row}><GuaranteeStatus row={b} /></View> })} />
          <Panel title="More" testID="cm-more">
            <Row style={styles.row}>
              {phone ? excel : null}
              <Button title="Print This List" icon="download" variant="outline" onPress={() => run('rp', async () => openPrint((await commitmentsApi.printLink()).url))} loading={busy === 'rp'} testID="ret-print" />
              <Button title="Bank Guarantees In Excel" icon="download" variant="outline" onPress={() => file('bx', commitmentsApi.guaranteesExcel, brandFile('bank-guarantees.xlsx'))} loading={busy === 'bx'} testID="bg-export" />
            </Row>
            <View style={styles.days}>
              <View style={styles.box}><TextField label="Send a message this many days before a date" value={days} placeholder={String(data.bgs.leadDays)} onChangeText={setDays} keyboardType="number-pad" testID="bg-lead" /></View>
              <Button title="Save" variant="outline" onPress={() => run('lead', () => commitmentsApi.setAlertForAll(parseNumber(days) ?? data.bgs.leadDays))} loading={busy === 'lead'} testID="bg-lead-save" />
            </View>
            {data.bgs.expiredNotClosed ? <Text style={styles.bad}>{data.bgs.expiredNotClosed} bank guarantees have ended and are not closed.</Text> : null}
          </Panel>
        </>
      )}
      {adding ? <AddGuarantee onClose={() => setAdding(false)} onDone={() => void reload()} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  days: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 },
  box: { width: 340, maxWidth: '100%' },
  bad: { fontSize: 14, fontWeight: '600', color: colors.danger },
});
