import { StyleSheet, Text, View } from 'react-native';
import { spacing } from '../../../shared/designSystem';
import { ChoiceCard, Notice, StepHeader } from '../../../shared/ui/simple';
import type { Project, ProjectSite } from '../../project/types';

type Props = {
  projects: Project[];
  projectId: string;
  onProject: (id: string) => void;
  sites: ProjectSite[];
  siteId: string;
  onSite: (id: string) => void;
};

// Step 1: which project, and which of its sites (the delivery location). Nothing else.
export function StepProject({ projects, projectId, onProject, sites, siteId, onSite }: Props) {
  return (
    <View style={styles.gap} testID="simple-step-project">
      <StepHeader step={1} of={4} title="Request Materials" hint="Select the project where you need materials." />
      {projects.length === 0 ? (
        <Notice tone="wait" testID="simple-no-projects">You are not added to any project yet. Ask your manager to add you to the project.</Notice>
      ) : null}
      <View style={styles.list} accessibilityRole="radiogroup">
        {projects.map((p) => (
          <ChoiceCard key={p.id} title={p.name} detail={`Project code: ${p.code}`} icon="folder" selected={p.id === projectId} onPress={() => onProject(p.id)} testID={`simple-project-${p.code}`} />
        ))}
      </View>
      {projectId && sites.length > 1 ? (
        <View style={styles.gap}>
          <Text style={styles.label}>Where should the material be delivered?</Text>
          <View style={styles.list} accessibilityRole="radiogroup">
            {sites.map((x) => (
              <ChoiceCard key={x.id} title={x.name} detail={x.address || undefined} icon="pin" selected={x.id === siteId} onPress={() => onSite(x.id)} testID={`simple-site-${x.code}`} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  list: { gap: spacing.sm },
  label: { fontSize: 18, fontWeight: '700' },
});
