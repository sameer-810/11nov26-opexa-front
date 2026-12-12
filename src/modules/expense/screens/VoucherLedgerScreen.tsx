import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { projectApi } from '../../project/api/projectApi';
import type { ProjectSite } from '../../project/types';
import { errText, s } from '../../inventory/ui';
import { can, PERMS } from '../../../shared/permissions';
import { canEnterVouchers, canPayExpenses, canSeeExpenseReport, expenseApi, type ExpenseCategory } from '../expenseApi';
import { MyVouchersTable } from '../components/MyVouchersTable';
import { AllVouchersTable } from '../components/AllVouchersTable';
import { ALL_PROJECTS, LedgerPanel, OFFICE } from '../components/LedgerPanel';
import { ProjectVoucherStart } from '../components/ProjectVoucherStart';
import { LocalPurchasesTable } from '../../localPurchase/components/LocalPurchasesTable';

type Props = NativeStackScreenProps<RootStackParamList, 'Vouchers'>;
type Option = { value: string; label: string };
type Tab = 'general' | 'project' | 'lp';
type GeneralView = 'office' | 'all' | 'mine';
// Who works with local purchases (approve, receive, pay, check): the same people as the old Local purchases page.
export const canSeeLocalPurchases = (u: Parameters<typeof can>[0]) => [PERMS.PURCHASE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.SUPPLIER_INVOICE_VERIFY].some((p) => can(u, p));

