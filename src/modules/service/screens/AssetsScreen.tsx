import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, parseNumber, todayLocal } from '../../../shared/format';
import { useRowPage } from '../../../shared/hooks/useRowPage';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Button } from '../../../shared/ui/Button';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Lines, Panel, SearchBox, Two } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, DateBox, noCode, SideForm } from '../../inventory/blocks';
import { useAction, useData } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';
import { fullPublicUrl, monthYear, serviceApi, shareLink, splitSerials, type Asset } from '../api/serviceApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ServiceAssets'>;
const MANY = 8;
const ADD = 'add';
const LINK = 'link';
const SOON = 60; // days before the end of a warranty in which its chip turns orange
const EMPTY = { name: '', brand: '', model: '', serials: '', location: '', warrantyMonths: '12', pmEveryMonths: '3' };

function WarrantyChip({ asset }: { asset: Asset }) {
  if (!asset.underWarranty) return <StatusChip label="Ended" tone="danger" />;
  const days = (Date.parse(asset.warrantyEnd) - Date.parse(todayLocal())) / 86400000;
  return days <= SOON ? <StatusChip label={`Ends ${formatDate(asset.warrantyEnd)}`} tone="warning" /> : <StatusChip label={monthYear(asset.warrantyEnd)} tone="success" />;
}

