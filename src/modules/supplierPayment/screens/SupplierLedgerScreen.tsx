import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { saveBlob } from '../../../shared/download';
import { formatDate } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Row, SearchBox, Stat } from '../../../shared/ui/page';
import { errText, useData } from '../../inventory/ui';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { rupees } from '../../purchaseOrder/where';
import { supplierPaymentApi, type LedgerRow } from '../supplierPaymentApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SupplierLedger'>;
const TYPE: Record<LedgerRow['type'], string> = { invoice: 'Bill', payment: 'Payment', tds: 'TDS' };
const amt = (key: 'credit' | 'debit', label: string): Column<LedgerRow> => ({ key, label, width: 130, align: 'right', render: (r) => (r[key] ? rupees(r[key]) : ''), csv: (r) => r[key], total: (rs) => rupees(rs.reduce((t, r) => t + r[key], 0)) });
const COLS: Column<LedgerRow>[] = [
  { key: 'date', label: 'Date', width: 120, render: (r) => formatDate(r.date), csv: (r) => r.date },
  { key: 'type', label: 'What', width: 110, render: (r) => TYPE[r.type], search: (r) => TYPE[r.type] },
  { key: 'ref', label: 'Number', width: 140, render: (r) => r.ref },
  { key: 'narration', label: 'Details', width: 280, render: (r) => r.narration },
  amt('credit', 'Billed'),
  amt('debit', 'Paid'),
  { key: 'balance', label: 'Left To Pay', width: 140, align: 'right', render: (r) => rupees(r.balance), csv: (r) => r.balance, textStyle: () => ({ fontWeight: '600' }) },
];

// Supplier statement: invoices, payments and TDS with a running balance payable; Excel download.
export function SupplierLedgerScreen({ navigation, route }: Props) {
  const { vendorId } = route.params;
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [applied, setApplied] = useState<{ from?: string; to?: string }>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const fetcher = useCallback(() => supplierPaymentApi.ledger(vendorId, applied), [vendorId, applied]);
  const { data, error, reload } = useData(fetcher);

  const apply = () => {
    if ((from && !isDate(from)) || (to && !isDate(to))) return setProblem('Choose the dates from the calendar');
    setProblem('');
    return setApplied({ from: from || undefined, to: to || undefined });
  };
  const download = async () => {
    setBusy(true);
    try { if (!saveBlob(await supplierPaymentApi.ledgerExcel(vendorId, applied), `supplier-ledger-${applied.from || 'all'}-to-${applied.to || 'today'}.xlsx`)) setProblem('Open this on the web to download the Excel file.'); } catch (e) { setProblem(errText(e)); } finally { setBusy(false); }
  };

  const back = () => navigation.navigate('Payables');
  if (error) return <AppScreen title="Account" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  return (
    <AppScreen title={data ? `Account Of ${data.vendor.name}` : 'Account'} onBack={back} right={<Button title="Excel" icon="download" variant="outline" onPress={() => void download()} loading={busy} testID="ledger-excel" />} testID="supplier-ledger-screen">
      {problem ? <ErrorBanner message={problem} testID="ledger-problem" /> : null}
      {data ? (
        <Row>
          <Stat label="Before These Dates" value={rupees(data.opening)} />
          <Stat label="Billed" value={rupees(data.totals.credit)} />
          <Stat label="Paid" value={rupees(data.totals.debit)} />
          <Stat label="Left To Pay" value={rupees(data.closing)} sub={data.advanceUnadjusted > 0 ? `Advance ${rupees(data.advanceUnadjusted)} not set against bills` : undefined} testID="ledger-closing" />
        </Row>
      ) : null}
      <View style={st.bar}>
        <View style={st.box}><DateBox label="From" value={from} onChange={setFrom} testID="ledger-from" /></View>
        <View style={st.box}><DateBox label="To" value={to} onChange={setTo} testID="ledger-to" /></View>
        <Button title="Show" variant="outline" onPress={apply} testID="ledger-apply" />
        {data && (data.rows.length > 8 || q) ? <SearchBox label="Search the account" value={q} onChange={setQ} placeholder="Number or details" testID="ledger-search" /> : null}
      </View>
      {!data ? <ActivityIndicator /> : null}
      {data ? (
        <DataTable columns={COLS} rows={data.rows} keyOf={(r) => `${r.type}-${r.id}`} testID="ledger-table" rowTestID={(r) => `ledger-${r.type}-${r.ref}`} search={q} empty="Nothing in these dates." footLabel="Total"
          phoneRow={(r) => ({ title: `${TYPE[r.type]} ${r.ref}`, sub: `${formatDate(r.date)}, left to pay ${rupees(r.balance)}`, right: r.credit ? rupees(r.credit) : `\u2212${rupees(r.debit)}` })} />
      ) : null}
    </AppScreen>
  );
}

const st = StyleSheet.create({ bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }, box: { flexGrow: 1, flexBasis: 150, maxWidth: 240 } });