// Vouchers: General (office / company ledger, every voucher, my own), Project (all projects or one project / site,
// with "+ Create project voucher" asking project then site), and Local Purchase (the local purchases list).
export function VoucherLedgerScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const mayEnter = canEnterVouchers(user);
  const ledgerUser = canSeeExpenseReport(user) || mayEnter;
  const lp = canSeeLocalPurchases(user);
  const p = route.params;
  const startTab: Tab = p?.tab === 'lp' && lp ? 'lp' : p?.tab === 'project' || p?.view === 'project' || (p?.scope && p.scope !== OFFICE) ? 'project' : 'general';
  const [tab, setTab] = useState<Tab>(startTab);
  const [general, setGeneral] = useState<GeneralView>(!ledgerUser ? 'mine' : p?.view === 'all' || p?.view === 'mine' ? p.view : 'office');
  const [scope, setScope] = useState(p?.scope && p.scope !== OFFICE ? p.scope : ALL_PROJECTS);
  const [siteId, setSiteId] = useState('');
  const [sites, setSites] = useState<ProjectSite[]>([]);
  const [projects, setProjects] = useState<Option[]>([]);
  const [cats, setCats] = useState<ExpenseCategory[]>([]);
  const [adding, setAdding] = useState(false);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (!ledgerUser) return;
    void Promise.all([projectApi.list(), expenseApi.categories()]).then(([pl, c]) => { setProjects(pl.map((x) => ({ value: x.id, label: x.code }))); setCats(c); }).catch((e: unknown) => setProblem(errText(e)));
  }, [ledgerUser]);
  useEffect(() => {
    setSiteId(''); setSites([]);
    if (scope === ALL_PROJECTS) return;
    projectApi.sites(scope).then(setSites).catch(() => setSites([]));
  }, [scope]);

  const tabs = [{ value: 'general', label: 'General' }, { value: 'project', label: 'Project' }, ...(lp ? [{ value: 'lp', label: 'Local Purchase' }] : [])];
  const pickTab = (v: string) => { setTab(v as Tab); setAdding(false); setStarting(false); };
  const generalViews = [{ value: 'office', label: 'Office / general ledger' }, ...(canSeeExpenseReport(user) ? [{ value: 'all', label: 'All vouchers' }] : []), { value: 'mine', label: 'My submitted vouchers' }];
  const officeLedger = tab === 'general' && ledgerUser && general === 'office';
  const projectLedger = tab === 'project' && ledgerUser;
  const createGeneral = () => (officeLedger && mayEnter ? setAdding(true) : navigation.navigate('NewExpense'));
  const subtitle = { general: 'Office and company expenses not tied to a project', project: 'Expenses of individual projects and sites; approved debits reach Project Costing', lp: 'Bought from local shops for project sites: approvals, receipts and bills' }[tab];

  return (
    <AppScreen
      title="Vouchers"
      subtitle={subtitle}
      onBack={() => navigation.navigate('Dashboard')}
      testID="voucher-ledger"
      crumbs={[{ label: 'Dashboard', onPress: () => navigation.navigate('Dashboard') }, { label: 'Vouchers' }]}
      right={
        <View style={s.row}>
          {tab === 'general' ? <Button title="+ Create voucher" onPress={createGeneral} testID={officeLedger && mayEnter ? 'vl-add' : 'exp-new'} /> : null}
          {tab === 'project' ? <Button title="+ Create project voucher" onPress={() => setStarting(true)} testID="pv-create" /> : null}
          {projectLedger && mayEnter && scope !== ALL_PROJECTS ? <Button title="+ Paid entry" variant="outline" onPress={() => setAdding(true)} testID="vl-add" /> : null}
          {tab === 'general' && ledgerUser ? <Button title="Submit my expense" variant="ghost" onPress={() => navigation.navigate('NewExpense')} testID="vl-new-expense" /> : null}
          {tab !== 'lp' && canPayExpenses(user) ? <Button title="To pay" variant="ghost" onPress={() => navigation.navigate('ExpensesToPay')} testID="open-expenses-to-pay" /> : null}
          {tab !== 'lp' && canSeeExpenseReport(user) ? <Button title="Report" variant="ghost" onPress={() => navigation.navigate('ExpenseReport')} testID="open-expense-report" /> : null}
          {tab !== 'lp' && can(user, PERMS.SETTINGS_MANAGE) ? <Button title="Categories" variant="ghost" onPress={() => navigation.navigate('ExpenseCategories')} testID="open-expense-categories" /> : null}
        </View>
      }
    >
      <ChoiceChips label="Vouchers" value={tab} onChange={pickTab} options={tabs} testID="vl-tab" />
      {problem ? <ErrorBanner message={problem} /> : null}

      {tab === 'general' ? (<>
        {ledgerUser ? <ChoiceChips label="Show" value={general} onChange={(v) => { setGeneral(v as GeneralView); setAdding(false); }} options={generalViews} testID="vl-view" /> : null}
        {general === 'mine' ? <MyVouchersTable /> : null}
        {general === 'all' && canSeeExpenseReport(user) ? <AllVouchersTable projects={projects} /> : null}
        {officeLedger ? <LedgerPanel key="office" scope={OFFICE} projects={projects} cats={cats} adding={adding} onAdding={setAdding} /> : null}
      </>) : null}

      {tab === 'project' ? (<>
        {starting ? <ProjectVoucherStart onCancel={() => setStarting(false)} onContinue={(pick) => { setStarting(false); navigation.navigate('NewExpense', pick); }} /> : null}
        {projectLedger ? (<>
          <ChoiceChips label="Project" value={scope} onChange={(v) => { setScope(v); setAdding(false); }} options={[{ value: ALL_PROJECTS, label: 'All projects' }, ...projects]} testID="vl-scope" />
          {scope !== ALL_PROJECTS && sites.length > 1 ? <ChoiceChips label="Site" value={siteId} onChange={setSiteId} options={[{ value: '', label: 'All sites' }, ...sites.map((x) => ({ value: x.id, label: x.name }))]} testID="vl-site" /> : null}
          {adding && scope !== ALL_PROJECTS && !siteId && sites.length > 1 ? <Text style={s.muted}>No site chosen: the entry goes to the project&apos;s main site.</Text> : null}
          <LedgerPanel key={`${scope}:${siteId}`} scope={scope} siteId={siteId} projects={projects} cats={cats} adding={adding} onAdding={setAdding} />
        </>) : <MyVouchersTable />}
      </>) : null}

      {tab === 'lp' ? <LocalPurchasesTable /> : null}
    </AppScreen>
  );
}
