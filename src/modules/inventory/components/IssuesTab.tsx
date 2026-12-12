import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { subcontractApi } from '../../subcontract/subcontractApi';
import { projectApi } from '../../project/api/projectApi';
import { inventoryApi } from '../api/inventoryApi';
import { s, useAction, useData } from '../ui';
import { SitePicker } from '../../project/components/SitePicker';
import { approvalApi } from '../../approval/api/approvalApi';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { ISSUE_STATUS, type Issue } from '../types';
import { DataTable, type Column } from '../../../shared/ui/DataTable';

// Material issued to subcontractors / staff (from a warehouse, or package material from a site),
// then returned or confirmed as consumed.
export function IssuesTab() {
  const fetcher = useCallback(async () => {
    const [issues, warehouses, stock, projects, people, subs, wos] = await Promise.all([inventoryApi.issues(), inventoryApi.warehouses(), inventoryApi.stock(), projectApi.list().catch(() => []), approvalApi.people().catch(() => []), subcontractApi.subcontractors().catch(() => []), subcontractApi.workOrders().catch(() => [])]);
    return { issues, warehouses, stock, projects, people, subs, wos };
  }, []);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => void reload());
  const [fromKind, setFromKind] = useState<'warehouse' | 'site'>('warehouse');
  const [from, setFrom] = useState('');
  const [fromSite, setFromSite] = useState('');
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
  const [open, setOpen] = useState('');
  const [q, setQ] = useState('');
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;
  // Site stock is per site (Phase 3): only what is at the chosen site can be issued from it.
  const avail = data.stock.filter((r) => r.location.kind === fromKind && r.location.id === from && (fromKind !== 'site' || !fromSite || r.location.siteId === fromSite) && r.available > 0);
  const source = (i: Issue) => (i.from.kind === 'warehouse' ? data.warehouses.find((w) => w.id === i.from.id)?.label : data.projects.find((p) => p.id === i.from.id)?.name) ?? '—';
  const sum = (i: Issue, k: 'qty' | 'qtyReturned' | 'qtyConsumed' | 'withHolder') => i.lines.reduce((n, l) => n + l[k], 0);
  const num = (key: string, label: string, k: 'qty' | 'qtyReturned' | 'qtyConsumed' | 'withHolder'): Column<Issue> => ({ key, label, width: 100, align: 'right', render: (i) => formatNumber(sum(i, k)), csv: (i) => sum(i, k), sort: (i) => sum(i, k) });
  const cols: Column<Issue>[] = [
    { key: 'no', label: 'Issue no.', width: 130, render: (i) => i.number, sort: (i) => i.number, search: (i) => i.number },
    { key: 'date', label: 'Date', width: 110, render: (i) => formatDate(i.createdAt), sort: (i) => i.createdAt },
    { key: 'from', label: 'From', width: 160, render: source, sort: source, search: source },
    { key: 'to', label: 'Issued to', width: 170, render: (i) => i.issuedTo.name, sort: (i) => i.issuedTo.name, search: (i) => i.issuedTo.name },
    { key: 'kind', label: 'Type', width: 110, render: (i) => i.issuedTo.kind, sort: (i) => i.issuedTo.kind, search: (i) => i.issuedTo.kind },
    { key: 'items', label: 'Items', width: 70, align: 'right', render: (i) => i.lines.length, search: (i) => i.lines.map((l) => l.name).join(' ') },
    num('qty', 'Issued', 'qty'), num('ret', 'Returned', 'qtyReturned'), num('con', 'Consumed', 'qtyConsumed'), num('hold', 'With holder', 'withHolder'),
    { key: 'status', label: 'Status', width: 170, render: (i) => <StatusChip label={ISSUE_STATUS[i.status].label} tone={ISSUE_STATUS[i.status].tone} testID={`issue-status-${i.number}`} />, csv: (i) => ISSUE_STATUS[i.status].label, sort: (i) => i.status, search: (i) => ISSUE_STATUS[i.status].label },
  ];
  const sel = data.issues.find((i) => i.id === open);
  return (
    <View style={s.list} testID="issues-tab">
      {problem ? <ErrorBanner message={problem} /> : null}
      <View style={s.form}>
        <Text style={s.title}>Issue material</Text>
        <Text style={s.muted}>From a site, only package (non-billable) material is issued; BOQ items are recorded as installed.</Text>
        <ChoiceChips label="From" options={[{ value: 'warehouse', label: 'Warehouse' }, { value: 'site', label: 'Project site' }]} value={fromKind} onChange={(v) => { setFromKind(v as 'warehouse' | 'site'); setFrom(''); }} />
        <ChoiceChips label={fromKind === 'site' ? 'Project' : 'Warehouse'} options={fromKind === 'site' ? data.projects.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` })) : data.warehouses.filter((w) => w.isActive).map((w) => ({ value: w.id, label: w.label }))} value={from} onChange={setFrom} testID="issue-from" />
        {fromKind === 'site' && from ? <SitePicker projectId={from} value={fromSite} onChange={setFromSite} label="From site" testID="issue-from-site" /> : null}
        <ChoiceChips label="Issue to" options={[{ value: 'subcontractor', label: 'Subcontractor' }, { value: 'employee', label: 'Employee' }, { value: 'other', label: 'Other' }]} value={kind} onChange={(v) => setKind(v as typeof kind)} />
        {kind === 'employee' && storeManager ? <ChoiceChips label="Engineer (must accept it in the app)" options={[{ value: '', label: 'Not in the app' }, ...data.people.map((p) => ({ value: p.id, label: p.name }))]} value={personId} onChange={setPersonId} testID="issue-person" /> : null}
        {kind === 'subcontractor' ? <ChoiceChips label="Subcontractor" options={[{ value: '', label: 'Not in the master' }, ...data.subs.filter((x) => x.isActive).map((x) => ({ value: x.id, label: x.name }))]} value={subId} onChange={(v) => { setSubId(v); setWoId(''); }} testID="issue-sub" /> : null}
        {kind === 'subcontractor' && subId ? <ChoiceChips label="For work order" options={[{ value: '', label: 'None' }, ...data.wos.filter((w) => w.subcontractorId === subId && w.status === 'approved' && (fromKind !== 'site' || w.projectId === from)).map((w) => ({ value: w.id, label: w.number }))]} value={woId} onChange={setWoId} testID="issue-wo" /> : null}
        {(kind !== 'employee' || !personId) && !(kind === 'subcontractor' && subId) ? <TextField label="Name" value={who} onChangeText={setWho} testID="issue-who" /> : null}
        {avail.map((r) => <View key={r.materialId} style={s.row}><Text style={[s.muted, s.cell]}>{r.name}: {formatNumber(r.available)} {r.unit}</Text><TextField label="Qty" value={qtys[r.materialId] ?? ''} onChangeText={(v) => setQtys((q) => ({ ...q, [r.materialId]: v }))} keyboardType="decimal-pad" /></View>)}
        <Button title="Issue" onPress={() => run('issue', async () => { await inventoryApi.createIssue({ from: { kind: fromKind, id: from, ...(fromKind === 'site' && fromSite ? { siteId: fromSite } : {}) }, issuedTo: kind === 'employee' && personId ? { kind, refId: personId, name: data.people.find((p) => p.id === personId)?.name ?? who } : kind === 'subcontractor' && subId ? { kind, refId: subId, name: data.subs.find((x) => x.id === subId)?.name ?? who, ...(woId ? { workOrderId: woId } : {}) } : { kind, name: who }, lines: avail.map((r) => ({ materialId: r.materialId, qty: parseNumber(qtys[r.materialId] ?? '') ?? 0, ...(fromKind === 'site' ? { billable: false } : {}) })).filter((l) => l.qty > 0) }); setQtys({}); })} loading={busy === 'issue'} testID="issue-save" />
      </View>
      {sel ? [sel].map((i) => (
        <View key={i.id} style={s.card} testID="issue-detail">
          <View style={s.row}><Text style={s.number}>{i.number}</Text><StatusChip label={ISSUE_STATUS[i.status].label} tone={ISSUE_STATUS[i.status].tone} /><Button title="Close" variant="ghost" onPress={() => setOpen('')} testID="issue-detail-close" /></View>
          <Text style={s.title}>To {i.issuedTo.name} ({i.issuedTo.kind}) · {formatDate(i.createdAt)}</Text>
          {i.rejectReason ? <Text style={s.muted}>Rejected: {i.rejectReason}</Text> : null}
          {i.resolution ? <Text style={s.muted}>Resolved: {i.resolution}</Text> : null}
          {i.status === 'rejected' && storeManager ? (
            <View style={s.row}>
              <TextField label="What was done (material back in stock)" value={notes[i.id] ?? ''} onChangeText={(v) => setNotes((x) => ({ ...x, [i.id]: v }))} testID={`issue-resolve-note-${i.number}`} />
              <Button title="Take back into stock" onPress={() => run(`res-${i.id}`, () => inventoryApi.resolveIssue(i.id, (notes[i.id] ?? '').trim()))} loading={busy === `res-${i.id}`} testID={`issue-resolve-${i.number}`} />
            </View>
          ) : null}
          {i.lines.map((l) => (
            <View key={l.id} style={s.row}>
              <Text style={[s.muted, s.cell]}>{l.name}: issued {formatNumber(l.qty)} · returned {formatNumber(l.qtyReturned)} · consumed {formatNumber(l.qtyConsumed)} · with holder {formatNumber(l.withHolder)} {l.unit}</Text>
              {i.status === 'issued' && l.withHolder > 0 ? (
                <>
                  <TextField label="Qty" value={settle[l.id] ?? ''} onChangeText={(v) => setSettle((x) => ({ ...x, [l.id]: v }))} keyboardType="decimal-pad" />
                  <Button title="Returned" variant="outline" onPress={() => run(`r-${l.id}`, () => inventoryApi.settleIssue(i.id, 'return', [{ lineId: l.id, qty: parseNumber(settle[l.id] ?? '') ?? 0 }]))} />
                  <Button title="Consumed" variant="ghost" onPress={() => run(`c-${l.id}`, () => inventoryApi.settleIssue(i.id, 'consume', [{ lineId: l.id, qty: parseNumber(settle[l.id] ?? '') ?? 0 }]))} />
                </>
              ) : null}
            </View>
          ))}
        </View>
      )) : null}
      <DataTable
        columns={cols}
        rows={data.issues}
        keyOf={(i) => i.id}
        testID="issues"
        rowTestID={(i) => `issue-${i.number}`}
        onRowPress={(i) => setOpen(i.id)}
        search={q}
        toolbar={<TextField label="Search issues" value={q} onChangeText={setQ} testID="issues-search" />}
        exportName="Material issues"
        serial
        empty="No material issued yet."
      />
    </View>
  );
}
