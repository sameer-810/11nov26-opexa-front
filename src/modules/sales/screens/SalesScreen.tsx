import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatDate, formatMoney, todayLocal } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { TextField } from '../../../shared/ui/TextField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { salesApi, STAGE_LABEL, STAGE_TONE, type Lead, type Summary } from '../salesApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Sales'>;
const due = (l: Lead) => (l.followUpDue ? `Follow up ${l.nextFollowUp && l.nextFollowUp < todayLocal() ? `(due ${formatDate(l.nextFollowUp)})` : 'today'}` : '');
const value = (l: Lead) => l.quotedValue || l.estValue || 0;
const COLS: Column<Lead>[] = [
  { key: 'number', label: 'EN no.', width: 100, render: (l) => l.number, sort: (l) => l.number },
  { key: 'client', label: 'Client', width: 200, render: (l) => l.clientName, sort: (l) => l.clientName },
  { key: 'contact', label: 'Contact', width: 170, render: (l) => [l.contactName, l.phone].filter(Boolean).join(' · ') },
  { key: 'req', label: 'Requirement', width: 220, render: (l) => l.requirement ?? '' },
  { key: 'status', label: 'Stage', width: 130, render: (l) => <StatusChip label={STAGE_LABEL[l.status]} tone={STAGE_TONE[l.status]} />, csv: (l) => STAGE_LABEL[l.status], search: (l) => STAGE_LABEL[l.status], sort: (l) => l.status },
  { key: 'follow', label: 'Follow-up', width: 170, render: (l) => (l.followUpDue ? <StatusChip label={due(l)} tone="danger" /> : l.nextFollowUp ? formatDate(l.nextFollowUp) : '—'), csv: (l) => due(l) || l.nextFollowUp || '', sort: (l) => l.nextFollowUp ?? '' },
  { key: 'value', label: 'Value', width: 140, align: 'right', render: (l) => (l.quotedValue ? `Quoted ${formatMoney(l.quotedValue)}` : l.estValue ? `Est. ${formatMoney(l.estValue)}` : '—'), csv: value, sort: value, total: (rs) => formatMoney(rs.reduce((s, l) => s + value(l), 0)) },
  { key: 'owner', label: 'Owner', width: 140, render: (l) => l.owner?.name ?? '' },
];
const FILTERS = [{ value: 'open', label: 'Open' }, { value: 'due', label: 'Follow-up due' }, { value: 'won', label: 'Won' }, { value: 'lost', label: 'Lost' }, { value: '', label: 'All' }];

export function SalesScreen({ navigation }: Props) {
  const [filter, setFilter] = useState('open');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Lead[] | null>(null);
  const [sum, setSum] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      const [l, s] = await Promise.all([salesApi.leads(filter === 'due' ? { due: true, q } : { status: filter, q }), salesApi.summary()]);
      setRows(l);
      setSum(s);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [filter, q]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const Stat = ({ label, value, testID, warn }: { label: string; value: string; testID: string; warn?: boolean }) => (
    <View style={styles.stat} testID={testID}><Text style={styles.statLabel}>{label}</Text><Text style={[styles.statValue, warn && styles.warn]}>{value}</Text></View>
  );

  return (
    <AppScreen title="Sales" subtitle="Enquiries, quotations and follow-ups" onBack={() => navigation.navigate('Dashboard')} testID="sales-screen">
      <HubTabs hub="finance" />
      {sum ? (
        <View style={styles.stats}>
          <Stat label="Open enquiries" value={`${sum.openCount} · ${formatMoney(sum.openValue)}`} testID="sl-open" />
          <Stat label="Follow-ups due" value={String(sum.followUpsDue)} testID="sl-due" warn={sum.followUpsDue > 0} />
          <Stat label="Won this month" value={formatMoney(sum.wonThisMonth)} testID="sl-won" />
          <Stat label="Win rate" value={sum.winRatePct === null ? '—' : `${sum.winRatePct}%`} testID="sl-rate" />
        </View>
      ) : null}
      <View style={styles.row}>
        <Button title="New enquiry" onPress={() => navigation.navigate('NewLead')} testID="sl-new" />
      </View>
      <ChoiceChips label="Show" options={FILTERS} value={filter} onChange={(v) => { setRows(null); setFilter(v); }} testID="sl-filter" />
      <TextField label="Search" value={q} onChangeText={setQ} placeholder="Client, contact, phone, EN number" testID="sl-search" />
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!rows && !error ? <ActivityIndicator /> : null}
      {rows ? <DataTable columns={COLS} rows={rows} keyOf={(l) => l.id} serial testID="sl-table" rowTestID={(l) => `sl-row-${l.number}`} onRowPress={(l) => navigation.navigate('LeadDetail', { id: l.id })} empty="No enquiries here" exportName="Sales enquiries" footLabel="Total" /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stat: { flexGrow: 1, minWidth: 150, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 2 },
  statLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  statValue: { fontSize: 18, fontWeight: '800', color: colors.text },
  warn: { color: colors.danger },
});
