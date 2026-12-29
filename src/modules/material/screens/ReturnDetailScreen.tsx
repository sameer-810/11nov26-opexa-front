import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { materialApi } from '../api/materialApi';
import { ReturnPage } from '../components/ReturnPage';
import type { MaterialReturn } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ReturnDetail'>;

export function ReturnDetailScreen({ navigation, route }: Props) {
  const { id, attachFailed } = route.params;
  const { user } = useAuth();
  const [r, setR] = useState<MaterialReturn | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    materialApi.getReturn(id).then(setR).catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load'));
  }, [id]);
  if (!r) return <AppScreen title="Return" onBack={() => navigation.navigate('Dashboard')}>{error ? <ErrorBanner message={error} /> : <Skeleton kind="record" />}</AppScreen>;
  const manager = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.PURCHASE_MANAGE);
  return <ReturnPage r={r} onChange={setR} onBack={() => (manager ? navigation.navigate('Returns') : navigation.navigate('ProjectReturns', { id: r.projectId }))} top={attachFailed ? <ErrorBanner message="The return was saved, but some photos could not be uploaded." testID="return-attach-failed" /> : null} />;
}
