import { useCallback, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { SearchBox, Two, useWide } from '../../../shared/ui/page';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { useData } from '../../inventory/ui';
import { clientApi, type Client } from '../clientApi';

export function ClientsScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Clients'>) {
  const [q, setQ] = useState('');
  const phone = !useWide(600);
  const { data, error, reload } = useData(useCallback(() => clientApi.list(), []));
  const open = (c: Client) => navigation.navigate('ClientForm', { id: c.id });
  const columns: Column<Client>[] = [
    { key: 'name', label: 'Client', width: 260, render: (c) => <Two title={c.name} sub={c.companyName} />, sort: (c) => c.name, search: (c) => `${c.name} ${c.companyName}`, csv: (c) => c.name },
    { key: 'gst', label: 'GST Number', width: 180, render: (c) => c.gstNumber || 'Not given', search: (c) => c.gstNumber },
    { key: 'address', label: 'Office Address', width: 320, render: (c) => c.address || 'Not given', search: (c) => c.address },
    { key: 'open', label: '', width: 90, align: 'right', noExport: true, render: (c) => <Button title="Open" variant="outline" onPress={() => open(c)} testID={`client-${c.id}`} /> },
  ];
  const add = <Button title="Add Client" icon="plus" onPress={() => navigation.navigate('ClientForm', {})} style={phone ? { flex: 1 } : undefined} testID="add-client" />;
  return (
    <AppScreen title="Clients" onBack={() => navigation.goBack()} right={phone ? undefined : add} footer={phone ? add : undefined} testID="clients-screen">
      {data && data.length > 8 ? <SearchBox label="Search clients" placeholder="Name, company or GST" value={q} onChange={setQ} testID="client-search" /> : null}
      {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <Skeleton /> : (
        <DataTable columns={columns} rows={data} keyOf={(c) => c.id} testID="clients" search={q} empty="No clients yet. Choose Add Client." onRowPress={open} exportName="Clients"
          phoneRow={(c) => ({ title: c.name, sub: c.companyName, right: <Button title="Open" variant="outline" onPress={() => open(c)} testID={`client-${c.id}`} /> })} />
      )}
    </AppScreen>
  );
}
