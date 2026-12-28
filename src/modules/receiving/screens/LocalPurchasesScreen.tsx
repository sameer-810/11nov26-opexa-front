import { useCallback, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { useWide } from '../../../shared/ui/page';
import { LocalPurchasesTable } from '../../localPurchase/components/LocalPurchasesTable';
import { AddPurchase } from '../../localPurchase/screens/AddPurchase';
import { Loading, useLoad } from '../../procurement/ui';
import { projectApi } from '../../project/api/projectApi';
import { canRecordAtSite } from '../canRecord';

type Props = NativeStackScreenProps<RootStackParamList, 'LocalPurchases'>;

// What was bought from nearby shops for one project, and the form to add one.
export function LocalPurchasesScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const wide = useWide(900);
  const [adding, setAdding] = useState(false);
  const fetcher = useCallback(() => projectApi.get(id), [id]);
  const { data: project, error, reload } = useLoad(fetcher);
  if (adding) return <AddPurchase projectId={id} onClose={() => setAdding(false)} />;
  const mayAdd = project && project.status !== 'closed' && (can(user, PERMS.PURCHASE_MANAGE) || canRecordAtSite(user, project.memberIds));
  const add = mayAdd ? <Button title="Add Purchase" icon="plus" variant={wide ? 'outline' : 'primary'} style={wide ? undefined : { flex: 1 }} onPress={() => setAdding(true)} testID="lp-add" /> : null;
  return (
    <AppScreen title="Local Purchase" onBack={() => navigation.navigate('ProjectDetail', { id })} right={wide ? add : null} footer={wide ? null : add} testID="local-purchases-screen">
      <Loading error={error} onRetry={reload} loaded={Boolean(project)} />
      <LocalPurchasesTable projectId={id} mayCreate={false} />
    </AppScreen>
  );
}
