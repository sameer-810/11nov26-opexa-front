import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { formatNumber, parseNumber } from '../../shared/format';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { FormGrid, Lines, Panel, SearchBox, Split } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { TextField } from '../../shared/ui/TextField';
import { UnitField } from '../../shared/ui/UnitField';
import { ActionPage, b, noCode, Note, QtyBox, rupees } from '../inventory/blocks';
import { useAction } from '../inventory/ui';
import { projectApi } from '../project/api/projectApi';
import type { BoqItem, Project } from '../project/types';
import { subcontractApi, type Agreement, type Subcontractor, type WoLineIn, type WoStage } from './subcontractApi';
import { useIsOwner } from '../../shared/useIsOwner';

const PRICE: { value: WoStage; label: string }[] = [{ value: 'quotation', label: 'Contractor Gave A Price' }, { value: 'negotiated', label: 'Price Being Agreed' }, { value: 'final', label: 'Price Agreed, Send For Approval' }];
const MANY = 8;

// New work order: the terms agreed with a contractor, the BOQ work given with its quantity and rate, and work that is not in the BOQ.
export function WorkOrderForm({ agreements, subs, projects, onBack, onContractors, onDone }: { agreements: Agreement[]; subs: Subcontractor[]; projects: Project[]; onBack: () => void; onContractors: () => void; onDone: (id: string) => void }) {
  const owner = useIsOwner();
  const [agreementId, setAgreementId] = useState('');
  const [boq, setBoq] = useState<BoqItem[]>([]);
  const [find, setFind] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [rate, setRate] = useState<Record<string, string>>({});
  const [terms, setTerms] = useState('');
  const [stage, setStage] = useState<WoStage>('quotation');
  const [free, setFree] = useState({ description: '', unit: '', qty: '', rate: '' });
  const { busy, problem, run, setProblem } = useAction(() => undefined);
  const active = agreements.filter((a) => a.status === 'active');
  const agreement = active.find((a) => a.id === agreementId);
  const agreedProject = agreement?.projectId;
  useEffect(() => { setQty({}); setRate({}); if (agreedProject) projectApi.boq(agreedProject).then(setBoq).catch(() => setBoq([])); }, [agreedProject]);

  const num = (v?: string) => parseNumber(v ?? '') ?? 0;
  const lines: WoLineIn[] = boq.filter((i) => num(qty[i.id]) > 0).map((i) => ({ workOrderItemId: i.id, qty: num(qty[i.id]), rate: num(rate[i.id]) }));
  if (free.description.trim() && num(free.qty)) lines.push({ description: free.description.trim(), unit: free.unit.trim() || 'Lot', qty: num(free.qty), rate: num(free.rate) });
  const save = async () => {
    if (!agreementId) return setProblem('Choose the contractor first');
    if (!lines.length) return setProblem('Write the quantity of the work you are giving');
    let id = '';
    if (await run('wo', async () => { id = (await subcontractApi.createWorkOrder({ agreementId, stage, terms: terms.trim() || undefined, lines })).id; })) onDone(id);
  };
  const shown = boq.filter((i) => `${i.serialNo} ${i.description}`.toLowerCase().includes(find.trim().toLowerCase()));
  const columns: Column<BoqItem>[] = [
    { key: 'work', label: 'Work', width: 280, render: (i) => i.description },
    { key: 'boq', label: 'In BOQ', width: 110, align: 'right', render: (i) => `${formatNumber(i.quantity)} ${i.unit}` },
    { key: 'qty', label: 'Give', width: 110, align: 'right', render: (i) => <QtyBox label={`Quantity, ${i.description}`} value={qty[i.id] ?? ''} onChangeText={(v) => setQty({ ...qty, [i.id]: v })} testID={`wo-qty-${i.serialNo}`} /> },
    { key: 'rate', label: 'Rate', width: 110, align: 'right', render: (i) => <QtyBox label={`Rate, ${i.description}`} value={rate[i.id] ?? ''} onChangeText={(v) => setRate({ ...rate, [i.id]: v })} testID={`wo-rate-${i.serialNo}`} /> },
    { key: 'amount', label: 'Amount', width: 120, align: 'right', render: (i) => { const v = num(qty[i.id]) * num(rate[i.id]); return v ? rupees(v) : ''; } },
  ];
  const label = (a: Agreement) => [subs.find((x) => x.id === a.subcontractorId)?.name, a.title, noCode(projects.find((p) => p.id === a.projectId)?.name)].filter(Boolean).join(', ');
  return (
    <ActionPage title="New Work Order" onBack={onBack} testID="wo-form" actions={[{ title: stage === 'final' ? (owner ? 'Approve' : 'Send For Approval') : 'Save Work Order', primary: true, onPress: save, loading: busy === 'wo', testID: 'wo-create' }]}>
      {problem ? <ErrorBanner message={problem} testID="wo-problem" /> : null}
      <Split
        main={(
          <>
            {agreementId ? null : <Note>Choose the contractor. The work of the project then shows here.</Note>}
            {boq.length > MANY ? <SearchBox label="Find Work" value={find} onChange={setFind} placeholder="Name of the work" testID="wo-search" /> : null}
            {agreementId ? <DataTable columns={columns} rows={shown} keyOf={(i) => i.id} empty="No BOQ work found." testID="wo-boq" /> : null}
            {agreementId ? (
              <Panel title="Work That Is Not In The BOQ">
                <TextField label="Work" value={free.description} onChangeText={(description) => setFree({ ...free, description })} testID="wo-free-desc" />
                <FormGrid columns={3}>
                  <UnitField label="Unit" value={free.unit} onChangeText={(unit) => setFree({ ...free, unit })} testID="wo-free-unit" />
                  <TextField label="Quantity" value={free.qty} onChangeText={(v) => setFree({ ...free, qty: v })} keyboardType="decimal-pad" testID="wo-free-qty" />
                  <TextField label="Rate" value={free.rate} onChangeText={(v) => setFree({ ...free, rate: v })} keyboardType="decimal-pad" testID="wo-free-rate" />
                </FormGrid>
              </Panel>
            ) : null}
          </>
        )}
        side={(
          <Panel title="Given To">
            <SelectField label="Contractor And Work" options={active.map((a) => ({ value: a.id, label: label(a) }))} value={agreementId} onChange={setAgreementId} testID="wo-agreement" />
            {agreement ? <Lines items={[{ label: 'Keep back from each bill', value: `${agreement.retentionPct}%` }, { label: 'Total', value: rupees(lines.reduce((a, l) => a + l.qty * l.rate, 0)) }]} /> : null}
            <SelectField label="Price" options={owner ? PRICE.map((p) => (p.value === 'final' ? { ...p, label: 'Price Agreed, Approve' } : p)) : PRICE} value={stage} onChange={(v) => setStage(v as WoStage)} testID="wo-stage" />
            <TextField label="Terms (If Any)" value={terms} onChangeText={setTerms} multiline testID="wo-terms" />
            {active.length ? null : <Text style={b.small}>No terms are agreed with a contractor yet. Add the contractor and the terms first.</Text>}
            <View><Button title="Contractors And Terms" variant="outline" onPress={onContractors} testID="wo-contractors" /></View>
          </Panel>
        )}
      />
    </ActionPage>
  );
}
