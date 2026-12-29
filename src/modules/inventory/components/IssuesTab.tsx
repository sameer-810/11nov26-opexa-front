import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid, SearchBox, Two } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { subcontractApi } from '../../subcontract/subcontractApi';
import { projectApi } from '../../project/api/projectApi';
import { inventoryApi } from '../api/inventoryApi';
import { noCode } from '../blocks';
import { s, useAction, useData, type RowPage } from '../ui';
import { approvalApi } from '../../approval/api/approvalApi';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { ISSUE_STATUS, type Issue } from '../types';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Skeleton } from '../../../shared/ui/Skeleton';

const KIND: Record<string, string> = { subcontractor: 'Contractor', employee: 'Our Person', other: 'Other' };

// Material given to contractors or our people from a store, then brought back or used.
export function IssuesTab({ row }: { row: RowPage }) {
  const fetcher = useCallback(async () => {
    const [issues, warehouses, stock, projects, people, subs, wos] = await Promise.all([inventoryApi.issues(), inventoryApi.warehouses(), inventoryApi.stock(), projectApi.list().catch(() => []), approvalApi.people().catch(() => []), subcontractApi.subcontractors().catch(() => []), subcontractApi.workOrders().catch(() => [])]);
    return { issues, warehouses, stock, projects, people, subs, wos };
  }, []);
  const { data, error, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  const { busy, problem, run } = useAction(() => void reload());
  const [fromKind, setFromKind] = useState<'warehouse' | 'site'>('warehouse');
  const [from, setFrom] = useState('');
  const [kind, setKind] = useState<'subcontractor' | 'employee' | 'other'>('subcontractor');
  const [who, setWho] = useState('');
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [settle, setSettle] = useState<Record<string, string>>({});
  // D2: an engineer chosen from the team must accept the issue; the store manager resolves a rejection.
  const { user } = useAuth();
  const storeManager = can(user, PERMS.STORE_MANAGE);
  const [personId, setPersonId] = useState('');
  const [subId, setSubId] = useState(''); // P4: a subcontractor from the master, and the work order the material is for
  const [woId, setWoId] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [giving, setGiving] = useState(false);
  const [q, setQ] = useState('');
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton />;
  // Site stock is per site (Phase 3): only what is at the chosen site can be issued from it.
  const avail = data.stock.filter((r) => r.location.kind === fromKind && r.location.id === from && r.available > 0);
  const source = (i: Issue) => (i.from.kind === 'warehouse' ? data.warehouses.find((w) => w.id === i.from.id)?.label : data.projects.find((p) => p.id === i.from.id)?.name) ?? '';
  const sum = (i: Issue, k: 'qty' | 'qtyReturned' | 'qtyConsumed' | 'withHolder') => i.lines.reduce((n, l) => n + l[k], 0);
  const num = (key: string, label: string, k: 'qty' | 'qtyReturned' | 'qtyConsumed' | 'withHolder'): Column<Issue> => ({ key, label, width: 100, align: 'right', render: (i) => formatNumber(sum(i, k)), csv: (i) => sum(i, k), sort: (i) => sum(i, k) });
  const cols: Column<Issue>[] = [
    { key: 'no', label: 'Issue', width: 130, render: (i) => <Two title={i.number} sub={formatDate(i.createdAt)} />, csv: (i) => i.number, sort: (i) => i.createdAt, search: (i) => i.number },
    { key: 'from', label: 'From', width: 160, render: source, sort: source, search: source },
    { key: 'to', label: 'Given To', width: 170, render: (i) => <Two title={i.issuedTo.name} sub={KIND[i.issuedTo.kind]} />, csv: (i) => i.issuedTo.name, sort: (i) => i.issuedTo.name, search: (i) => `${i.issuedTo.name} ${i.lines.map((l) => l.name).join(' ')}` },
    num('qty', 'Given', 'qty'), num('ret', 'Came Back', 'qtyReturned'), num('con', 'Used', 'qtyConsumed'), num('hold', 'With Them', 'withHolder'),
    { key: 'status', label: 'Status', width: 170, render: (i) => <StatusChip label={ISSUE_STATUS[i.status].label} tone={ISSUE_STATUS[i.status].tone} testID={`issue-status-${i.number}`} />, csv: (i) => ISSUE_STATUS[i.status].label, sort: (i) => i.status, search: (i) => ISSUE_STATUS[i.status].label },
  ];
  const sel = data.issues.find((i) => i.id === row.open);
  if (sel) {
    const i = sel;
    return (
      <View style={s.list} testID="issues-tab">
        {problem ? <ErrorBanner message={problem} /> : null}
        <View key={i.id} style={s.card} testID="issue-detail">
          <View style={s.row}><Text style={s.number}>{i.number}</Text><StatusChip label={ISSUE_STATUS[i.status].label} tone={ISSUE_STATUS[i.status].tone} /></View>
          <Text style={s.title}>Given to {i.issuedTo.name}, {formatDate(i.createdAt)}</Text>
          {i.rejectReason ? <Text style={s.muted}>Not accepted: {i.rejectReason}</Text> : null}
          {i.resolution ? <Text style={s.muted}>What was done: {i.resolution}</Text> : null}
          {i.status === 'rejected' && storeManager ? (
            <View style={s.row}>
              <TextField label="What Was Done" value={notes[i.id] ?? ''} onChangeText={(v) => setNotes((x) => ({ ...x, [i.id]: v }))} testID={`issue-resolve-note-${i.number}`} />
              <Button title="Take Back Into Store" onPress={() => run(`res-${i.id}`, () => inventoryApi.resolveIssue(i.id, (notes[i.id] ?? '').trim()))} loading={busy === `res-${i.id}`} testID={`issue-resolve-${i.number}`} />
            </View>
          ) : null}
          {i.lines.map((l) => (
            <View key={l.id} style={s.row}>
              <Text style={[s.muted, s.cell]}>{l.name}: given {formatNumber(l.qty)}, came back {formatNumber(l.qtyReturned)}, used {formatNumber(l.qtyConsumed)}, with them {formatNumber(l.withHolder)} {l.unit}</Text>
              {i.status === 'issued' && l.withHolder > 0 ? (
                <>
                  <TextField label="Quantity" value={settle[l.id] ?? ''} onChangeText={(v) => setSettle((x) => ({ ...x, [l.id]: v }))} keyboardType="decimal-pad" />
                  <Button title="Came Back" variant="outline" onPress={() => run(`r-${l.id}`, () => inventoryApi.settleIssue(i.id, 'return', [{ lineId: l.id, qty: parseNumber(settle[l.id] ?? '') ?? 0 }]))} />
                  <Button title="Used" variant="outline" onPress={() => run(`c-${l.id}`, () => inventoryApi.settleIssue(i.id, 'consume', [{ lineId: l.id, qty: parseNumber(settle[l.id] ?? '') ?? 0 }]))} />
                </>
              ) : null}
            </View>
          ))}
        </View>
      </View>
    );
  }
  return (
    <View style={s.list} testID="issues-tab">
      {problem ? <ErrorBanner message={problem} /> : null}
      {!giving ? <Button title="Give Material" icon="plus" onPress={() => setGiving(true)} testID="issue-new" style={s.self} /> : (
      <View style={s.form}>
        <Text style={s.title}>Give Material</Text>
        <Text style={s.muted}>From a project store only extra material that is not billed is given here. BOQ material is written in Work Done.</Text>
        <FormGrid>
        <ChoiceChips label="From" options={[{ value: 'warehouse', label: 'Main Store' }, { value: 'site', label: 'Project Store' }]} value={fromKind} onChange={(v) => { setFromKind(v as 'warehouse' | 'site'); setFrom(''); }} />
        <SelectField label={fromKind === 'site' ? 'Project' : 'Main Store'} options={fromKind === 'site' ? data.projects.map((p) => ({ value: p.id, label: noCode(p.name) })) : data.warehouses.filter((w) => w.isActive).map((w) => ({ value: w.id, label: w.label }))} value={from} onChange={setFrom} testID="issue-from" />
        <ChoiceChips label="Give To" options={[{ value: 'subcontractor', label: 'Contractor' }, { value: 'employee', label: 'Our Person' }, { value: 'other', label: 'Other' }]} value={kind} onChange={(v) => setKind(v as typeof kind)} />
        {kind === 'employee' && storeManager ? <SelectField label="Person, Accepts It In The App" options={[{ value: '', label: 'Not In The App' }, ...data.people.map((p) => ({ value: p.id, label: p.name }))]} value={personId} onChange={setPersonId} testID="issue-person" /> : null}
        {kind === 'subcontractor' ? <SelectField label="Contractor" options={[{ value: '', label: 'Not In The List' }, ...data.subs.filter((x) => x.isActive).map((x) => ({ value: x.id, label: x.name }))]} value={subId} onChange={(v) => { setSubId(v); setWoId(''); }} testID="issue-sub" /> : null}
        {kind === 'subcontractor' && subId ? <SelectField label="For Work Order" options={[{ value: '', label: 'None' }, ...data.wos.filter((w) => w.subcontractorId === subId && w.status === 'approved' && (fromKind !== 'site' || w.projectId === from)).map((w) => ({ value: w.id, label: w.number }))]} value={woId} onChange={setWoId} testID="issue-wo" /> : null}
        {(kind !== 'employee' || !personId) && !(kind === 'subcontractor' && subId) ? <TextField label="Name" value={who} onChangeText={setWho} testID="issue-who" /> : null}
        </FormGrid>
        {avail.map((r) => <View key={r.materialId} style={s.row}><Text style={[s.title, s.cell]}>{r.name}, {formatNumber(r.available)} {r.unit} free</Text><TextField label="Give" value={qtys[r.materialId] ?? ''} onChangeText={(v) => setQtys((q) => ({ ...q, [r.materialId]: v }))} keyboardType="decimal-pad" /></View>)}
        <View style={s.row}><Button title="Give Material" onPress={() => run('issue', async () => { await inventoryApi.createIssue({ from: { kind: fromKind, id: from }, issuedTo: kind === 'employee' && personId ? { kind, refId: personId, name: data.people.find((p) => p.id === personId)?.name ?? who } : kind === 'subcontractor' && subId ? { kind, refId: subId, name: data.subs.find((x) => x.id === subId)?.name ?? who, ...(woId ? { workOrderId: woId } : {}) } : { kind, name: who }, lines: avail.map((r) => ({ materialId: r.materialId, qty: parseNumber(qtys[r.materialId] ?? '') ?? 0, ...(fromKind === 'site' ? { billable: false } : {}) })).filter((l) => l.qty > 0) }); setQtys({}); setGiving(false); })} loading={busy === 'issue'} testID="issue-save" /><Button title="Cancel" variant="outline" onPress={() => setGiving(false)} /></View>
      </View>
      )}
      <DataTable
        columns={cols}
        rows={data.issues}
        keyOf={(i) => i.id}
        testID="issues"
        rowTestID={(i) => `issue-${i.number}`}
        onRowPress={(i) => row.show(i.id)}
        search={q}
        toolbar={data.issues.length > 8 ? <SearchBox label="Find An Issue" value={q} onChange={setQ} placeholder="Issue, name or material" testID="issues-search" /> : undefined}
        exportName="Material issues"
        empty="No material given yet."
      />
    </View>
  );
}
