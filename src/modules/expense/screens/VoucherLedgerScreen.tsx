import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors } from '../../../shared/designSystem';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { printGrid } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Lines, Panel, Row, Tabs, useWide } from '../../../shared/ui/page';
import { useData } from '../../inventory/ui';
import { dayMonth, rupees } from '../../invoice/money';
import { LocalPurchasesTable } from '../../localPurchase/components/LocalPurchasesTable';
import { projectApi } from '../../project/api/projectApi';
import { AddToVoucher } from '../components/AddToVoucher';
import { ALL_PROJECTS, CashBook, OFFICE } from '../components/CashBook';
import { DebitCredit } from '../components/DebitCredit';
import { EveryoneVoucher } from '../components/EveryoneVoucher';
import { VoucherTable } from '../components/VoucherTable';
import { canEnterVouchers, canPayExpenses, canSeeExpenseReport, expenseApi } from '../expenseApi';
import { byPerson, fromExpense, fromLedger, inProjectCost, voucherLines } from '../voucherLines';

type Props = NativeStackScreenProps<RootStackParamList, 'Vouchers'>;
type Tab = 'general' | 'project' | 'everyone' | 'lp';
type Person = { id: string; name: string };
// Who works with local purchases (approve, receive, pay, check): the same people as the old Local purchases page.
export const canSeeLocalPurchases = (u: Parameters<typeof can>[0]) => [PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.RECEIVING_RECORD, PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.SUPPLIER_INVOICE_VERIFY].some((p) => can(u, p));

