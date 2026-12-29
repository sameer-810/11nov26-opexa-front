import { useCallback, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Lines, List, Panel, Split } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, FigureStrip, rupees } from '../../inventory/blocks';
import { useAction, useData } from '../../inventory/ui';
import { AttachmentList, pickAttachment } from '../../requisition/components/Attachments';
import { SUB_TYPE, subcontractApi, type SubcontractorFile, type SubType } from '../subcontractApi';
import { orderChip } from '../words';

type Props = NativeStackScreenProps<RootStackParamList, 'SubcontractorDetail'>;
type Order = SubcontractorFile['workOrders'][number];
const NEW = { name: '', role: '', phone: '', email: '' };
const orders: Column<Order>[] = [
  { key: 'number', label: 'Work Order', width: 160, render: (w) => w.number },
  { key: 'value', label: 'Amount', width: 140, align: 'right', render: (w) => rupees(w.value) },
  { key: 'status', label: 'Status', width: 180, render: (w) => <StatusChip {...orderChip(w)} /> },
];

// One contractor: money, work orders, terms, people to call, papers and what was changed.
export function SubcontractorDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const manager = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.PURCHASE_MANAGE);
  const { data, error, reload } = useData(useCallback(() => subcontractApi.subcontractor(id), [id]));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [contact, setContact] = useState(NEW);
  const [adding, setAdding] = useState(false);
  const [paper, setPaper] = useState('');
  const back = () => navigation.navigate('Subcontract');
  if (error) return <AppScreen title="Contractor" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title="Contractor" onBack={back}><ActivityIndicator /></AppScreen>;

  const text = (v: string) => v.trim() || undefined;
  const close = () => { setAdding(false); setProblem(''); };
  const addContact = async () => {
    if (contact.name.trim().length < 2) return setProblem('Write the name');
    if (await run('contact', () => subcontractApi.updateSubcontractor(id, { contacts: [...data.contacts, { name: contact.name.trim(), role: text(contact.role), phone: text(contact.phone), email: text(contact.email) }] }))) { setContact(NEW); close(); }
  };
  const upload = () => run('doc', async () => { const f = await pickAttachment(); if (f) { await subcontractApi.addSubcontractorDocument(id, f, text(paper)); setPaper(''); } });
  const money = data.position;
  const person = [data.contactPerson, data.phone].filter(Boolean).join(', ');
  return (
    <ActionPage title={data.name} onBack={back} testID="sub-detail" crumbs={[{ label: 'Contractors', onPress: back }, { label: data.name }]} actions={manager ? [{ title: data.isActive ? 'Stop Using' : 'Use Again', onPress: () => run('active', () => subcontractApi.updateSubcontractor(id, { isActive: !data.isActive })), loading: busy === 'active', testID: 'sub-active' }, { title: 'Add Person', icon: 'plus', primary: true, onPress: () => setAdding(true), testID: 'sub-c-open' }] : []}>
      {problem && !adding ? <ErrorBanner message={problem} testID="sub-problem" /> : null}
      <FigureStrip testID="sub-money" items={[{ label: 'Work Orders', value: rupees(money.orderedValue) }, { label: 'Billed', value: rupees(money.certifiedGross) }, { label: 'Paid', value: rupees(money.paid) }, { label: 'Left To Pay', value: rupees(money.outstanding), main: true }, { label: 'Kept Back', value: rupees(money.retentionHeld) }]} />
      <Split
        main={(
          <>
            <DataTable columns={orders} rows={data.workOrders} keyOf={(w) => w.id} onRowPress={(w) => navigation.navigate('SubcontractWorkOrder', { id: w.id })} rowTestID={(w) => `sub-wo-${w.number}`} empty="Work orders given to this contractor will appear here." testID="sub-orders" />
            {data.agreements.length ? <Panel title="Terms Agreed"><Lines items={data.agreements.map((a) => ({ label: a.title, value: `Keep back ${a.retentionPct}%`, sub: a.status === 'active' ? undefined : 'Closed' }))} /></Panel> : null}
            <Panel title="Papers">
              {data.documents.length ? <AttachmentList items={data.documents.map((d) => ({ ...d, name: d.label ? `${d.label}, ${d.name}` : d.name }))} onError={setProblem} fetchFile={(a) => subcontractApi.subcontractorDocument(id, a.id)} /> : <Text style={b.small}>No papers added yet.</Text>}
              {manager ? <><TextField label="Name Of The Paper" value={paper} onChangeText={setPaper} placeholder="GST Certificate" testID="sub-doc-label" /><Button title="Add Paper" icon="upload" variant="outline" onPress={upload} loading={busy === 'doc'} testID="sub-doc-upload" style={b.self} /></> : null}
            </Panel>
            {data.history.length ? <List title="History" items={data.history.map((h, i) => ({ key: String(i), testID: `sub-hist-${i}`, title: `${h.action.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())}, ${h.by}`, sub: [formatDate(h.at), h.remarks, ...h.changes.map((c) => `${c.field}: ${String(c.old ?? 'none')} to ${String(c.new ?? 'none')}`)].filter(Boolean).join(', ') }))} /> : null}
          </>
        )}
        side={(
          <>
            <Panel title="About">
              {manager ? <SelectField label="Kind Of Work" options={(Object.keys(SUB_TYPE) as SubType[]).map((v) => ({ value: v, label: SUB_TYPE[v] }))} value={data.type} onChange={(v) => void run('type', () => subcontractApi.updateSubcontractor(id, { type: v as SubType }))} testID="sub-type" /> : null}
              <Lines items={[...(manager ? [] : [{ label: 'Kind of work', value: SUB_TYPE[data.type] }]), ...(data.gstin ? [{ label: 'GST number', value: data.gstin }] : []), ...(data.pan ? [{ label: 'PAN', value: data.pan }] : []), ...(person ? [{ label: 'Call', value: person }] : []), { label: 'In use', value: data.isActive ? 'Yes' : 'No' }]} />
            </Panel>
            <List title="People" empty={manager ? 'No people added yet. Use Add Person to add the first one.' : 'People to call at this contractor will appear here.'} items={data.contacts.map((c, i) => ({ key: `${c.name}-${i}`, testID: `sub-contact-${i}`, title: [c.name, c.role].filter(Boolean).join(', '), sub: [c.phone, c.email].filter(Boolean).join(', '), right: manager ? <Button title="Remove" variant="outline" onPress={() => run(`rm-${i}`, () => subcontractApi.updateSubcontractor(id, { contacts: data.contacts.filter((_, j) => j !== i) }))} /> : undefined }))} />
          </>
        )}
      />
      {adding ? (
        <Dialog title="Add Person" onClose={close} footer={<><Button title="Cancel" variant="outline" onPress={close} /><Button title="Save Person" onPress={addContact} loading={busy === 'contact'} testID="sub-c-add" /></>}>
          {problem ? <ErrorBanner message={problem} /> : null}
          <FormGrid>
            <TextField label="Name" value={contact.name} onChangeText={(name) => setContact({ ...contact, name })} testID="sub-c-name" />
            <TextField label="Work" value={contact.role} onChangeText={(role) => setContact({ ...contact, role })} testID="sub-c-role" />
            <TextField label="Phone" value={contact.phone} onChangeText={(phone) => setContact({ ...contact, phone })} keyboardType="phone-pad" testID="sub-c-phone" />
            <TextField label="Email" value={contact.email} onChangeText={(email) => setContact({ ...contact, email })} autoCapitalize="none" testID="sub-c-email" />
          </FormGrid>
        </Dialog>
      ) : null}
    </ActionPage>
  );
}
