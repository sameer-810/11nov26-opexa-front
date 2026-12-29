import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { parseNumber } from '../../shared/format';
import { ErrorBanner } from '../../shared/ui/Banner';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { FormGrid, Split, Two, useWide } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { TextField } from '../../shared/ui/TextField';
import { ActionPage, b, DateBox, noCode, rupees, SideForm } from '../inventory/blocks';
import { useAction, useData } from '../inventory/ui';
import type { Project } from '../project/types';
import { SUB_TYPE, subcontractApi, type Agreement, type Subcontractor, type SubType, type SummaryRow } from './subcontractApi';

type Row = Subcontractor & { money?: SummaryRow };
const TYPES = (Object.keys(SUB_TYPE) as SubType[]).map((v) => ({ value: v, label: SUB_TYPE[v] }));
const NEW = { name: '', phone: '', gst: '', type: 'labour' as SubType };
const TERMS = { sub: '', project: '', title: '', keep: '', advance: '', until: '' };

// The contractors with the money of each, and the terms agreed with them for a project.
export function ContractorsPage({ subs, agreements, projects, projectId, pm, onBack, onChange, onOpen }: { subs: Subcontractor[]; agreements: Agreement[]; projects: Project[]; projectId?: string; pm: boolean; onBack: () => void; onChange: () => void; onOpen: (id: string) => void }) {
  const wide = useWide(1000);
  const { data: money } = useData(useCallback(() => subcontractApi.summary(projectId), [projectId]));
  const [form, setForm] = useState<'' | 'contractor' | 'terms'>('');
  const [f, setF] = useState(NEW);
  const [t, setT] = useState({ ...TERMS, project: projectId ?? '' });
  const { busy, problem, run, setProblem } = useAction(onChange);
  const nameOf = (id: string) => subs.find((x) => x.id === id)?.name ?? '';
  const close = () => { setForm(''); setProblem(''); };

  const saveContractor = async () => { if (await run('sub', () => subcontractApi.createSubcontractor({ name: f.name.trim(), phone: f.phone || undefined, gstin: f.gst || undefined, type: f.type }))) { setF(NEW); close(); } };
  const saveTerms = async () => {
    if (await run('ag', () => subcontractApi.createAgreement({ subcontractorId: t.sub, projectId: t.project, title: t.title.trim(), retentionPct: parseNumber(t.keep) ?? 0, advanceRecoveryPct: parseNumber(t.advance) ?? 0, ...(t.until ? { dlpEndsOn: t.until } : {}) }))) { setT({ ...TERMS, project: projectId ?? '' }); close(); }
  };
  const contractorForm = (
    <SideForm page={!wide} title="New Contractor" onBack={close} formID="sc-form" actions={[...(wide ? [{ title: 'Cancel', onPress: close }] : []), { title: 'Save Contractor', primary: true, onPress: saveContractor, loading: busy === 'sub', testID: 'sc-save' }]}>
      {problem ? <ErrorBanner message={problem} testID="sc-problem" /> : null}
      <TextField label="Name" value={f.name} onChangeText={(name) => setF({ ...f, name })} testID="sc-name" />
      <SelectField label="Kind Of Work" options={TYPES} value={f.type} onChange={(v) => setF({ ...f, type: v as SubType })} testID="sc-type" />
      <TextField label="Phone" value={f.phone} onChangeText={(phone) => setF({ ...f, phone })} keyboardType="phone-pad" />
      <TextField label="GST Number" value={f.gst} onChangeText={(gst) => setF({ ...f, gst })} autoCapitalize="characters" />
    </SideForm>
  );
  const termsForm = (
    <SideForm page={!wide} title="New Terms" onBack={close} formID="ag-form" actions={[...(wide ? [{ title: 'Cancel', onPress: close }] : []), { title: 'Save Terms', primary: true, onPress: saveTerms, loading: busy === 'ag', testID: 'ag-save' }]}>
      {problem ? <ErrorBanner message={problem} testID="sc-problem" /> : null}
      <SelectField label="Contractor" options={subs.map((x) => ({ value: x.id, label: x.name }))} value={t.sub} onChange={(sub) => setT({ ...t, sub })} testID="ag-sub" />
      {projectId ? null : <SelectField label="Project" options={projects.map((p) => ({ value: p.id, label: noCode(p.name) }))} value={t.project} onChange={(project) => setT({ ...t, project })} testID="ag-proj" />}
      <TextField label="Work" value={t.title} onChangeText={(title) => setT({ ...t, title })} testID="ag-title" />
      <FormGrid>
        <TextField label="Keep Back %" value={t.keep} onChangeText={(keep) => setT({ ...t, keep })} keyboardType="decimal-pad" testID="ag-keep" />
        <TextField label="Cut For Advance %" value={t.advance} onChangeText={(advance) => setT({ ...t, advance })} keyboardType="decimal-pad" />
      </FormGrid>
      <DateBox label="Keep Back Until" value={t.until} onChange={(until) => setT({ ...t, until })} testID="ag-dlp" />
    </SideForm>
  );
  if (form && !wide) return form === 'terms' ? termsForm : contractorForm;

  const rows: Row[] = subs.map((x) => ({ ...x, money: money?.rows.find((r) => r.subcontractorId === x.id) }));
  const cash = (key: keyof SummaryRow) => (r: Row) => (r.money ? rupees(Number(r.money[key] ?? 0)) : '');
  const columns: Column<Row>[] = [
    { key: 'name', label: 'Contractor', width: 200, render: (r) => <Two title={r.name} sub={[SUB_TYPE[r.type], r.isActive ? '' : 'Not used now'].filter(Boolean).join(', ')} /> },
    { key: 'phone', label: 'Phone', width: 120, render: (r) => r.phone },
    { key: 'ordered', label: 'Work Orders', width: 120, align: 'right', render: cash('orderedValue') },
    { key: 'done', label: 'Work Done', width: 120, align: 'right', render: cash('approvedValue') },
    { key: 'paid', label: 'Paid', width: 110, align: 'right', render: cash('paid') },
    { key: 'left', label: 'Left To Pay', width: 120, align: 'right', render: cash('outstanding') },
    { key: 'kept', label: 'Kept Back', width: 110, align: 'right', render: cash('retentionHeld') },
  ];
  const terms: Column<Agreement>[] = [
    { key: 'who', label: 'Contractor', width: 180, render: (a) => nameOf(a.subcontractorId) },
    { key: 'title', label: 'Work', width: 220, render: (a) => a.title },
    ...(projectId ? [] : [{ key: 'project', label: 'Project', width: 180, render: (a: Agreement) => noCode(projects.find((p) => p.id === a.projectId)?.name) }]),
    { key: 'keep', label: 'Keep Back', width: 100, align: 'right', render: (a) => `${a.retentionPct}%` },
    { key: 'advance', label: 'Cut For Advance', width: 130, align: 'right', render: (a) => `${a.advanceRecoveryPct}%` },
  ];
  const lists = (
    <>
      <DataTable exportName="Contractors" columns={columns} rows={rows} keyOf={(r) => r.id} onRowPress={(r) => onOpen(r.id)} rowTestID={(r) => `sc-open-${r.code}`} empty="No contractors yet. Use New Contractor to add the first one." testID="sc-list" />
      <Text style={b.bold} accessibilityRole="header">Terms Agreed</Text>
      <DataTable exportName="Contractor terms" columns={terms} rows={agreements} keyOf={(a) => a.id} empty="No terms yet. A work order needs the terms agreed with the contractor." testID="ag-list" />
    </>
  );
  const actions = [...(pm ? [{ title: 'New Terms', icon: 'plus' as const, onPress: () => setForm('terms'), testID: 'ag-new' }] : []), { title: 'New Contractor', icon: 'plus' as const, primary: true, onPress: () => setForm('contractor'), testID: 'sc-create-sub' }];
  return (
    <ActionPage title="Contractors And Terms" onBack={onBack} testID="sc-contractors" actions={form ? [] : actions}>
      {form ? <Split main={lists} side={form === 'terms' ? termsForm : contractorForm} /> : lists}
    </ActionPage>
  );
}
