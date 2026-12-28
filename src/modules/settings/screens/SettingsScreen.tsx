import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { api } from '../../../shared/api/apiClient';
import { can, canSeeApprovals, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, List, Panel, Two, useWide, WideField } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { formatDate, parseNumber } from '../../../shared/format';
import { colors, radius } from '../../../shared/designSystem';
import type { User } from '../../auth/types';
import { DepartmentsCard } from '../../department/DepartmentsCard';
import { useAction, useData } from '../../inventory/ui';
import { invoiceApi, type Billing } from '../../invoice/invoiceApi';
import { DateBox } from '../../team/components/DateBox';
import { DAYS, settingsApi, type CompanySettings, type Holiday } from '../settingsApi';
import { PayrollPolicy } from './PayrollPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;
type Form = { shift: string; radius: string; breakMin: string; offs: number[]; holidays: Holiday[]; name: string; address: string };
const LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SEVERAL = 'several';

const formOf = (d: CompanySettings, b: Billing | null): Form => ({ shift: String(d.shiftHours), radius: String(d.attendance.defaultRadiusM), breakMin: String(d.attendance.breakMinutes), offs: d.attendance.weeklyOffs, holidays: d.attendance.holidays, name: b?.legalName ?? '', address: b?.address ?? '' });

// Company settings (settings.manage). One Save for the page; on a phone the page is a list and the form opens from it.
export function SettingsScreen({ navigation }: Props) {
  const { user, signOut, setCurrentUser } = useAuth();
  const phone = !useWide(700);
  const wide = useWide(1000);
  const fetcher = useCallback(() => settingsApi.get(), []);
  const { data, error, reload } = useData(fetcher);
  const [bill, setBill] = useState<Billing | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saved, setSaved] = useState(false);
  const [several, setSeveral] = useState(false);
  const [editing, setEditing] = useState(false); // phone: the working day form is open
  const [open, setOpen] = useState<'' | 'departments' | 'payroll'>('');
  const { busy, problem, run, setProblem } = useAction(() => void reload());

  useEffect(() => { invoiceApi.billing().then(setBill).catch(() => setBill(null)); }, []);
  // Filled once, so that a change saved in a window does not wipe what is typed on the page.
  useEffect(() => { if (data) { setForm((f) => f ?? formOf(data, null)); setSeveral((x) => x || data.attendance.weeklyOffs.length > 1); } }, [data]);
  useEffect(() => { if (data && bill) setForm((f) => (f ? { ...f, name: bill.legalName, address: bill.address } : f)); }, [bill, Boolean(data)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <AppScreen title="Settings" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data || !form) return <AppScreen title="Settings" onBack={() => navigation.navigate('Dashboard')} testID="settings-screen"><ActivityIndicator /></AppScreen>;
  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => { setSaved(false); setForm((f) => (f ? { ...f, [k]: v } : f)); };

  const save = async () => {
    const shiftHours = parseNumber(form.shift); const defaultRadiusM = parseNumber(form.radius); const breakMinutes = parseNumber(form.breakMin);
    if (shiftHours == null || shiftHours < 1 || shiftHours > 16) return setProblem('Hours of the working day: 1 to 16');
    if (breakMinutes == null || breakMinutes < 0 || breakMinutes > 240) return setProblem('Break: 0 to 240 minutes');
    if (defaultRadiusM == null || defaultRadiusM < 50 || defaultRadiusM > 2000) return setProblem('Check in within: 50 to 2000 metres');
    if (bill && !form.name.trim()) return setProblem('Enter the company name');
    const ok = await run('save', async () => {
      await settingsApi.update({ shiftHours, attendance: { defaultRadiusM, breakMinutes, weeklyOffs: form.offs, holidays: form.holidays } });
      if (bill && (form.name !== bill.legalName || form.address !== bill.address)) setBill(await invoiceApi.setBilling({ ...bill, legalName: form.name.trim(), address: form.address.trim() }));
    });
    if (ok) { setSaved(true); setEditing(false); }
    return undefined;
  };
  const prefer = (body: Partial<Pick<User, 'emailNotifications' | 'notificationSound'>>) => void run('prefer', async () => setCurrentUser(await api<User>('/auth/me/preferences', { method: 'PATCH', body })));

  const toggleDay = (i: number) => set('offs')(form.offs.includes(i) ? form.offs.filter((x) => x !== i) : [...form.offs, i].sort());
  const workingDay = (
    <Panel title="Working Day" testID="settings-attendance">
      <FormGrid>
        <TextField label="Hours" value={form.shift} onChangeText={set('shift')} inputMode="decimal" testID="set-shift" />
        <TextField label="Break, In Minutes" value={form.breakMin} onChangeText={set('breakMin')} inputMode="numeric" testID="set-break" />
        <TextField label="Check In Within, In Metres" value={form.radius} onChangeText={set('radius')} inputMode="numeric" testID="set-radius" />
        <SelectField label="Weekly Off" value={several ? SEVERAL : String(form.offs[0] ?? 'none')} testID="set-off"
          onChange={(v) => { setSeveral(v === SEVERAL); if (v !== SEVERAL) set('offs')(v === 'none' ? [] : [Number(v)]); }}
          options={[...LONG.map((label, i) => ({ value: String(i), label })), { value: SEVERAL, label: 'More Than One Day' }, { value: 'none', label: 'No Weekly Off' }]} />
        {several ? <WideField><View style={styles.days}>{DAYS.map((d, i) => { const on = form.offs.includes(i); return <Button key={d} title={on ? `${d} ✓` : d} variant="outline" onPress={() => toggleDay(i)} style={on ? styles.dayOn : styles.day} testID={`off-${d}`} />; })}</View></WideField> : null}
      </FormGrid>
    </Panel>
  );
  const company = bill ? (
    <Panel title="Company" note="Printed on bills and other papers">
      <TextField label="Name" value={form.name} onChangeText={set('name')} maxLength={160} testID="set-company-name" />
      <TextField label="Address" value={form.address} onChangeText={set('address')} maxLength={400} multiline style={styles.address} testID="set-company-address" />
    </Panel>
  ) : null;
  const holidays = <Holidays items={form.holidays} onChange={set('holidays')} onProblem={setProblem} />;

  const links = [
    { title: 'Who Is Responsible', go: () => navigation.navigate('Responsible') },
    { title: 'Units', go: () => navigation.navigate('Units') },
    { title: 'Expense Types', go: () => navigation.navigate('ExpenseCategories') },
    { title: 'Departments', go: () => setOpen('departments') },
    { title: 'Payroll Rules', go: () => setOpen('payroll') },
    ...(can(user, PERMS.APPROVAL_MANAGE) ? [{ title: 'Approval Rules', go: () => navigation.navigate('ApprovalSettings') }] : []),
  ];
  const windows = (
    <>
      {open === 'departments' ? <Dialog title="Departments" help="Used for people and for approvals." onClose={() => setOpen('')} footer={<Button title="Close" variant="outline" onPress={() => setOpen('')} />}><DepartmentsCard title="" /></Dialog> : null}
      {open === 'payroll' ? (
        <Dialog title="Payroll Rules" width={720} onClose={() => setOpen('')} testID="settings-payroll-window" footer={<Button title="Close" variant="outline" onPress={() => setOpen('')} />}>
          <View style={styles.between} testID="settings-modules">
            <View style={styles.flex}><Two title={data.features.payroll ? 'Payroll is on' : 'Payroll is off'} sub="When it is off, nobody sees payroll and payslips. Attendance stays on." /></View>
            <Button title={data.features.payroll ? 'Switch Off' : 'Switch On'} variant="outline" loading={busy === 'payroll'} testID="toggle-payroll" onPress={() => void run('payroll', () => settingsApi.update({ features: { payroll: !data.features.payroll } }))} />
          </View>
          <PayrollPolicy data={data} busy={busy} run={run} setProblem={setProblem} />
          {problem ? <ErrorBanner message={problem} /> : null}
        </Dialog>
      ) : null}
    </>
  );
  const messages = <>{problem && !open ? <ErrorBanner message={problem} testID="settings-problem" /> : null}{saved ? <Text style={styles.ok} testID="settings-saved">Settings are saved.</Text> : null}</>;
  const saveButton = <Button title="Save" onPress={() => void save()} loading={busy === 'save'} style={phone ? styles.flex : undefined} testID="save-attendance" />;

  if (phone && editing) {
    return (
      <AppScreen key="form" title="Working Day" help="Working hours, holidays and company details." onBack={() => { setForm(formOf(data, bill)); setProblem(''); setEditing(false); }} footer={saveButton} testID="settings-screen">
        {messages}{workingDay}{holidays}{company}
      </AppScreen>
    );
  }
  if (phone) {
    const change = (title: string, go: () => void, testID: string) => <Button title={title} variant="outline" onPress={go} testID={testID} />;
    const onOff = (on: boolean) => <StatusChip label={on ? 'On' : 'Off'} tone={on ? 'success' : 'neutral'} />;
    const sound = user?.notificationSound !== false; const mail = user?.emailNotifications !== false;
    return (
      <AppScreen title="Settings" help="Your phone, password and company" onBack={() => navigation.navigate('Dashboard')} footer={<Button title="Sign Out" variant="outline" onPress={() => void signOut()} style={styles.flex} testID="settings-signout" />} testID="settings-screen">
        {messages}
        <List items={[
          { key: 'sound', title: 'Sound For New Messages', right: onOff(sound), onPress: () => prefer({ notificationSound: !sound }), testID: 'settings-sound' },
          { key: 'mail', title: 'Email Messages', right: onOff(mail), onPress: () => prefer({ emailNotifications: !mail }), testID: 'settings-mail' },
          ...(canSeeApprovals(user) ? [{ key: 'behalf', title: 'Who Works On My Behalf', sub: 'When you are on leave', right: change('Change', () => navigation.navigate('Delegations'), 'settings-behalf') }] : []),
          { key: 'password', title: 'Password', sub: 'Type the new one two times', right: change('Change', () => navigation.navigate('ChangePassword'), 'settings-password') },
        ]} />
        <List title="Company" items={[links[0], { title: 'Working Day And Holidays', go: () => { setSaved(false); setEditing(true); } }, ...links.slice(1)].map((l) => ({ key: l.title, title: l.title, right: change('Open', l.go, `settings-${l.title.toLowerCase().replace(/ /g, '-')}`) }))} />
        {windows}
      </AppScreen>
    );
  }
  return (
    <AppScreen title="Settings" onBack={() => navigation.navigate('Dashboard')} right={saveButton} testID="settings-screen">
      {messages}
      <View style={wide ? styles.pair : styles.stack}>
        <View style={wide ? styles.half : styles.stack}>{workingDay}{company}</View>
        <View style={wide ? styles.half : styles.stack}>
          {holidays}
          <Panel title="More Settings">
            <View style={styles.grid}>
              {[...links, { title: 'Change Password', go: () => navigation.navigate('ChangePassword') }, { title: 'Sign Out', go: () => void signOut() }]
                .map((l) => <Button key={l.title} title={l.title} variant="outline" onPress={l.go} style={styles.gridItem} testID={`settings-${l.title.toLowerCase().replace(/ /g, '-')}`} />)}
            </View>
          </Panel>
        </View>
      </View>
      {windows}
    </AppScreen>
  );
}

