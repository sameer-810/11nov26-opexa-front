import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { useData, s, errText } from '../../inventory/ui';
import { clientApi } from '../clientApi';

export function ClientsScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Clients'>) {
  const [q, setQ] = useState('');
  const { data, error, reload } = useData(useCallback(() => clientApi.list(q), [q]));
  return <AppScreen title="Clients" onBack={() => navigation.goBack()} testID="clients-screen">
    <View style={s.form}>
      <View style={s.row}><TextField label="Search clients" value={q} onChangeText={setQ} placeholder="Name, company or GST" testID="client-search" /><Button title="Add client" onPress={() => navigation.navigate('ClientForm', {})} testID="add-client" /></View>
      {error ? <ErrorBanner message={error} /> : null}
      {!data ? <ActivityIndicator /> : data.length === 0 ? <Text style={s.muted}>No clients found.</Text> : data.map((c) => <View key={c.id} style={s.card}><Text style={s.title}>{c.name}</Text><Text style={s.muted}>{c.companyName}{c.gstNumber ? ` · GST ${c.gstNumber}` : ''}</Text><Text style={s.muted}>{c.address || 'No branch address recorded'}</Text><Button title="View / edit" variant="ghost" onPress={() => navigation.navigate('ClientForm', { id: c.id })} testID={`client-${c.id}`} /></View>)}
    </View>
  </AppScreen>;
}
