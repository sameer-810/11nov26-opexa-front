import { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { useWide } from '../../../shared/ui/page';
import { openProjects, PickFirst } from '../../procurement/components/PickFirst';
import { LocalPurchasesTable } from '../components/LocalPurchasesTable';
import { AddPurchase } from './AddPurchase';

type Props = NativeStackScreenProps<RootStackParamList, 'AllLocalPurchases'>;

// What was bought from nearby shops in every project the person may see.
export function AllLocalPurchasesScreen({ navigation }: Props) {
  const { user } = useAuth();
  const wide = useWide(900);
  const [projectId, setProjectId] = useState('');
  if (projectId) return <AddPurchase projectId={projectId} onClose={() => setProjectId('')} />;
  const add = [PERMS.PURCHASE_MANAGE, PERMS.RECEIVING_RECORD, PERMS.PROJECT_MANAGE].some((x) => can(user, x))
    ? <PickFirst title="Add Purchase" icon="plus" variant={wide ? 'outline' : 'primary'} style={wide ? undefined : { flex: 1 }} ask="Bought For Which Project?" empty="No open project." load={openProjects} onPick={setProjectId} testID="alp-add" /> : null;
  return (
    <AppScreen title="Local Purchase" onBack={() => navigation.navigate('Dashboard')} right={wide ? add : null} footer={wide ? null : add} testID="local-purchases-page">
      <LocalPurchasesTable mayCreate={false} />
    </AppScreen>
  );
}