function Holidays({ items, onChange, onProblem }: { items: Holiday[]; onChange: (v: Holiday[]) => void; onProblem: (m: string) => void }) {
  const [add, setAdd] = useState<Holiday | null>(null);
  const save = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(add!.date)) return onProblem('Choose the date of the holiday');
    if (!add!.name.trim()) return onProblem('Enter the name of the holiday');
    onProblem('');
    onChange([...items.filter((x) => x.date !== add!.date), { date: add!.date, name: add!.name.trim() }].sort((a, b) => a.date.localeCompare(b.date)));
    return setAdd(null);
  };
  return (
    <Panel title="Holidays" right={add ? undefined : <Button title="Add" icon="plus" variant="outline" onPress={() => setAdd({ date: '', name: '' })} testID="holiday-open" />}>
      {items.length || add ? null : <Text style={styles.muted}>No holiday is added yet.</Text>}
      {items.map((h) => (
        <View key={h.date} style={styles.between} testID={`holiday-${h.date}`}>
          <View style={styles.flex}><Two title={h.name} sub={formatDate(h.date)} /></View>
          <Button title="Remove" variant="outline" onPress={() => onChange(items.filter((x) => x.date !== h.date))} testID={`holiday-remove-${h.date}`} />
        </View>
      ))}
      {add ? (
        <>
          <FormGrid>
            <TextField label="Holiday" value={add.name} onChangeText={(name) => setAdd({ ...add, name })} maxLength={80} testID="holiday-name" />
            <DateBox label="Date" value={add.date} onChange={(date) => setAdd({ ...add, date })} testID="holiday-date" />
          </FormGrid>
          <View style={styles.end}><Button title="Cancel" variant="outline" onPress={() => setAdd(null)} /><Button title="Add Holiday" variant="outline" onPress={save} testID="holiday-add" /></View>
        </>
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  stack: { gap: 14 },
  half: { flex: 1, gap: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridItem: { flexGrow: 1, flexBasis: '45%' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
  end: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: { paddingHorizontal: 10 },
  dayOn: { paddingHorizontal: 10, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  address: { minHeight: 74, paddingTop: 10, textAlignVertical: 'top', borderRadius: radius.md },
  muted: { fontSize: 14, color: colors.textMuted },
  ok: { fontSize: 15, color: colors.success, fontWeight: '600' },
});
