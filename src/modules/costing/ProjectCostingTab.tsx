import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, PERMS } from '../../shared/permissions';
import { brandFile } from '../../shared/brand';
import { saveBlob } from '../../shared/download';
import { formatDate, formatNumber } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Bar, Lines, Panel, SearchBox, Two, useWide, type Fact } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { openPrint } from '../invoice/invoiceApi';
import { s, useAction, useData } from '../inventory/ui';
import { LEDGER_CATEGORY, costSource, costTitle, ledgerApi, SOURCE_LABEL, type CostBucket, type LedgerRow, rupees } from './costingApi';
import { useCostRows } from './CostRows';

type Props = { projectId: string; onOpenStatement: () => void };
const money = (n: number | null | undefined) => rupees(n ?? 0);
// Same split as the server: voucher rows are project expenses, the rest go by category.
const bucketOf = (r: LedgerRow): CostBucket => r.bucket ?? (['expense_voucher', 'voucher_allocation', 'direct_expense'].includes(r.source) ? 'vouchers' : r.category === 'material' ? 'material' : r.category === 'labour' ? 'employee' : ['subcontract', 'installation'].includes(r.category) ? 'subcontractor' : 'other');
const cell = (b: CostBucket) => (r: LedgerRow) => (bucketOf(r) === b ? r.amount : null);
const sumOf = (b: CostBucket) => (rows: LedgerRow[]) => money(rows.filter((r) => r.counted && bucketOf(r) === b).reduce((a, r) => a + r.amount, 0));

