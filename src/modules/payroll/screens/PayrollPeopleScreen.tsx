import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatMoney, parseNumber, todayLocal } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { PAY_TYPE_LABEL, payrollApi, type Employee, type PayType } from '../payrollApi';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { formatDate } from '../../../shared/format';

type Props = NativeStackScreenProps<RootStackParamList, 'PayrollPeople'>;
const empty = { payType: 'daily' as PayType, rate: '', otRatePerHour: '0', fixedAllowance: '0', employeeCode: '', tallyLedger: '', effectiveFrom: '', allocation: '' };
const today = () => todayLocal();
const COLS: Column<Employee>[] = [
  { key: 'name', label: 'Name', width: 180, render: (e) => e.user.name, sort: (e) => e.user.name },
  { key: 'code', label: 'Emp. code', width: 110, render: (e) => e.profile?.employeeCode || '—', sort: (e) => e.profile?.employeeCode },
  { key: 'type', label: 'Paid by', width: 110, render: (e) => (e.profile ? PAY_TYPE_LABEL[e.profile.payType] : 'No pay details'), sort: (e) => e.profile?.payType ?? '' },
  { key: 'rate', label: 'Rate', width: 120, align: 'right', render: (e) => (e.profile ? formatMoney(e.profile.rate) : '—'), csv: (e) => e.profile?.rate ?? '', sort: (e) => e.profile?.rate ?? 0 },
  { key: 'ot', label: 'OT / hour', width: 110, align: 'right', render: (e) => (e.profile?.otRatePerHour ? formatMoney(e.profile.otRatePerHour) : '—'), csv: (e) => e.profile?.otRatePerHour ?? 0 },
  { key: 'allow', label: 'Allowance / month', width: 140, align: 'right', render: (e) => (e.profile?.fixedAllowance ? formatMoney(e.profile.fixedAllowance) : '—'), csv: (e) => e.profile?.fixedAllowance ?? 0 },
  { key: 'from', label: 'Effective from', width: 120, render: (e) => (e.profile?.effectiveFrom ? formatDate(e.profile.effectiveFrom) : '—'), sort: (e) => e.profile?.effectiveFrom ?? '' },
  { key: 'adv', label: 'Advance due', width: 120, align: 'right', render: (e) => (e.advanceOutstanding ? formatMoney(e.advanceOutstanding) : '—'), csv: (e) => e.advanceOutstanding ?? 0, sort: (e) => e.advanceOutstanding ?? 0, total: (rs) => formatMoney(rs.reduce((t, e) => t + (e.advanceOutstanding ?? 0), 0)) },
];

