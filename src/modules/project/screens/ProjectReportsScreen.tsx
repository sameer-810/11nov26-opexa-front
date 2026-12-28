import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canSeeCosting, PERMS } from '../../../shared/permissions';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { List } from '../../../shared/ui/page';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectReports'>;
type Report = { key: string; title: string; body: string; open: () => void; show: boolean };

// The reports of this project in one place. Each opens its own page, where Excel and PDF are;
// the server decides what each person may see.
export function ProjectReportsScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const money = canSeeCosting(user);
  const reports: Report[] = [
    { key: 'material', title: 'Material Status', body: 'Every BOQ item: asked, ordered, on the way, received, fixed and at site', open: () => navigation.navigate('MaterialStatus', { id }), show: true },
    { key: 'quantities', title: 'Quantities', body: 'BOQ quantity, changes and the quantity fixed', open: () => navigation.navigate('ProjectQuantities', { id }), show: true },
    { key: 'schedule', title: 'Plan', body: 'Steps of the work, done and late', open: () => navigation.navigate('ProjectMilestones', { id }), show: true },
    { key: 'cost', title: 'Cost List', body: 'Every cost of the project and where it came from', open: () => navigation.navigate('ProjectCostLedger', { id }), show: money },
    { key: 'profit', title: 'Planned Cost And Profit', body: 'Planned cost beside the real cost, item by item', open: () => navigation.navigate('ProjectFinance', { id }), show: money && (can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.REPORTS_VIEW)) },
    { key: 'closing', title: 'Close Project', body: 'Material, tools and papers to finish before closing', open: () => navigation.navigate('ProjectClosing', { id }), show: true },
    { key: 'activity', title: 'History', body: 'Who did what in this project and when', open: () => navigation.navigate('ProjectActivity', { id }), show: true },
  ];
  return (
    <AppScreen title="Reports" onBack={() => navigation.navigate('ProjectWorkspace', { id })} testID="project-reports-screen">
      <List items={reports.filter((r) => r.show).map((r) => ({ key: r.key, title: r.title, sub: r.body, onPress: r.open, right: <Button title="Open" variant="outline" onPress={r.open} testID={`report-${r.key}`} /> }))} />
    </AppScreen>
  );
}
