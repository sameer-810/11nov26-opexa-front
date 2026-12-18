import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, PERMS } from '../../shared/permissions';
import { brandFile } from '../../shared/brand';
import { saveBlob } from '../../shared/download';
import { formatDate, formatMoney, formatNumber } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { openPrint } from '../invoice/invoiceApi';
import { s, useAction, useData } from '../inventory/ui';
import { LEDGER_CATEGORY, ledgerApi, SOURCE_LABEL, type CostBucket, type LedgerRow } from './costingApi';
import { CostEntryForm } from './CostEntryForm';

type Props = { projectId: string; onOpenStatement: () => void };
const TONE = { draft: 'neutral', submitted: 'warning', approved: 'success', void: 'danger' } as const;
const money = (n: number | null | undefined) => formatMoney(n ?? 0);
// Same split as the server: voucher rows are project expenses, the rest go by category.
const bucketOf = (r: LedgerRow): CostBucket => r.bucket ?? (['expense_voucher', 'voucher_allocation', 'direct_expense'].includes(r.source) ? 'vouchers' : r.category === 'material' ? 'material' : r.category === 'labour' ? 'employee' : ['subcontract', 'installation'].includes(r.category) ? 'subcontractor' : 'other');
const cell = (b: CostBucket) => (r: LedgerRow) => (bucketOf(r) === b ? r.amount : null);
const sumOf = (b: CostBucket) => (rows: LedgerRow[]) => money(rows.filter((r) => r.counted && bucketOf(r) === b).reduce((a, r) => a + r.amount, 0));

