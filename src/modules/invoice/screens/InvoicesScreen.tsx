import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatDate, formatMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { CompanyLogo } from '../components/CompanyLogo';
import { PAYMENT_BADGE } from '../../billing/RaAbstractTab';
import type { PaymentStatus } from '../../billing/billingApi';
import { invoiceApi, STATUS_LABEL, STATUS_TONE, type Billing, type Invoice } from '../invoiceApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Invoices'>;
// Phase 5: paid / part paid / unpaid, as the server works it out for the RA abstract.
const payOf = (i: Invoice): PaymentStatus => ((i.outstanding ?? 0) <= 0.5 ? 'paid' : (i.received ?? 0) + (i.tds ?? 0) + (i.allocated ?? 0) > 0 ? 'part_paid' : 'unpaid');
const sum = (rs: Invoice[], f: (i: Invoice) => number) => formatMoney(rs.reduce((s, i) => s + (i.status === 'cancelled' ? 0 : f(i)), 0));
const COLS: Column<Invoice>[] = [
  { key: 'label', label: 'Invoice no.', width: 130, render: (i) => i.label, sort: (i) => i.label },
  { key: 'date', label: 'Date', width: 110, render: (i) => formatDate(i.invoiceDate), sort: (i) => i.invoiceDate },
  { key: 'project', label: 'Project', width: 200, render: (i) => `${i.project.code ?? ''} ${i.project.name ?? ''}`.trim(), sort: (i) => i.project.code },
  { key: 'client', label: 'Client', width: 180, render: (i) => i.client.name, sort: (i) => i.client.name },
  { key: 'taxable', label: 'Taxable', width: 120, align: 'right', render: (i) => formatMoney(i.taxable), csv: (i) => i.taxable, sort: (i) => i.taxable, total: (rs) => sum(rs, (i) => i.taxable) },
  { key: 'gst', label: 'GST', width: 110, align: 'right', render: (i) => formatMoney(i.cgst + i.sgst + i.igst), csv: (i) => i.cgst + i.sgst + i.igst, total: (rs) => sum(rs, (i) => i.cgst + i.sgst + i.igst) },
  { key: 'total', label: 'Total', width: 130, align: 'right', render: (i) => formatMoney(i.total), csv: (i) => i.total, sort: (i) => i.total, total: (rs) => sum(rs, (i) => i.total) },
  { key: 'outstanding', label: 'Outstanding', width: 130, align: 'right', render: (i) => (i.status === 'issued' ? formatMoney(i.outstanding ?? 0) : '—'), csv: (i) => (i.status === 'issued' ? i.outstanding ?? 0 : ''), sort: (i) => i.outstanding ?? 0, total: (rs) => sum(rs, (i) => (i.status === 'issued' ? i.outstanding ?? 0 : 0)) },
  { key: 'status', label: 'Status', width: 110, render: (i) => <StatusChip label={STATUS_LABEL[i.status]} tone={STATUS_TONE[i.status]} />, csv: (i) => STATUS_LABEL[i.status], search: (i) => STATUS_LABEL[i.status], sort: (i) => i.status },
  { key: 'payment', label: 'Payment', width: 110, render: (i) => (i.status === 'issued' ? <StatusChip label={PAYMENT_BADGE[payOf(i)].label} tone={PAYMENT_BADGE[payOf(i)].tone} testID={`inv-pay-${i.label}`} /> : '—'), csv: (i) => (i.status === 'issued' ? PAYMENT_BADGE[payOf(i)].label : ''), search: (i) => (i.status === 'issued' ? PAYMENT_BADGE[payOf(i)].label : '') },
];
const FIELDS: [Exclude<keyof Billing, 'hasLogo'>, string][] = [['legalName', 'Company legal name'], ['address', 'Address'], ['gstin', 'Our GSTIN'], ['state', 'State'], ['email', 'Email'], ['bankName', 'Bank'], ['bankAccount', 'Account no.'], ['ifsc', 'IFSC'], ['invoicePrefix', 'Invoice number prefix'], ['terms', 'Terms printed on invoice']];

export function InvoicesScreen({ navigation }: Props) {
  const [rows, setRows] = useState<Invoice[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [newFor, setNewFor] = useState('');
  const [billing, setBilling] = useState<Billing | null>(null);
  const [showBilling, setShowBilling] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [saved, setSaved] = useState('');
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [i, p, b] = await Promise.all([invoiceApi.list(), projectApi.list(), invoiceApi.billing()]);
      setRows(i);
      setProjects(p.filter((x) => x.status !== 'closed'));
      setBilling(b);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const saveBilling = async () => {
    if (!billing) return;
    setError('');
    try {
      setBilling(await invoiceApi.setBilling(billing));
      setSaved('Company billing details saved.');
    } catch (e) {
      setError(e instanceof ApiError ? [e.message, ...e.details.map((d) => d.message)].join(' - ') : 'Something went wrong');
    }
  };

  return (
    <AppScreen title="Client invoices" subtitle="Bill delivered lots or installed work from the BOQ" onBack={() => navigation.navigate('Dashboard')} testID="invoices-screen">
      <HubTabs hub="finance" />
      <View style={styles.box}>
        <Text style={styles.title}>New invoice</Text>
        {projects.length ? <ChoiceChips label="Project" value={newFor} onChange={setNewFor} testID="inv-new-project" options={projects.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }))} /> : <Text style={styles.muted}>No open projects.</Text>}
        <Button title="+ Create invoice" onPress={() => newFor && navigation.navigate('InvoiceForm', { projectId: newFor })} disabled={!newFor} testID="inv-new" style={styles.self} />
      </View>
      <Button title="Company billing details" variant="ghost" onPress={() => setShowBilling((x) => !x)} testID="inv-billing-toggle" style={styles.self} />
      {showBilling && billing ? (
        <View style={styles.box}>
          {FIELDS.map(([k, label]) => <TextField key={k} label={label} value={billing[k]} onChangeText={(v) => setBilling({ ...billing, [k]: v })} testID={`bill-${k}`} />)}
          <CompanyLogo billing={billing} onChange={setBilling} />
          {error ? <ErrorBanner message={error} /> : null}
          <Button title="Save" onPress={saveBilling} testID="bill-save" style={styles.self} />
          {saved ? <Text style={styles.ok}>{saved}</Text> : null}
        </View>
      ) : null}
      {loadError ? <ErrorState message={loadError} onRetry={load} /> : null}
      {!rows && !loadError ? <ActivityIndicator /> : null}
      {rows ? <DataTable columns={COLS} rows={rows} keyOf={(i) => i.id} serial search={q} toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="Invoice no., project, client" testID="inv-search" />} testID="inv-table" rowTestID={(i) => `inv-row-${i.label}`} onRowPress={(i) => navigation.navigate('InvoiceDetail', { id: i.id })} empty="No invoices yet" exportName="Client invoices" footLabel="Total" /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  ok: { fontSize: 14, color: colors.success, fontWeight: '700' },
  self: { alignSelf: 'flex-start' },
});