// The Project Costing tab of one project: the plan, what is ordered, what is spent and what is billed kept apart,
// then every cost line in its own column. Data comes from the cost statement, so a purchase and its voucher are
// never counted two times.
export function ProjectCostingTab({ projectId, onOpenStatement }: Props) {
  const { user } = useAuth();
  const wide = useWide(1100);
  const mayEdit = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.INVOICE_EDIT);
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const query = useCallback(() => ({ category: category || undefined }), [category]);
  const fetcher = useCallback(() => ledgerApi.statement(projectId, query()), [projectId, query]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(reload);
  const manual = useCostRows(projectId, mayEdit, reload, 'pcost');
  const excel = () => run('excel', async () => { if (!saveBlob(await ledgerApi.excel(projectId, query()), brandFile(`project-costing-${data?.project.code ?? projectId}.xlsx`))) throw new Error('Open this on a computer to download the Excel file.'); });
  const print = () => run('print', async () => openPrint((await ledgerApi.printLink(projectId, query())).url));

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <ActivityIndicator />;
  const S = data.summary;
  const C = S.commitments;
  const B = S.breakdown;
  const amountCol = (key: CostBucket, label: string): Column<LedgerRow> => ({ key, label, width: 105, align: 'right', render: (r) => { const v = cell(key)(r); return v == null ? '' : <Text style={[s.title, styles.right, !r.counted && s.muted]}>{rupees(v)}</Text>; }, csv: (r) => cell(key)(r) ?? '', sort: (r) => cell(key)(r) ?? 0, total: sumOf(key) });
  const columns: Column<LedgerRow>[] = [
    { key: 'desc', label: 'What', width: 220, render: (r) => <Two title={costTitle(r)} sub={[costSource(r), r.date ? formatDate(r.date) : '', r.counted ? '' : 'not counted yet'].filter(Boolean).join(', ')} />, csv: (r) => r.description, search: (r) => `${r.serialNo} ${r.description} ${r.reference} ${r.note ?? ''} ${SOURCE_LABEL[r.source] ?? ''}`, sort: (r) => r.description },
    { key: 'qty', label: 'Quantity', width: 90, align: 'right', render: (r) => (r.qty != null ? `${formatNumber(r.qty)} ${r.unit || ''}`.trim() : ''), csv: (r) => r.qty ?? '', sort: (r) => r.qty ?? 0 },
    amountCol('material', 'Material'), amountCol('vouchers', 'Vouchers'), amountCol('employee', 'Own Team'), amountCol('subcontractor', 'Contractors'), amountCol('other', 'Other'),
    { key: 'amt', label: 'Total', width: 110, align: 'right', render: (r) => <Text style={[s.title, styles.right, !r.counted && s.muted]}>{rupees(r.amount)}</Text>, csv: (r) => r.amount, sort: (r) => r.amount, total: (rows) => money(rows.filter((r) => r.counted).reduce((a, r) => a + r.amount, 0)) },
    ...(data.rows.some((r) => r.source === 'manual') ? [{ key: 'act', label: '', width: 190, align: 'right' as const, noExport: true, render: manual.actions }] : []),
  ];
  const fact = (label: string, value: number | null | undefined, testID: string, bad?: boolean): Fact => ({ label, value: value == null ? 'Not Set' : rupees(value), testID, bad });
  const estProfit = S.estimatedCost ? S.contractValue - S.estimatedCost : null; // no plan yet: no planned profit
  const part = wide ? styles.half : undefined;
  return (
    <View style={s.list} testID="project-costing">
      <View style={wide ? styles.pair : s.list}>
        <Panel title="Planned" style={part}><Lines items={[
          fact('Order value from the BOQ', S.tenderValue, 'pcost-boq'), fact('Approved changes', S.approvedVariations, 'pcost-variations'), fact('Changes waiting, not counted', S.pendingVariations?.net ?? 0, 'pcost-pending'),
          fact('Planned cost', S.estimatedCost || null, 'pcost-estimated'), fact('Planned profit', estProfit, 'pcost-est-profit', estProfit != null && estProfit < 0),
        ]} /></Panel>
        {C ? <Panel title="Ordered, Before GST" style={part}><Lines items={[
          fact('Ordered', C.poOrdered, 'pcost-po-ordered'), fact('Received', C.poReceived, 'pcost-po-received'), fact('Supplier bills, with GST', C.supplierInvoiced, 'pcost-invoiced'),
          fact('Paid to suppliers', C.supplierPaid, 'pcost-paid'), fact('Local purchases on the way', C.localPurchaseCommitted, 'pcost-lp-committed'),
        ]} /></Panel> : null}
      </View>
      <View style={wide ? styles.pair : s.list}>
        <Panel title="Spent Till Today" style={part}>
          <Lines items={[
            fact('Material', B?.material, 'pcost-material'), fact('Own team', B?.employee, 'pcost-employee'), fact('Contractors', B?.subcontractor, 'pcost-sub'),
            fact('Vouchers', B?.vouchers, 'pcost-vouchers'), fact('Other', B?.other, 'pcost-other'), fact('All together', S.actualCost, 'pcost-actual'),
          ]} />
          {B?.localPurchases ? <Text style={s.muted} testID="pcost-lp-note">Local purchases of {rupees(B.localPurchases)} are already inside material, not added again.</Text> : null}
        </Panel>
        <Panel title="Billed To The Client" style={part}><Lines items={[
          fact('Billed, before GST', S.billed, 'pcost-billed'), fact('Received', S.received, 'pcost-received'), fact('Still to come', S.outstanding, 'pcost-outstanding'),
          fact('Billed minus spent', S.marginOnBilled, 'pcost-pl', S.marginOnBilled < 0),
        ]} /></Panel>
      </View>
      {S.pendingEntries ? <Text style={s.warn}>{S.pendingEntries} line{S.pendingEntries === 1 ? ' waits' : 's wait'} for approval and {S.pendingEntries === 1 ? 'is' : 'are'} not counted yet.</Text> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      <DataTable testID="pcost" onRowPress={manual.open} columns={columns} rows={data.rows} keyOf={(r) => r.id} search={q} empty="Costs of this project will appear here as money is spent." footLabel="Total Counted"
        toolbar={(
          <Bar>
            <SearchBox label="Search A Cost" value={q} onChange={setQ} testID="pcost-search" />
            <View style={styles.type}><SelectField compact label="Type" options={[{ value: '', label: 'All' }, ...Object.entries(LEDGER_CATEGORY).map(([value, label]) => ({ value, label }))]} value={category} onChange={setCategory} testID="pcost-category" /></View>
            {mayEdit ? <Button title="Add A Line" variant="outline" onPress={manual.add} testID="pcost-add" /> : null}
          </Bar>
        )}
        phoneRow={(r) => ({ title: costTitle(r), sub: costSource(r), right: <Text style={[s.title, styles.right, !r.counted && s.muted]}>{rupees(r.amount)}</Text>, extra: manual.actions(r) })} />
      <View style={s.row}>
        <Button title="Download Excel" icon="download" variant="outline" onPress={excel} loading={busy === 'excel'} testID="pcost-excel" />
        <Button title="Print" variant="outline" onPress={print} loading={busy === 'print'} testID="pcost-print" />
        <Button title="See Every Cost" variant="outline" onPress={onOpenStatement} testID="pcost-statement" />
      </View>
      <Text style={s.muted}>A purchase order counts as spent when its material is received. Paying the supplier does not add the cost again.</Text>
      {manual.windows}
    </View>
  );
}

const styles = StyleSheet.create({ pair: { flexDirection: 'row', gap: 16 }, half: { flex: 1 }, right: { textAlign: 'right' }, type: { width: 200 } });
