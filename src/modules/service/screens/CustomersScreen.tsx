import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate } from '../../../shared/format';
import { useSearchText } from '../../../shared/hooks/useDebouncedValue';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Lines, Panel, SearchBox, Split, Two, useWide } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, Note, rupees, SideForm, type Act } from '../../inventory/blocks';
import { useAction, useData } from '../../inventory/ui';
import { AMC_STATUS, customerApi, type Customer, type CustomerDetail } from '../api/handoverApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Customers'>;
const EMPTY = { name: '', gstin: '', address: '', contact: '', phone: '' };
const MANY = 8;

// Clients with their projects, machines and yearly service.
export function CustomersScreen({ navigation }: Props) {
  const { user } = useAuth();
  const edit = [PERMS.SERVICE_MANAGE, PERMS.PROJECT_MANAGE, PERMS.SALES_MANAGE].some((p) => can(user, p));
  const wide = useWide(1000);
  const [q, setQ] = useState('');
  const search = useSearchText(q);
  const { data, error, reload } = useData(useCallback(() => customerApi.list(search), [search]));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [open, setOpen] = useState<CustomerDetail | null>(null);
  const [adding, setAdding] = useState(false);
  const [said, setSaid] = useState('');
  const [f, setF] = useState(EMPTY);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const back = () => navigation.navigate('Service');
  if (error) return <AppScreen title="Clients" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;

  const show = (c: Customer) => { setAdding(false); void run(`o-${c.id}`, async () => setOpen(await customerApi.get(c.id))); };
  const stop = () => { setAdding(false); setProblem(''); };
  const create = async () => {
    if (f.name.trim().length < 2) return setProblem('Write the client name');
    const text = (v: string) => v.trim() || undefined;
    if (await run('add', async () => setOpen(await customerApi.create({ name: f.name.trim(), gstin: text(f.gstin), address: text(f.address), contacts: f.contact.trim() || f.phone.trim() ? [{ name: text(f.contact), phone: text(f.phone) }] : undefined })))) { setF(EMPTY); stop(); }
  };
  const sync = () => run('sync', async () => { const r = await customerApi.syncFromProjects(); setSaid(r.created ? `${r.created} clients added from the projects.` : 'All clients of the projects are already here.'); });

  const columns: Column<Customer>[] = [
    { key: 'name', label: 'Client', width: 240, render: (c) => <Two title={c.name} sub={c.address} /> },
    { key: 'who', label: 'Person', width: 180, render: (c) => (c.contacts[0] ? <Two title={c.contacts[0].name || c.contacts[0].phone} sub={c.contacts[0].name ? c.contacts[0].phone : undefined} /> : 'Not added') },
    { key: 'machines', label: 'Machines', width: 100, align: 'right', render: (c) => String(c.assets ?? 0) },
    { key: 'yearly', label: 'Yearly Service', width: 130, align: 'right', render: (c) => (c.activeAmcs ? String(c.activeAmcs) : 'None') },
  ];
  const list = (
    <>
      {problem && !adding ? <ErrorBanner message={problem} testID="cust-problem" /> : null}
      {said ? <Note>{said}</Note> : null}
      {q || (data?.length ?? 0) > MANY ? <SearchBox label="Find A Client" value={q} onChange={setQ} placeholder="Client name" testID="cust-search" /> : null}
      {data ? <DataTable columns={columns} rows={data} keyOf={(c) => c.id} onRowPress={show} rowStyle={(c) => (c.id === open?.id ? b.on : undefined)} rowTestID={(c) => `cust-${c.name}`} empty={search ? 'No client matches this search.' : edit ? 'No clients yet. Press New Client to add one.' : 'Clients will show here once they are added.'} testID="cust-list" /> : null}
    </>
  );
  const detail = open ? (
    <>
      <Panel title={open.name} testID="cust-detail">
        <Lines items={[
          ...(open.address ? [{ label: 'Address', value: open.address }] : []),
          ...(open.gstin ? [{ label: 'GST number', value: open.gstin }] : []),
          ...open.contacts.map((x) => ({ label: x.name || 'Person', value: x.phone || x.email || '', sub: x.designation || undefined })),
          { label: 'Machines we serve', value: String(open.assets) },
        ]} />
      </Panel>
      {open.projects.length ? <Panel title="Projects"><Lines items={open.projects.map((p) => ({ label: p.name, value: p.status === 'closed' ? 'Closed' : 'Going On', onPress: () => navigation.navigate('ProjectDetail', { id: p.id }) }))} /></Panel> : null}
      {open.amcs.length ? <Panel title="Yearly Service"><Lines items={open.amcs.map((a) => ({ label: `${a.number}, ${AMC_STATUS[a.status] ?? a.status}`, value: rupees(a.contractValue), sub: `${formatDate(a.startDate)} to ${formatDate(a.endDate)}` }))} /></Panel> : null}
      <Button title="Close" variant="outline" onPress={() => setOpen(null)} testID="cust-close" />
    </>
  ) : null;
  const form = (
    <SideForm page={!wide} title="New Client" onBack={stop} testID="cust-form" actions={[...(wide ? [{ title: 'Cancel', onPress: stop }] : []), { title: 'Save Client', primary: true, onPress: create, loading: busy === 'add', testID: 'cust-add' }]}>
      {problem ? <ErrorBanner message={problem} testID="cust-problem" /> : null}
      <TextField label="Client Name" value={f.name} onChangeText={set('name')} testID="cust-name" />
      <TextField label="GST Number" value={f.gstin} onChangeText={set('gstin')} autoCapitalize="characters" />
      <TextField label="Address" value={f.address} onChangeText={set('address')} multiline />
      <FormGrid>
        <TextField label="Person" value={f.contact} onChangeText={set('contact')} />
        <TextField label="Phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
      </FormGrid>
    </SideForm>
  );
  if (adding && !wide) return form;
  if (open && !wide) return <AppScreen title={open.name} onBack={() => setOpen(null)}>{detail}</AppScreen>;
  const actions: Act[] = edit && !adding ? [{ title: 'Add From Projects', short: 'From Projects', onPress: sync, loading: busy === 'sync', testID: 'cust-sync' }, { title: 'New Client', icon: 'plus', primary: true, onPress: () => { setProblem(''); setAdding(true); }, testID: 'cust-new' }] : [];
  return (
    <ActionPage title="Clients" onBack={back} testID="customers-screen" actions={actions}>
      {data ? null : <Text style={b.small}>Loading clients</Text>}
      {adding || open ? <Split main={list} side={adding ? form : detail} /> : list}
    </ActionPage>
  );
}
