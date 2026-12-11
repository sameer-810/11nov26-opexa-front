import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, PERMS } from '../../shared/permissions';
import { brandFile } from '../../shared/brand';
import { saveBlob } from '../../shared/download';
import { formatDate, formatMoney, formatMoneyOpt, formatNumber } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { openPrint } from '../invoice/invoiceApi';
import { s, useAction, useData } from '../inventory/ui';
import { LEDGER_CATEGORY, ledgerApi, SOURCE_LABEL, type LedgerRow } from './costingApi';
import { CostEntryForm } from './CostEntryForm';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectCostLedger'>;
const TONE = { draft: 'neutral', submitted: 'warning', approved: 'success', void: 'danger' } as const;

// P3: the project cost statement - every rupee that cost the project, where it came from, and the manual entries
// (bills with no document of their own) that count once someone else approves them.
export function CostLedgerScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const mayEdit = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.INVOICE_EDIT);
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<string | null>(null); // 'new' or entry id
  const [voiding, setVoiding] = useState<{ id: string; reason: string } | null>(null);
  const query = useCallback(() => ({ category: category || undefined, q: q.trim() || undefined }), [category, q]);
  const fetcher = useCallback(() => ledgerApi.statement(id, query()), [id, query]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => { reload(); setVoiding(null); setEditing(null); });
  const back = () => navigation.navigate('ProjectCost', { id });

  const excel = () => run('excel', async () => { if (!saveBlob(await ledgerApi.excel(id, query()), brandFile(`cost-statement-${data?.project.code ?? id}.xlsx`))) throw new Error('Open this on the web to download the Excel file.'); });
  const print = () => run('print', async () => openPrint((await ledgerApi.printLink(id, query())).url));
  const actions = (r: LedgerRow) => {
    if (r.source !== 'manual' || !r.entryId || !mayEdit) return null;
    const e = r.entryId;
    return (
      <View style={s.row}>
        {r.status !== 'approved' ? <Text style={link} onPress={() => setEditing(e)} testID={`cl-edit-${r.serialNo || e}`}>Edit</Text> : null}
        {r.status === 'draft' ? <Text style={link} onPress={() => void run(`submit:${e}`, () => ledgerApi.submit(id, e))} testID={`cl-submit-${e}`}>Submit</Text> : null}
        {r.status !== 'approved' ? <Text style={link} onPress={() => void run(`approve:${e}`, () => ledgerApi.approve(id, e))} testID={`cl-approve-${e}`}>Approve</Text> : null}
        <Text style={[link, s.danger]} onPress={() => setVoiding({ id: e, reason: '' })} testID={`cl-void-${e}`}>Void</Text>
      </View>
    );
  };
  const columns: Column<LedgerRow>[] = [
    { key: 'sr', label: 'S.No', width: 60, render: (r) => r.serialNo || '' },
    { key: 'date', label: 'Date', width: 100, render: (r) => (r.date ? formatDate(r.date) : '—') },
    { key: 'desc', label: 'Description', width: 260, render: (r) => `${r.description}${r.note ? ` · ${r.note}` : ''}` },
    { key: 'cat', label: 'Category', width: 110, render: (r) => LEDGER_CATEGORY[r.category] },
    { key: 'qty', label: 'Qty', width: 90, align: 'right', render: (r) => (r.qty != null ? `${formatNumber(r.qty)} ${r.unit || ''}`.trim() : '') },
    { key: 'rate', label: 'Rate', width: 110, align: 'right', render: (r) => (r.rate != null ? formatMoneyOpt(r.rate) : '') },
    { key: 'amt', label: 'Total', width: 130, align: 'right', render: (r) => <Text style={!r.counted && s.muted}>{formatMoney(r.amount)}</Text>, total: (rows) => formatMoney(rows.filter((r) => r.counted).reduce((a, r) => a + r.amount, 0)) },
    { key: 'src', label: 'Source · reference', width: 240, render: (r) => `${SOURCE_LABEL[r.source] ?? r.source}${r.reference ? ` · ${r.reference}` : ''}${r.attachments ? ` · ${r.attachments} file(s)` : ''}` },
    { key: 'status', label: 'Status', width: 110, render: (r) => (r.source === 'manual' ? <StatusChip label={r.status} tone={TONE[r.status as keyof typeof TONE] ?? 'neutral'} /> : <Text style={s.muted}>counted</Text>) },
    { key: 'act', label: '', width: 200, render: actions },
  ];
  const S = data?.summary;
  return (
    <AppScreen title={data ? `Cost statement · ${data.project.code}` : 'Cost statement'} subtitle={data?.project.name} onBack={back} testID="cost-ledger" crumbs={[{ label: 'Costing', onPress: back }, { label: 'Cost statement' }]}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {data && S ? (
        <View style={s.list}>
          <View style={s.row}>
            {[['Contract (with variations)', S.contractValue, 'cl-contract'], ['Billed', S.billed, 'cl-billed'], ['Received', S.received, 'cl-received'], ['Outstanding', S.outstanding, 'cl-outstanding'], ['Actual cost', S.actualCost, 'cl-actual'], ['Margin on billed', S.marginOnBilled, 'cl-margin']].map(([l, v, t]) => (
              <View key={String(l)} style={[s.card, s.cell]} testID={String(t)}><Text style={[s.number, l === 'Margin on billed' && Number(v) < 0 && s.danger]}>{formatMoney(Number(v))}</Text><Text style={s.muted}>{l}</Text></View>
            ))}
          </View>
          <Text style={s.muted} testID="cl-by-category">{data.byCategory.filter((c) => c.amount).map((c) => `${c.label} ${formatMoney(c.amount)}`).join(' · ') || 'No cost yet.'}{S.estimatedCost != null ? ` · Estimated ${formatMoney(S.estimatedCost)}` : ''}</Text>
          {S.pendingEntries ? <Text style={s.warn} testID="cl-pending">{S.pendingEntries} manual entr{S.pendingEntries === 1 ? 'y is' : 'ies are'} waiting for approval and not counted yet.</Text> : null}
          <ChoiceChips label="Category" options={[{ value: '', label: 'All' }, ...Object.entries(LEDGER_CATEGORY).map(([value, label]) => ({ value, label }))]} value={category} onChange={setCategory} testID="cl-category" />
          <View style={s.row}>
            <View style={s.cell}><TextField label="Search description, reference, S.No" value={q} onChangeText={setQ} testID="cl-search" /></View>
            <Button title="Excel" variant="outline" onPress={excel} loading={busy === 'excel'} testID="cl-excel" />
            <Button title="Print / PDF" variant="outline" onPress={print} loading={busy === 'print'} testID="cl-print" />
            {mayEdit ? <Button title="Add cost row" onPress={() => setEditing('new')} testID="cl-add" /> : null}
          </View>
          {problem ? <ErrorBanner message={problem} /> : null}
          {editing ? <CostEntryForm projectId={id} entryId={editing === 'new' ? null : editing} onDone={() => { setEditing(null); reload(); }} onCancel={() => setEditing(null)} /> : null}
          {voiding ? (
            <View style={s.form}>
              <TextField label="Reason for voiding (kept in history)" value={voiding.reason} onChangeText={(v) => setVoiding({ ...voiding, reason: v })} testID="cl-void-reason" />
              <View style={s.row}>
                <Button title="Void entry" variant="outline" onPress={() => { if (voiding.reason.trim().length < 3) return setProblem('Give the reason for voiding'); void run('void', () => ledgerApi.void(id, voiding.id, voiding.reason.trim())); }} testID="cl-void-confirm" />
                <Button title="Cancel" variant="ghost" onPress={() => setVoiding(null)} />
              </View>
            </View>
          ) : null}
          <Text style={s.title} testID="cl-count">{data.rows.length} row(s) · shown total {formatMoney(data.shownTotal)}</Text>
          <DataTable exportName="Cost ledger" columns={columns} rows={data.rows} keyOf={(r) => r.id} testID="cl" empty="No cost rows match." />
          <Text style={s.muted}>Material is at purchase cost per BOQ line, net of returns. Labour comes from attendance and pay rates. Draft and submitted manual entries are shown but not counted until approved by someone other than the person who entered them.</Text>
        </View>
      ) : null}
    </AppScreen>
  );
}
const link = { fontSize: 13, color: '#1E40AF', fontWeight: '600' as const };
