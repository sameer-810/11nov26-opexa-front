import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { brandName, todayLocal } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { ErrorBanner } from '../../shared/ui/Banner';
import { FormGrid, Panel } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { errText } from '../inventory/ui';
import { DateBox } from '../procurement/components/DateBox';
import { projectApi } from '../project/api/projectApi';
import { approvalApi } from '../approval/api/approvalApi';
import { ActivityFeed } from './ActivityTimeline';
import { entityLabel, type ActivityFilters } from './activityApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ActivityLog'>;
type Option = { value: string; label: string };
const ALL = '';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = ['project', 'boq_item', 'boq_revision', 'requisition', 'purchase_order', 'delivery_challan', 'stock_adjustment', 'stock_transfer', 'local_purchase', 'boq_variation', 'warehouse', 'invoice', 'expense', 'subcontract_certificate', 'amc', 'asset', 'user'];

// The history of the whole company, for people with the right to see it.
export function ActivityLogScreen({ navigation }: Props) {
  const [f, setF] = useState({ from: `${todayLocal().slice(0, 8)}01`, to: todayLocal(), entityType: ALL, projectId: ALL, userId: ALL });
  const [filtering, setFiltering] = useState(false);
  const [options, setOptions] = useState<{ projects: Option[]; people: Option[] }>({ projects: [], people: [] });
  const [problem, setProblem] = useState('');

  useEffect(() => {
    void Promise.all([projectApi.list(), approvalApi.people()])
      .then(([p, u]) => setOptions({ projects: p.map((x) => ({ value: x.id, label: brandName(x.name) })), people: u.map((x) => ({ value: x.id, label: x.name })) }))
      .catch((e: unknown) => setProblem(errText(e)));
  }, []);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const all = (label: string, rest: Option[]) => [{ value: ALL, label }, ...rest];
  // A date still being typed is not sent.
  const filters: ActivityFilters = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== ALL && (!['from', 'to'].includes(k) || DATE.test(v))));

  return (
    <AppScreen title="History" onBack={() => navigation.navigate('Dashboard')} testID="activity-log-screen"
      right={<Button title="Filter" icon="funnel" variant="outline" onPress={() => setFiltering(!filtering)} testID="al-filter" />}>
      {filtering ? (
        <Panel>
          <FormGrid columns={3}>
            <DateBox label="From" value={f.from} onChange={set('from')} testID="al-from" />
            <DateBox label="To" value={f.to} onChange={set('to')} testID="al-to" />
            <SelectField label="What" value={f.entityType} onChange={set('entityType')} options={all('Everything', TYPES.map((t) => ({ value: t, label: entityLabel(t) })))} testID="al-type" />
            <SelectField label="Project" value={f.projectId} onChange={set('projectId')} options={all('All Projects', options.projects)} testID="al-project" />
            <SelectField label="Who" value={f.userId} onChange={set('userId')} options={all('Anyone', options.people)} testID="al-user" />
          </FormGrid>
        </Panel>
      ) : null}
      {problem ? <ErrorBanner message={problem} testID="al-problem" /> : null}
      <ActivityFeed key={JSON.stringify(filters)} filters={filters} showProject />
    </AppScreen>
  );
}
