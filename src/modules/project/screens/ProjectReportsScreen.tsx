import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canSeeCosting, PERMS } from '../../../shared/permissions';
import { glass, spacing } from '../../../shared/designSystem';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { GlassCard } from '../../../shared/ui/Glass';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectReports'>;
type Report = { key: string; title: string; body: string; open: () => void; show: boolean };

// The reports this project already has, in one place. Each opens its own page, where Excel and print live;
// the server decides what each person may see or download.
export function ProjectReportsScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const money = canSeeCosting(user);
  const reports: Report[] = [
    { key: 'material', title: 'Material status', body: 'Per BOQ line: requested, ordered, in transit, received, installed and at site.', open: () => navigation.navigate('MaterialStatus', { id }), show: true },
    { key: 'quantities', title: 'Quantities', body: 'BOQ quantity against variation and execution quantities.', open: () => navigation.navigate('ProjectQuantities', { id }), show: true },
    { key: 'closing', title: 'Closing check', body: 'Stock, tools and material in custody that must be cleared before the project closes.', open: () => navigation.navigate('ProjectClosing', { id }), show: true },
    { key: 'activity', title: 'Activity history', body: 'Who did what on this project, with Excel export.', open: () => navigation.navigate('ProjectActivity', { id }), show: true },
    { key: 'schedule', title: 'Schedule milestones', body: 'Review project milestones and progress.', open: () => navigation.navigate('ProjectMilestones', { id }), show: true },
    { key: 'cost', title: 'Cost statement', body: 'Every cost row of the project with its source, Excel and print.', open: () => navigation.navigate('ProjectCostLedger', { id }), show: money },
    { key: 'profit', title: 'Estimate and profit', body: 'Estimated against actual cost, BOQ-wise profitability.', open: () => navigation.navigate('ProjectFinance', { id }), show: money && (can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.REPORTS_VIEW)) },
  ];
  return (
    <AppScreen title="Project reports" testID="project-reports-screen" crumbs={[{ label: 'Projects', onPress: () => navigation.navigate('Projects') }, { label: 'Project', onPress: () => navigation.navigate('ProjectWorkspace', { id }) }, { label: 'Reports' }]}>
      <View style={styles.list}>
        {reports.filter((r) => r.show).map((r) => (
          <GlassCard key={r.key} style={styles.card}>
            <View style={styles.text}><Text style={styles.title}>{r.title}</Text><Text style={styles.body}>{r.body}</Text></View>
            <Button title="Open" variant="outline" onPress={r.open} testID={`report-${r.key}`} />
          </GlassCard>
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: glass.ink },
  body: { fontSize: 13, color: glass.inkMuted, marginTop: 2 },
});
