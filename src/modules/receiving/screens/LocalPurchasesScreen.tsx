import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { colors } from '../../../shared/designSystem';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { projectApi } from '../../project/api/projectApi';
import type { BoqItem, Project } from '../../project/types';
import { canRecordAtSite } from '../canRecord';
import { localPurchaseApi } from '../../localPurchase/localPurchaseApi';
import { LocalPurchaseForm } from '../../localPurchase/components/LocalPurchaseForm';
import { LpList } from '../../localPurchase/components/LpList';
import type { LocalPurchase } from '../../localPurchase/types';

type Props = NativeStackScreenProps<RootStackParamList, 'LocalPurchases'>;
const FILTERS = [{ value: '', label: 'All' }, { value: 'pending_approval', label: 'Pending approval' }, { value: 'approved', label: 'Awaiting receipt' }, { value: 'received', label: 'In stock' }, { value: 'rejected', label: 'Rejected' }];

// A project's local purchases (Phase 5): a new purchase with its bill, and every purchase with where it stands.
export function LocalPurchasesScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const [rows, setRows] = useState<LocalPurchase[] | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [items, setItems] = useState<BoqItem[]>([]);
  const [status, setStatus] = useState('');
  const [adding, setAdding] = useState(false);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [lp, p, boq] = await Promise.all([localPurchaseApi.list(id, status || undefined), projectApi.get(id), projectApi.boq(id)]);
      setRows(lp);
      setProject(p);
      setItems(boq);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [id, status]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const mayAdd = !!project && project.status !== 'closed' && (can(user, PERMS.PURCHASE_MANAGE) || canRecordAtSite(user, project.memberIds));
  return (
    <AppScreen
      title="Local purchase"
      subtitle="Bought from a local shop for a site, outside the PO process; approved before it reaches stock"
      onBack={() => navigation.navigate('ProjectDetail', { id })}
      crumbs={[{ label: 'Projects', onPress: () => navigation.navigate('Projects') }, { label: project?.name ?? 'Project', onPress: () => navigation.navigate('ProjectDetail', { id }) }, { label: 'Local purchase' }]}
      testID="local-purchases-screen"
    >
      {loadError ? <ErrorState message={loadError} onRetry={load} /> : null}
      {!rows && !loadError ? <ActivityIndicator /> : null}
      {mayAdd && !adding ? <Button title="New local purchase" onPress={() => setAdding(true)} testID="lp-add" style={styles.self} /> : null}
      {adding ? (
        <LocalPurchaseForm
          projectId={id}
          items={items}
          onCancel={() => setAdding(false)}
          onSaved={(lp, failed) => {
            setAdding(false);
            navigation.navigate('LocalPurchaseDetail', { id: lp.id, ...(failed ? { failedUploads: failed } : {}) });
          }}
        />
      ) : null}
      <ChoiceChips label="Show" value={status} onChange={setStatus} options={FILTERS} testID="lp-filter" />
      {rows && rows.length === 0 && !adding ? <EmptyState title="No local purchases here" /> : null}
      {rows ? <LpList rows={rows} onOpen={(lp) => navigation.navigate('LocalPurchaseDetail', { id: lp.id })} /> : null}
      <Text style={styles.muted}>Purchases are approved by the project manager; stock is added once approved and received at site.</Text>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  self: { alignSelf: 'flex-start' },
  muted: { fontSize: 13, color: colors.textMuted },
});
