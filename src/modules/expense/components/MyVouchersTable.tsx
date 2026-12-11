import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatMoney } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { s, useData } from '../../inventory/ui';
import { expenseApi, STATUS_LABEL, statusTone, type Expense } from '../expenseApi';

const project = (e: Expense) => (e.projectCode ? `${e.projectCode} ${e.projectName ?? ''}`.trim() : 'Office');
const COLS: Column<Expense>[] = [
  { key: 'number', label: 'Voucher no.', width: 110, render: (e) => e.number ?? 'Draft', sort: (e) => e.number, search: (e) => e.number },
  { key: 'date', label: 'Date', width: 100, render: (e) => formatDate(e.date), sort: (e) => e.date },
  { key: 'category', label: 'Category', width: 130, render: (e) => e.category, sort: (e) => e.category, search: (e) => e.category },
  { key: 'project', label: 'Project', width: 160, render: project, sort: project, search: project },
  { key: 'note', label: 'Description', width: 200, render: (e) => e.note, search: (e) => e.note },
  { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (e) => formatMoney(e.amount), sort: (e) => e.amount, total: (rows) => formatMoney(rows.reduce((a, e) => a + (e.status === 'void' ? 0 : e.amount), 0)) },
  {
    key: 'status', label: 'Status', width: 220, sort: (e) => e.status, search: (e) => STATUS_LABEL[e.status],
    render: (e) => (
      <View style={s.list}>
        <StatusChip label={STATUS_LABEL[e.status]} tone={statusTone(e.status)} />
        {e.status === 'sent_back' ? <Text style={s.warn}>Sent back: {e.reviewComment} — tap to edit and resubmit</Text> : null}
      </View>
    ),
  },
  { key: 'paid', label: 'Payment', width: 140, render: (e) => (e.payment ? `${e.payment.mode.toUpperCase()} ${formatDate(e.payment.paidDate)}` : '—') },
  { key: 'receipts', label: 'Receipts', width: 80, align: 'right', render: (e) => String(e.attachments.length) },
];

// The signed-in employee's own expense vouchers; a tap opens the voucher (sent-back ones are edited and resubmitted).
export function MyVouchersTable() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const fetcher = useCallback(() => expenseApi.mine(), []);
  const { data, error, reload } = useData(fetcher);
  const [q, setQ] = useState('');
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  return (
    <View style={s.list} testID="my-expenses-screen">
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {data?.length === 0 ? <EmptyState title="No vouchers submitted yet" /> : null}
      {data?.length ? (
        <DataTable exportName="My vouchers"
          testID="my-vouchers"
          columns={COLS}
          rows={data}
          keyOf={(e) => e.id}
          serial
          search={q}
          toolbar={<TextField label="Search voucher, category, project" value={q} onChangeText={setQ} testID="my-vouchers-search" />}
          rowTestID={(e) => `exp-${e.number ?? e.id}`}
          onRowPress={(e) => navigation.navigate('ExpenseForm', { id: e.id })}
        />
      ) : null}
    </View>
  );
}
