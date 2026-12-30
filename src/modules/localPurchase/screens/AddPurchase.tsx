import { useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { Panel, useWide } from '../../../shared/ui/page';
import { Loading, useLoad } from '../../procurement/ui';
import { projectApi } from '../../project/api/projectApi';
import { useLpForm } from '../components/useLpForm';
import { useIsOwner } from '../../../shared/useIsOwner';

// The form to add a purchase of one project; the list pages show it in their own place.
export function AddPurchase({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const owner = useIsOwner();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const wide = useWide(900);
  const fetcher = useCallback(() => projectApi.boq(projectId), [projectId]);
  const { data: items, error, reload } = useLoad(fetcher);
  const form = useLpForm({ projectId, items: items ?? [], onSaved: (lp, failed) => { onClose(); navigation.navigate('LocalPurchaseDetail', { id: lp.id, ...(failed ? { failedUploads: failed } : {}) }); } });
  const send = <Button title={owner ? 'Approve' : 'Send For Approval'} onPress={() => void form.save()} loading={form.busy} style={wide ? undefined : { flex: 1 }} testID="lp-save" />;
  return (
    <AppScreen title="Local Purchase" help="Bought from a nearby shop? Add it here" onBack={onClose} right={wide ? <><Button title="Cancel" variant="outline" onPress={onClose} testID="lp-cancel" />{send}</> : null} footer={wide ? null : send} testID="local-purchases-screen">
      <Loading error={error} onRetry={reload} loaded={Boolean(items)} />
      {items ? (wide ? <Panel style={{ maxWidth: 900 }}>{form.fields}</Panel> : form.fields) : null}
    </AppScreen>
  );
}
