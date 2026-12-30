import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors } from '../../shared/designSystem';
import { brandName } from '../../shared/format';
import { ChoiceBoxes } from '../../shared/ui/ChoiceBoxes';
import { SelectField } from '../../shared/ui/SelectField';
import { approvalApi } from '../approval/api/approvalApi';
import { challanApi } from '../deliveryChallan/api/challanApi';
import { invoiceApi } from '../invoice/invoiceApi';
import { projectApi } from '../project/api/projectApi';
import { projectFinanceApi } from '../projectFinance/projectFinanceApi';
import { purchaseOrderApi } from '../purchaseOrder/api/purchaseOrderApi';
import { requisitionApi } from '../requisition/api/requisitionApi';
import type { ReminderModule } from './reminderApi';

type Kind = 'boq' | 'requisition' | 'purchase_order' | 'delivery_challan' | 'approval' | 'invoice' | 'other';
export type About = { kind: Kind; projectId: string; recordId: string };
type Option = { value: string; label: string };

export const KINDS: { value: Kind; label: string }[] = [{ value: 'boq', label: 'BOQ' }, { value: 'requisition', label: 'Material Request' }, { value: 'purchase_order', label: 'Order' }, { value: 'delivery_challan', label: 'Challan' }, { value: 'invoice', label: 'Bill' }, { value: 'approval', label: 'Approval' }, { value: 'other', label: 'Other' }];
const RECORDS: Record<Exclude<Kind, 'other'>, (projectId: string) => Promise<Option[]>> = {
  boq: async (id) => (await projectFinanceApi.boqs(id)).map((b) => ({ value: b.id, label: b.name || b.number })),
  requisition: async (projectId) => (await requisitionApi.list({ projectId })).map((r) => ({ value: r.id, label: r.number })),
  purchase_order: async (projectId) => (await purchaseOrderApi.list({ projectId })).map((o) => ({ value: o.id, label: o.number })),
  delivery_challan: async (projectId) => (await challanApi.list({ projectId })).map((c) => ({ value: c.id, label: c.number })),
  invoice: async (projectId) => (await invoiceApi.list(projectId)).filter((i) => i.status !== 'cancelled').map((i) => ({ value: i.id, label: i.number || `Draft ${i.draftNo}` })),
  approval: async (projectId) => (await approvalApi.pending(projectId)).map((a) => ({ value: a.id, label: a.transactionNumber })),
};
const NO_PROJECT = 'none';

// What is saved with the reminder, or the text to show when something is still to be chosen.
export function aboutTarget(a: About): { module: ReminderModule; recordId?: string } | string {
  if (a.kind === 'other') return a.projectId ? { module: 'project', recordId: a.projectId } : { module: 'general' };
  if (!a.projectId) return 'Choose the project.';
  return a.recordId ? { module: a.kind, recordId: a.recordId } : 'Choose which one the reminder is about.';
}

// What a reminder is about: the kind, the project (when the page is not inside one) and which record.
export function AboutFields({ value, onChange, fixedProject, testID }: { value: About; onChange: (a: About) => void; fixedProject?: boolean; testID: string }) {
  const { kind, projectId } = value;
  const [projects, setProjects] = useState<Option[]>([]);
  const [records, setRecords] = useState<Option[] | null>(null);
  useEffect(() => {
    if (!fixedProject) projectApi.list().then((all) => setProjects(all.map((p) => ({ value: p.id, label: brandName(p.name) })))).catch(() => undefined);
  }, [fixedProject]);
  useEffect(() => {
    let live = true;
    setRecords(null);
    if (kind !== 'other' && projectId) RECORDS[kind](projectId).catch(() => []).then((r) => { if (live) setRecords(r); });
    return () => { live = false; };
  }, [kind, projectId]);
  return (
    <>
      <ChoiceBoxes label="Remind Me About" options={KINDS} value={[kind]} onPick={(k) => onChange({ ...value, kind: k, recordId: '' })} testID={`${testID}-about`} />
      {fixedProject ? null : <SelectField label="Project" value={projectId || NO_PROJECT} onChange={(v) => onChange({ ...value, projectId: v === NO_PROJECT ? '' : v, recordId: '' })} options={[{ value: NO_PROJECT, label: 'No Project' }, ...projects]} testID={`${testID}-project`} />}
      {kind === 'other' || !projectId ? null : records?.length === 0
        ? <Text style={styles.text}>There is no {KINDS.find((k) => k.value === kind)?.label} in this project yet.</Text>
        : <SelectField label="Which One" value={value.recordId} onChange={(v) => onChange({ ...value, recordId: v })} options={records ?? []} testID={`${testID}-record`} />}
    </>
  );
}

const styles = StyleSheet.create({ text: { fontSize: 15, color: colors.text } });