// The Project Costing tab of one project: estimated, committed (PO ordered / received / invoiced / paid) and actual
// cost kept apart, then every cost row in the costing columns. Data comes from the existing cost statement, so a
// source transaction and its voucher are never counted twice; manual rows are added, edited and approved here.
export function ProjectCostingTab({ projectId, onOpenStatement }: Props) {
  const { user } = useAuth();
  const mayEdit = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.INVOICE_EDIT);
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const query = useCallback(() => ({ category: category || undefined }), [category]);
  const fetcher = useCallback(() => ledgerApi.statement(projectId, query()), [projectId, query]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => { reload(); setEditing(null); });
  const excel = () => run('excel', async () => { if (!saveBlob(await ledgerApi.excel(projectId, query()), brandFile(`project-costing-${data?.project.code ?? projectId}.xlsx`))) throw new Error('Open this on the web to download the Excel file.'); });
  const print = () => run('print', async () => openPrint((await ledgerApi.printLink(projectId, query())).url));

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <ActivityIndicator />;
  const S = data.summary;
  const C = S.commitments;
  const B = S.breakdown;
  const amountCol = (key: CostBucket, label: string): Column<LedgerRow> => ({ key, label, width: 130, align: 'right', render: (r) => { const v = cell(key)(r); return v == null ? '' : <Text style={!r.counted && s.muted}>{formatMoney(v)}</Text>; }, csv: (r) => cell(key)(r) ?? '', sort: (r) => cell(key)(r) ?? 0, total: sumOf(key) });
  const columns: Column<LedgerRow>[] = [
    { key: 'sr', label: 'SR', width: 56, render: (r) => r.serialNo || '', sort: (r) => r.serialNo },
    { key: 'desc', label: 'Description', width: 260, render: (r) => `${r.description}${r.date ? ` · ${formatDate(r.date)}` : ''}`, csv: (r) => r.description, search: (r) => `${r.serialNo} ${r.description} ${r.reference} ${r.note ?? ''}`, sort: (r) => r.description },
    { key: 'qty', label: 'Quantity', width: 100, align: 'right', render: (r) => (r.qty != null ? `${formatNumber(r.qty)} ${r.unit || ''}`.trim() : ''), csv: (r) => r.qty ?? '', sort: (r) => r.qty ?? 0 },
    { key: 'amt', label: 'Total Amount', width: 130, align: 'right', render: (r) => <Text style={!r.counted && s.muted}>{formatMoney(r.amount)}</Text>, csv: (r) => r.amount, sort: (r) => r.amount, total: (rows) => money(rows.filter((r) => r.counted).reduce((a, r) => a + r.amount, 0)) },
    amountCol('material', 'Material Costing'), amountCol('vouchers', 'Project Expenses'), amountCol('employee', 'Employee Cost'), amountCol('subcontractor', 'Subcontractor Cost'), amountCol('other', 'Other Expenses'),
    { key: 'src', label: 'Source · reference', width: 220, render: (r) => `${SOURCE_LABEL[r.source] ?? r.source}${r.reference ? ` · ${r.reference}` : ''}${r.attachments ? ` · ${r.attachments} file(s)` : ''}`, search: (r) => SOURCE_LABEL[r.source] ?? r.source },
    { key: 'status', label: 'Status', width: 110, render: (r) => (r.source === 'manual' ? <StatusChip label={r.status} tone={TONE[r.status as keyof typeof TONE] ?? 'neutral'} /> : 'counted'), csv: (r) => (r.counted ? 'counted' : r.status) },
    { key: 'act', label: '', width: 170, noExport: true, render: (r) => (r.source === 'manual' && r.entryId && mayEdit ? (
      <View style={s.row}>
        <Text style={link} onPress={() => setEditing(r.entryId ?? null)} testID={`pcost-edit-${r.entryId}`}>{r.status === 'approved' ? 'View' : 'Edit / files'}</Text>
        {r.status !== 'approved' ? <Text style={link} onPress={() => { const e = r.entryId; if (e) void run(`approve:${e}`, () => ledgerApi.approve(projectId, e)); }} testID={`pcost-approve-${r.entryId}`}>Approve</Text> : null}
      </View>
    ) : null) },
  ];
  const Card = ({ label, value, testID, tone }: { label: string; value: number | null | undefined; testID: string; tone?: 'bad' }) => (
    <View style={[s.card, s.cell]} testID={testID}><Text style={[s.number, tone === 'bad' && s.danger]}>{value == null ? '—' : formatMoney(value)}</Text><Text style={s.muted}>{label}</Text></View>
  );
  const estProfit = S.estimatedCost ? S.contractValue - S.estimatedCost : null; // no estimate yet: no estimated profit
  return (
    <View style={s.list} testID="project-costing">
      <Text style={s.title}>Estimated</Text>
      <View style={s.row}>
        <Card label="Total BOQ value (tender)" value={S.tenderValue} testID="pcost-boq" />
        <Card label="Approved variations" value={S.approvedVariations} testID="pcost-variations" />
        <Card label="Pending variations (not in contract)" value={S.pendingVariations?.net ?? 0} testID="pcost-pending" />
        <Card label="Total estimated cost" value={S.estimatedCost} testID="pcost-estimated" />
        <Card label="Estimated profit" value={estProfit} testID="pcost-est-profit" tone={estProfit != null && estProfit < 0 ? 'bad' : undefined} />
      </View>
      {C ? (<>
        <Text style={s.title}>Committed (not yet actual cost)</Text>
        <View style={s.row}>
          <Card label="PO ordered (before GST)" value={C.poOrdered} testID="pcost-po-ordered" />
          <Card label="PO received (before GST)" value={C.poReceived} testID="pcost-po-received" />
          <Card label="Supplier invoiced" value={C.supplierInvoiced} testID="pcost-invoiced" />
          <Card label="Paid to suppliers" value={C.supplierPaid} testID="pcost-paid" />
          <Card label="Local purchases approved, to receive" value={C.localPurchaseCommitted} testID="pcost-lp-committed" />
        </View>
      </>) : null}
      <Text style={s.title}>Actual</Text>
      <View style={s.row}>
        <Card label="Material" value={B?.material} testID="pcost-material" />
        <Card label="Employee cost" value={B?.employee} testID="pcost-employee" />
        <Card label="Subcontractor cost" value={B?.subcontractor} testID="pcost-sub" />
        <Card label="Voucher expenses" value={B?.vouchers} testID="pcost-vouchers" />
        <Card label="Other expenses" value={B?.other} testID="pcost-other" />
        <Card label="Total actual project cost" value={S.actualCost} testID="pcost-actual" />
      </View>
      {B?.localPurchases ? <Text style={s.muted} testID="pcost-lp-note">Local purchases received: {formatMoney(B.localPurchases)} (already inside material; not added again).</Text> : null}
      <Text style={s.title}>Client and profit</Text>
      <View style={s.row}>
        <Card label="Total invoiced (before GST)" value={S.billed} testID="pcost-billed" />
        <Card label="Total received" value={S.received} testID="pcost-received" />
        <Card label="Outstanding receivables" value={S.outstanding} testID="pcost-outstanding" />
        <Card label="Actual profit / loss (on invoiced)" value={S.marginOnBilled} testID="pcost-pl" tone={S.marginOnBilled < 0 ? 'bad' : undefined} />
      </View>
      {S.pendingEntries ? <Text style={s.warn}>{S.pendingEntries} manual row(s) wait for approval and are not counted yet.</Text> : null}
      <ChoiceChips label="Category" options={[{ value: '', label: 'All' }, ...Object.entries(LEDGER_CATEGORY).map(([value, label]) => ({ value, label }))]} value={category} onChange={setCategory} testID="pcost-category" />
      <View style={s.row}>
        {mayEdit ? <Button title="+ Add row" onPress={() => setEditing('new')} testID="pcost-add" /> : null}
        <Button title="Excel (full statement)" variant="outline" onPress={excel} loading={busy === 'excel'} testID="pcost-excel" />
        <Button title="Print / PDF" variant="outline" onPress={print} loading={busy === 'print'} testID="pcost-print" />
        <Button title="Open cost statement" variant="ghost" onPress={onOpenStatement} testID="pcost-statement" />
      </View>
      {problem ? <ErrorBanner message={problem} /> : null}
      {editing ? <CostEntryForm projectId={projectId} entryId={editing === 'new' ? null : editing} onDone={() => { setEditing(null); reload(); }} onCancel={() => setEditing(null)} /> : null}
      <DataTable
        exportName={`Project costing ${data.project.code}`}
        testID="pcost"
        columns={columns}
        rows={data.rows}
        keyOf={(r) => r.id}
        search={q}
        toolbar={<TextField label="Search description, reference, SR" value={q} onChangeText={setQ} testID="pcost-search" />}
        empty="No cost rows yet."
        footLabel="Total (counted rows)"
      />
      <Text style={s.muted}>A PO is a commitment until its material is received; supplier invoices and payments settle it, they do not add cost again. Approved, paid voucher debits are project expenses; credits and advances are not. Grey amounts are manual rows waiting for approval.</Text>
    </View>
  );
}
const link = { fontSize: 13, color: '#003B5C', fontWeight: '600' as const };