// Client machines with their place, warranty and next service.
export function AssetsScreen({ navigation, route }: Props) {
  const { data, error, reload } = useData(useCallback(async () => {
    const [rows, projects] = await Promise.all([serviceApi.assets(), projectApi.list().catch(() => [])]);
    return { rows, projects };
  }, []));
  const page = useRowPage(navigation, route); // a machine, the new machine form and the link are pages of their own
  const [projectId, setProjectId] = useState('');
  const [f, setF] = useState({ ...EMPTY, installedOn: todayLocal() });
  const [q, setQ] = useState('');
  const [link, setLink] = useState('');
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  useEffect(() => navigation.addListener?.('focus', () => { void reload(); }), [navigation, reload]);
  const back = () => navigation.navigate('Service');
  if (error) return <AppScreen title="Machines" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title="Machines" onBack={back}><ActivityIndicator /></AppScreen>;

  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const show = (next: string) => { setProblem(''); setLink(''); page.show(next); };
  const close = () => { setProblem(''); setLink(''); page.hide(); };
  const serials = splitSerials(f.serials);
  const count = Math.max(1, serials.length);
  const save = async () => {
    const warrantyMonths = parseNumber(f.warrantyMonths);
    const pmEveryMonths = parseNumber(f.pmEveryMonths || '0');
    if (!projectId) return setProblem('Choose the project');
    if (warrantyMonths === null || pmEveryMonths === null) return setProblem('Write the warranty and the service gap in months');
    if (await run('save', () => serviceApi.addAssets({ projectId, name: f.name.trim(), brand: f.brand.trim() || undefined, model: f.model.trim() || undefined, serials: serials.length ? serials : [''], location: f.location.trim() || undefined, installedOn: f.installedOn, warrantyMonths, pmEveryMonths }))) { setF({ ...EMPTY, installedOn: todayLocal() }); close(); }
  };
  const share = () => run('link', async () => {
    if (!projectId) throw new Error('Choose the project');
    const url = fullPublicUrl((await serviceApi.publicLink(projectId)).path);
    const how = await shareLink(url, noCode(data.projects.find((p) => p.id === projectId)?.name));
    setLink(how === 'copied' ? `The link is copied. Send it to the client: ${url}` : `Send this link to the client: ${url}`);
  });

  const today = todayLocal();
  const columns: Column<Asset>[] = [
    { key: 'machine', label: 'Machine', width: 240, render: (a) => <Two title={[a.name, a.brand, a.model].filter(Boolean).join(', ')} sub={a.serialNo} /> },
    { key: 'project', label: 'Project', width: 190, render: (a) => noCode(a.projectName) },
    { key: 'place', label: 'Place', width: 150, render: (a) => a.location },
    { key: 'warranty', label: 'Warranty', width: 170, render: (a) => <WarrantyChip asset={a} /> },
    { key: 'next', label: 'Next Service', width: 130, render: (a) => (a.nextPmDate ? <Text style={a.nextPmDate <= today ? b.bad : b.text}>{formatDate(a.nextPmDate)}</Text> : 'Not planned') },
  ];
  const words = q.trim().toLowerCase();
  const shown = data.rows.filter((a) => [a.name, a.brand, a.model, a.serialNo, a.location, a.projectName].join(' ').toLowerCase().includes(words));
  const list = (
    <>
      {data.rows.length > MANY ? <SearchBox label="Find A Machine" value={q} onChange={setQ} placeholder="Machine, number or project" testID="as-search" /> : null}
      <DataTable columns={columns} rows={shown} keyOf={(a) => a.id} onRowPress={(a) => show(a.id)} rowTestID={(a) => `as-row-${a.serialNo || a.id}`} empty={data.rows.length ? 'No machine found.' : 'No machines yet. Add the machines you fixed to follow their warranty and service.'} testID="as-list" />
      <Button title="Link For Client Complaints" variant="outline" onPress={() => show(LINK)} testID="as-link-open" style={b.self} />
    </>
  );
  const pick = <SelectField label="Project" options={data.projects.map((p) => ({ value: p.id, label: noCode(p.name) }))} value={projectId} onChange={setProjectId} testID="as-project" />;
  const wrong = problem ? <ErrorBanner message={problem} testID="as-error" /> : null;
  if (page.open === ADD) return (
    <SideForm page title="Add Machine" onBack={close} testID="as-form" actions={[{ title: count > 1 ? `Save ${count} Machines` : 'Save Machine', primary: true, onPress: save, loading: busy === 'save', testID: 'as-save' }]}>
      {wrong}
      {pick}
      <TextField label="Machine" value={f.name} onChangeText={set('name')} placeholder="Split AC, 1.5 TR" testID="as-name" />
      <FormGrid>
        <TextField label="Make" value={f.brand} onChangeText={set('brand')} testID="as-brand" />
        <TextField label="Model" value={f.model} onChangeText={set('model')} testID="as-model" />
      </FormGrid>
      <TextField label="Machine Numbers, One On Each Line" value={f.serials} onChangeText={set('serials')} multiline testID="as-serials" />
      <TextField label="Place" value={f.location} onChangeText={set('location')} placeholder="Floor 3, Cabin 2" testID="as-location" />
      <DateBox label="Fixed On" value={f.installedOn} onChange={set('installedOn')} testID="as-installed" />
      <FormGrid>
        <TextField label="Warranty, Months" value={f.warrantyMonths} onChangeText={set('warrantyMonths')} keyboardType="number-pad" testID="as-warranty" />
        <TextField label="Service Every, Months" value={f.pmEveryMonths} onChangeText={set('pmEveryMonths')} keyboardType="number-pad" testID="as-pm" />
      </FormGrid>
    </SideForm>
  );
  if (page.open === LINK) return (
    <SideForm page title="Link For Client Complaints" onBack={close} actions={[{ title: 'Make The Link', primary: true, onPress: share, loading: busy === 'link', testID: 'as-link' }]}>
      {wrong}
      <Text style={b.small}>The client opens this link and writes the complaint. It comes to New in Service Calls.</Text>
      {pick}
      {link ? <Text style={b.text} selectable testID="as-link-info">{link}</Text> : null}
    </SideForm>
  );
  const one = data.rows.find((a) => a.id === page.open);
  if (one) return (
    <AppScreen title={one.name} onBack={close} testID="asset-page">
      <Panel title={[one.name, one.brand, one.model].filter(Boolean).join(', ')} right={<WarrantyChip asset={one} />} testID="as-detail">
        <Lines items={[
          { label: 'Machine number', value: one.serialNo || 'Not written' },
          { label: 'Project', value: noCode(one.projectName) },
          { label: 'Place', value: one.location || 'Not written' },
          { label: 'Fixed on', value: formatDate(one.installedOn) },
          { label: 'Warranty till', value: formatDate(one.warrantyEnd) },
          { label: 'Next service', value: one.nextPmDate ? formatDate(one.nextPmDate) : 'Not planned', bad: Boolean(one.nextPmDate && one.nextPmDate <= today) },
        ]} />
      </Panel>
    </AppScreen>
  );
  return (
    <ActionPage title="Machines" onBack={back} testID="assets-screen" actions={[{ title: 'Add Machine', icon: 'plus', primary: true, onPress: () => show(ADD), testID: 'as-add' }]}>
      {list}
    </ActionPage>
  );
}