// Vouchers. In all projects: my general voucher and my lines on projects. In one project: everyone, and my own.
// Local purchases have their own tab; the cash book of the accountant opens from More.
export function VoucherLedgerScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const p = route.params;
  const projectId = p?.scope && p.scope !== OFFICE && p.scope !== ALL_PROJECTS ? p.scope : undefined;
  const seesAll = canSeeExpenseReport(user) || canEnterVouchers(user);
  const lp = canSeeLocalPurchases(user);
  const start: Tab = p?.tab === 'lp' && lp ? 'lp' : projectId ? (seesAll && p?.view !== 'mine' ? 'everyone' : 'project') : p?.tab === 'project' || p?.view === 'project' ? 'project' : 'general';
  const [tab, setTab] = useState<Tab>(start);
  const [who, setWho] = useState<Person | null>(null); // the person opened from Everyone; null is me
  const [page, setPage] = useState<'voucher' | 'add' | 'book'>('voucher');
  useEffect(() => { setTab(start); setWho(null); setPage('voucher'); }, [start, projectId]);

  const { data, error, reload } = useData(useCallback(async () => {
    const [mine, all, project] = await Promise.all([expenseApi.mine(), projectId && seesAll ? expenseApi.ledger({ scope: projectId }) : null, projectId ? projectApi.get(projectId).catch(() => null) : null]);
    return { mine: mine.map(fromExpense), all: all?.rows.map(fromLedger) ?? [], projectName: project?.name };
  }, [projectId, seesAll]));
  const { data: choices } = useData(useCallback(async () => {
    if (!seesAll) return { projects: [], cats: [] };
    const [projects, cats] = await Promise.all([projectApi.list(), expenseApi.categories()]);
    return { projects: projects.map((x) => ({ value: x.id, label: x.name })), cats };
  }, [seesAll]));
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));

  if (page === 'add') return <AddToVoucher projectId={projectId} onClose={() => setPage('voucher')} onDone={() => { setPage('voucher'); setWho(null); setTab(projectId ? 'project' : tab); void reload(); }} />;
  if (page === 'book') return <CashBook scope={projectId ?? (tab === 'project' ? ALL_PROJECTS : OFFICE)} projects={choices?.projects ?? []} cats={choices?.cats ?? []} oneProject={Boolean(projectId)} onClose={() => { setPage('voucher'); void reload(); }} />;

  const everyone = tab === 'everyone';
  const entriesOfAll = data?.all ?? [];
  const entries = who ? entriesOfAll.filter((e) => e.person?.id === who.id) : (data?.mine ?? []).filter((e) => (projectId ? e.projectId === projectId : tab === 'project' ? e.projectId : !e.projectId));
  const lpTab = lp ? [{ value: 'lp', label: phone ? 'Local' : 'Local Purchase' }] : [];
  const tabs = projectId
    ? [...(seesAll ? [{ value: 'everyone', label: 'Everyone' }] : []), { value: 'project', label: 'My Voucher' }, ...lpTab]
    : [{ value: 'general', label: phone ? 'General' : 'General Voucher' }, { value: 'project', label: phone ? 'Project' : 'Project Voucher' }, ...lpTab];
  const title = tab === 'lp' ? 'Local Purchase' : everyone ? 'Project Voucher' : who ? `Voucher Of ${who.name}` : phone ? 'My Voucher' : `Voucher Of ${user?.name ?? ''}`;
  const help = tab === 'lp' ? 'Bought from a nearby shop: approvals, what came, and the bills.' : everyone ? (phone ? 'Money each person spent here' : 'Project spending of every person together, like a ledger.')
    : phone ? (projectId ? 'Money I paid and money I got back' : tab === 'project' ? 'Money spent on projects' : 'Money spent on no project')
      : projectId ? 'Money this person spent on this project, and what the office paid back.' : tab === 'project' ? 'Money this person spent on projects, and what the office paid back.' : 'Money this person spent on office work, or on visits that belong to no project yet.';
  const add = tab === 'lp' ? null : <Button title={everyone && !phone ? 'Add My Voucher' : 'Add Line'} icon="plus" onPress={() => setPage('add')} testID="vl-add-line" style={phone ? styles.flex : undefined} />;
  // The phone has no room for the table's own buttons: PDF is beside Add Line in a project.
  const pdf = () => printGrid(everyone
    ? { title, head: ['Person', 'Lines', 'Debit', 'Credit', 'To Give Back'], rows: byPerson(entriesOfAll).map((x) => [x.name, x.lines, x.debit, x.credit, x.left]) }
    : { title, head: ['Date', 'Particulars', 'Type', 'Debit', 'Credit', 'Status'], rows: voucherLines(entries).map((l) => [dayMonth(l.date), l.text, l.type, l.debit || '', l.credit || '', l.status]) });
  const open = (id: string) => navigation.navigate('ExpenseForm', { id });
  const cost = entries.filter(inProjectCost).reduce((n, e) => n + e.amount, 0);

  return (
    <AppScreen title={title} help={help} onBack={() => (who ? (setWho(null), setTab('everyone')) : navigation.navigate('Dashboard'))} right={phone ? undefined : add} footer={phone && add ? <>{projectId ? <Button title="PDF" icon="download" variant="outline" onPress={pdf} testID="vl-pdf" style={styles.flex} /> : null}{add}</> : undefined} testID="voucher-ledger">
      <Tabs label="Vouchers" value={tab} onChange={(v) => { setTab(v as Tab); setWho(null); }} options={tabs} testID="vl-tab" />
      {tab === 'lp' ? <LocalPurchasesTable /> : error ? <ErrorState message={error} onRetry={reload} /> : !data ? <ActivityIndicator /> : everyone ? (
        <EveryoneVoucher entries={entriesOfAll} onPerson={(x) => { setWho(x); setTab('project'); }} onOpen={open} />
      ) : (
        <>
          <VoucherTable key={`${tab}-${who?.id ?? ''}`} entries={entries} inProject={Boolean(projectId)} exportName={title} onOpen={open} />
          {phone ? null : projectId ? (
            <FormGrid>
              <Panel title="Added To Project Cost"><Lines items={[{ label: 'Approved debit, already paid', value: rupees(cost) }, { label: 'Credit', value: 'Not counted' }]} /></Panel>
              <Panel title="How It Works"><Text style={styles.text}>A person pays ₹4,000. It is a debit. After approval the office pays ₹4,000 back. It is a credit. Only the debit is added to the project cost.</Text></Panel>
            </FormGrid>
          ) : <DebitCredit />}
        </>
      )}
      {tab !== 'lp' && seesAll ? (
        <Panel title="More" testID="vl-more">
          <Row style={styles.row}>
            <Button title={projectId ? 'Project Cash Book' : 'Cash Book'} icon="table" variant="outline" onPress={() => setPage('book')} testID="vl-book-open" />
            {canPayExpenses(user) ? <Button title="Pay Approved Expenses" icon="rupee" variant="outline" onPress={() => navigation.navigate('ExpensesToPay')} testID="open-expenses-to-pay" /> : null}
            {canSeeExpenseReport(user) && !projectId ? <Button title="Everyone's Vouchers" icon="users" variant="outline" onPress={() => navigation.navigate('ExpenseReport')} testID="open-expense-report" /> : null}
          </Row>
        </Panel>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
});