export function PayrollPeopleScreen({ navigation }: Props) {
  const [rows, setRows] = useState<Employee[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [adv, setAdv] = useState({ amount: '', date: today(), note: '' });
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await payrollApi.employees());
      projectApi.list().then(setProjects).catch(() => undefined);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const open = (e: Employee) => {
    setOpenId(openId === e.user.id ? null : e.user.id);
    setForm(e.profile ? { payType: e.profile.payType, rate: String(e.profile.rate), otRatePerHour: String(e.profile.otRatePerHour), fixedAllowance: String(e.profile.fixedAllowance), employeeCode: e.profile.employeeCode, tallyLedger: e.profile.tallyLedger, effectiveFrom: e.profile.effectiveFrom ?? '', allocation: e.profile.allocation.map((a) => `${projects.find((p) => p.id === a.projectId)?.code ?? a.projectId}:${a.pct}`).join(', ') } : empty);
    setAdv({ amount: '', date: today(), note: '' });
    setError('');
    setMessage('');
  };

  const save = async (userId: string) => {
    setError('');
    const rate = parseNumber(form.rate);
    const ot = parseNumber(form.otRatePerHour);
    const allow = parseNumber(form.fixedAllowance);
    if (rate === null || rate < 0) return setError('Enter the pay rate');
    if (ot === null || allow === null) return setError('Enter 0 if there is no overtime rate or allowance');
    // Allocation is typed as "P-001:60, P-002:40" (project code or id, then the percentage).
    const allocation: { projectId: string; pct: number }[] = [];
    for (const part of form.allocation.split(',').map((x) => x.trim()).filter(Boolean)) {
      const [code, pctText] = part.split(':').map((x) => x.trim());
      const project = projects.find((p) => p.code === code || p.id === code);
      const pct = parseNumber(pctText ?? '');
      if (!project || pct === null) return setError(`Allocation "${part}" should be like P-001:60`);
      allocation.push({ projectId: project.id, pct });
    }
    if (allocation.reduce((s, a) => s + a.pct, 0) > 100) return setError('Allocation adds up to more than 100%');
    setBusy('save');
    try {
      await payrollApi.setProfile(userId, { payType: form.payType, rate, otRatePerHour: ot, fixedAllowance: allow, employeeCode: form.employeeCode.trim() || undefined, tallyLedger: form.tallyLedger.trim() || undefined, effectiveFrom: form.effectiveFrom.trim() || undefined, allocation });
      setMessage('Pay details saved.');
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    }
    setBusy('');
  };

  const giveAdvance = async (userId: string) => {
    setError('');
    const amount = parseNumber(adv.amount);
    if (!amount || amount <= 0) return setError('Enter the advance amount');
    setBusy('adv');
    try {
      await payrollApi.addAdvance({ userId, amount, date: adv.date, note: adv.note.trim() || undefined });
      setMessage(`Advance of ${formatMoney(amount)} recorded. It will be recovered in the next payroll.`);
      setAdv({ amount: '', date: today(), note: '' });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    }
    setBusy('');
  };

  const [q, setQ] = useState('');
  const sel = rows?.find((x) => x.user.id === openId) ?? null;
  const rateLabel = { monthly: 'Salary per month ₹', daily: 'Wage per day ₹', hourly: 'Pay per hour ₹' }[form.payType];
  return (
    <AppScreen title="People & pay rates" subtitle="How each person is paid. People without pay details are not in payroll." onBack={() => navigation.navigate('Payroll')} testID="payroll-people-screen">
      {loadError ? <ErrorState message={loadError} onRetry={load} /> : null}
      {!rows && !loadError ? <ActivityIndicator /> : null}
      {sel ? (
        <View style={styles.card} testID="pp-edit">
          <Text style={styles.title}>{sel.user.name}</Text>
          <ChoiceChips label="Paid by" value={form.payType} onChange={(v) => setForm({ ...form, payType: v as PayType })} testID="pp-type"
            options={(['monthly', 'daily', 'hourly'] as PayType[]).map((t) => ({ value: t, label: PAY_TYPE_LABEL[t] }))} />
          <View style={styles.row}>
            <View style={styles.cell}><TextField label={rateLabel} value={form.rate} onChangeText={(v) => setForm({ ...form, rate: v })} testID="pp-rate" /></View>
            <View style={styles.cell}><TextField label="Overtime ₹ per hour (0 = none)" value={form.otRatePerHour} onChangeText={(v) => setForm({ ...form, otRatePerHour: v })} testID="pp-ot" /></View>
            <View style={styles.cell}><TextField label="Fixed allowance ₹ / month" value={form.fixedAllowance} onChangeText={(v) => setForm({ ...form, fixedAllowance: v })} testID="pp-allow" /></View>
          </View>
          <View style={styles.row}>
            <View style={styles.cell}><TextField label="Employee code (optional)" value={form.employeeCode} onChangeText={(v) => setForm({ ...form, employeeCode: v })} testID="pp-code" /></View>
            <View style={styles.cell}><TextField label="Tally ledger name (optional)" value={form.tallyLedger} onChangeText={(v) => setForm({ ...form, tallyLedger: v })} placeholder={sel.user.name} testID="pp-ledger" /></View>
          </View>
          <View style={styles.row}>
            <View style={styles.cell}><TextField label="Effective from (YYYY-MM-DD, blank = today)" value={form.effectiveFrom} onChangeText={(v) => setForm({ ...form, effectiveFrom: v })} testID="pp-effective" /></View>
            <View style={styles.cell}><TextField label="Salary split by project, e.g. P-001:60, P-002:40" value={form.allocation} onChangeText={(v) => setForm({ ...form, allocation: v })} placeholder="Blank = by attendance" testID="pp-allocation" /></View>
          </View>
          <Button title="Save pay details" onPress={() => save(sel.user.id)} loading={busy === 'save'} testID="pp-save" style={styles.self} />
          {sel.profile?.history.length ? (
            <View testID="pp-history">
              <Text style={styles.sub}>Salary versions</Text>
              {[...sel.profile.history].reverse().map((h, i) => <Text key={i} style={styles.muted}>From {formatDate(h.effectiveFrom)}: {PAY_TYPE_LABEL[h.payType]} {formatMoney(h.rate)}{h.otRatePerHour ? ` · OT ${formatMoney(h.otRatePerHour)}/h` : ''}{h.fixedAllowance ? ` · allowance ${formatMoney(h.fixedAllowance)}` : ''}</Text>)}
            </View>
          ) : null}
          <Text style={styles.sub}>Give an advance</Text>
          <View style={styles.row}>
            <View style={styles.cell}><TextField label="Amount ₹" value={adv.amount} onChangeText={(v) => setAdv({ ...adv, amount: v })} testID="pp-adv-amount" /></View>
            <View style={styles.cell}><TextField label="Date (YYYY-MM-DD)" value={adv.date} onChangeText={(v) => setAdv({ ...adv, date: v })} testID="pp-adv-date" /></View>
            <View style={styles.cell}><TextField label="Note" value={adv.note} onChangeText={(v) => setAdv({ ...adv, note: v })} testID="pp-adv-note" /></View>
          </View>
          <Button title="Record advance" variant="outline" onPress={() => giveAdvance(sel.user.id)} loading={busy === 'adv'} testID="pp-adv-save" style={styles.self} />
          {error ? <ErrorBanner message={error} testID="pp-error" /> : null}
          {message ? <Text style={styles.ok} testID="pp-message">{message}</Text> : null}
        </View>
      ) : null}
      {rows ? (
        <DataTable
          columns={[...COLS, { key: 'act', label: '', width: 150, noExport: true, render: (e) => <Button title={openId === e.user.id ? 'Close' : e.profile ? 'Edit pay' : 'Add pay details'} variant="ghost" onPress={() => open(e)} testID={`pp-open-${e.user.name}`} /> }]}
          rows={rows} keyOf={(e) => e.user.id} serial testID="pp-table" rowTestID={(e) => `pp-${e.user.name}`} search={q}
          toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="Name or employee code" testID="pp-search" />}
          empty="Nobody to pay yet." exportName="People and pay rates" footLabel="Total"
        />
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  cell: { flex: 1, minWidth: 160 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: spacing.sm },
  muted: { fontSize: 13, color: colors.textMuted },
  ok: { fontSize: 14, color: colors.success, fontWeight: '700' },
  self: { alignSelf: 'flex-start' },
});
