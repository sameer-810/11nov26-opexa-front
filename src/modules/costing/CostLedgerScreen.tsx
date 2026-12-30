import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, PERMS } from '../../shared/permissions';
import { brandFile } from '../../shared/brand';
import { saveBlob } from '../../shared/download';
import { formatDate, formatNumber } from '../../shared/format';
import { useSearchText } from '../../shared/hooks/useDebouncedValue';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Bar, Lines, Panel, Row, SearchBox, Stat, Two, useWide } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { openPrint } from '../invoice/invoiceApi';
import { s, useAction, useData } from '../inventory/ui';
import { LEDGER_CATEGORY, ledgerApi, costSource, costTitle, type LedgerRow, rupees, short } from './costingApi';
import { CostState, useCostRows } from './CostRows';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectCostLedger'>;
const amount = (r: LedgerRow) => <Text style={[s.title, styles.right, !r.counted && s.muted]}>{rupees(r.amount)}</Text>;
const source = (r: LedgerRow) => [costSource(r), r.attachments ? `${r.attachments} file${r.attachments === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ');

// Every cost of the project and where it came from, with the lines typed by hand (bills that have no record of
// their own), which count once they are approved.
export function CostLedgerScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const phone = !useWide(700);
  const mayEdit = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.INVOICE_EDIT);
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const search = useSearchText(q);
  const fetcher = useCallback(() => ledgerApi.statement(id, { category: category || undefined, q: search || undefined }), [id, category, search]);
  const query = () => ({ category: category || undefined, q: q.trim() || undefined }); // Excel and print: what the boxes say now
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(reload);
  const manual = useCostRows(id, mayEdit, reload, 'cl');

  const excel = () => run('excel', async () => { if (!saveBlob(await ledgerApi.excel(id, query()), brandFile(`cost-statement-${data?.project.code ?? id}.xlsx`))) throw new Error('Open this on a computer to download the Excel file.'); });
  const print = () => run('print', async () => openPrint((await ledgerApi.printLink(id, query())).url));
  const columns: Column<LedgerRow>[] = [
    { key: 'desc', label: 'What', width: 250, render: (r) => <Two title={costTitle(r)} sub={[r.serialNo, r.note].filter(Boolean).join(', ')} />, sort: (r) => r.description },
    { key: 'date', label: 'Date', width: 110, render: (r) => (r.date ? formatDate(r.date) : ''), sort: (r) => r.date ?? '' },
    { key: 'cat', label: 'Type', width: 100, render: (r) => LEDGER_CATEGORY[r.category], sort: (r) => r.category },
    { key: 'qty', label: 'Quantity', width: 100, align: 'right', render: (r) => (r.qty != null ? `${formatNumber(r.qty)} ${r.unit || ''}`.trim() : ''), sort: (r) => r.qty ?? 0 },
    { key: 'src', label: 'From', width: 170, render: source, sort: source },
    { key: 'amt', label: 'Amount', width: 120, align: 'right', render: amount, sort: (r) => r.amount, total: (rows) => rupees(rows.filter((r) => r.counted).reduce((a, r) => a + r.amount, 0)) },
    ...(data?.rows.some((r) => r.source === 'manual') ? [{ key: 'status', label: 'Status', width: 130, render: (r: LedgerRow) => <CostState row={r} /> }, { key: 'act', label: '', width: 190, align: 'right' as const, render: manual.actions }] : []),
  ];
  const S = data?.summary;
  const figures = S ? [
    { label: 'Order Value', value: short(S.contractValue), sub: 'with approved changes', testID: 'cl-contract' },
    { label: 'Billed', value: short(S.billed), sub: 'before GST', testID: 'cl-billed' },
    { label: 'Received', value: short(S.received), sub: `${short(S.outstanding)} still to come`, testID: 'cl-received' },
    { label: 'Spent', value: short(S.actualCost), sub: S.estimatedCost ? `${short(S.estimatedCost)} planned` : 'till today', testID: 'cl-actual' },
    { label: 'Billed Minus Spent', value: `${S.marginOnBilled > 0 ? '+' : ''}${short(S.marginOnBilled)}`, sub: 'till today', testID: 'cl-margin' },
  ] : [];
  const add = mayEdit ? <Button title="Add A Line" onPress={manual.add} style={phone ? styles.grow : undefined} testID="cl-add" /> : null;
  const excelButton = <Button title={phone ? 'Excel' : 'Download Excel'} icon="download" variant="outline" onPress={excel} loading={busy === 'excel'} style={phone ? styles.grow : undefined} testID="cl-excel" />;
  return (
    <AppScreen title="Every Cost" onBack={() => navigation.navigate('ProjectCost', { id })} testID="cost-ledger" footer={phone ? <>{excelButton}{add}</> : undefined}
      right={phone ? undefined : <><Button title="Print" variant="outline" onPress={print} loading={busy === 'print'} testID="cl-print" />{excelButton}{add}</>}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      {data && S ? (
        <>
          {phone ? <Panel><Lines items={figures.map((f) => ({ label: f.label, sub: f.sub, value: f.value, testID: f.testID }))} /></Panel> : <Row>{figures.map((f) => <Stat key={f.testID} {...f} />)}</Row>}
          <Bar>
            <SearchBox label="Search A Cost" value={q} onChange={setQ} testID="cl-search" />
            <View style={styles.type}><SelectField compact label="Type" options={[{ value: '', label: 'All' }, ...Object.entries(LEDGER_CATEGORY).map(([value, label]) => ({ value, label }))]} value={category} onChange={setCategory} testID="cl-category" /></View>
          </Bar>
          {S.pendingEntries ? <Text style={s.warn} testID="cl-pending">{S.pendingEntries} line{S.pendingEntries === 1 ? ' waits' : 's wait'} for approval and {S.pendingEntries === 1 ? 'is' : 'are'} not counted yet.</Text> : null}
          <DataTable columns={columns} rows={data.rows} keyOf={(r) => r.id} testID="cl" onRowPress={manual.open} empty="No cost found." footLabel="Total Counted"
            phoneRow={(r) => ({ title: costTitle(r), sub: [source(r), r.date ? formatDate(r.date) : ''].filter(Boolean).join(', '), right: amount(r), extra: manual.actions(r) })} />
          <Panel title="By Type" testID="cl-by-category">
            <Lines items={data.byCategory.filter((c) => c.amount).map((c) => ({ label: LEDGER_CATEGORY[c.category] ?? c.label, value: rupees(c.amount) }))} />
            <Text style={s.muted}>Material is the price paid, less what went back. The own team comes from attendance and pay rates.</Text>
          </Panel>
        </>
      ) : null}
      {phone && data ? <Button title="Print" variant="outline" onPress={print} loading={busy === 'print'} testID="cl-print" /> : null}
      {manual.windows}
    </AppScreen>
  );
}

const styles = StyleSheet.create({ grow: { flex: 1 }, right: { textAlign: 'right' }, type: { width: 200 } });
