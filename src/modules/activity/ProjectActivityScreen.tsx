import { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { FormGrid, Panel } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { ActivityFeed } from './ActivityTimeline';
import { entityLabel } from './activityApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectActivity'>;
const TYPES = ['', 'project', 'boq_item', 'milestone', 'requisition', 'purchase_order', 'delivery_challan', 'invoice', 'expense', 'material_return', 'stock_transfer', 'local_purchase', 'boq_variation', 'site_transfer', 'closure_exception'];

// Everything that changed on one project, newest first. Any person of the project can read it.
export function ProjectActivityScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const [entityType, setEntityType] = useState('');
  const [filtering, setFiltering] = useState(false);
  const filters = { projectId: id, entityType: entityType || undefined };
  return (
    <AppScreen title="History" onBack={() => navigation.navigate('ProjectWorkspace', { id })} testID="project-activity-screen"
      right={<Button title="Filter" icon="funnel" variant="outline" onPress={() => setFiltering(!filtering)} testID="pa-filter" />}>
      {filtering ? (
        <Panel><FormGrid columns={3}><SelectField label="What" value={entityType} onChange={setEntityType} options={TYPES.map((t) => ({ value: t, label: t ? entityLabel(t) : 'Everything' }))} testID="pa-type" /></FormGrid></Panel>
      ) : null}
      <ActivityFeed key={JSON.stringify(filters)} filters={filters} />
    </AppScreen>
  );
}
