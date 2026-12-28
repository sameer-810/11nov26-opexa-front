import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { SelectField } from '../../../shared/ui/SelectField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { useWide } from '../../../shared/ui/page';
import { brandName } from '../../../shared/format';
import { errText } from '../../inventory/ui';
import { projectApi } from '../api/projectApi';
import type { Project } from '../types';

type Props = {
  title: string;
  testID: string;
  // Opened from inside a project: that project is used and not asked again.
  projectId?: string | null;
  onGo: (t: { project: Project }) => void;
};

// A "Create" button of All Projects: asks which project it is for, then opens the form. Closed projects are not offered.
export function CreateNew({ title, testID, projectId, onGo }: Props) {
  const phone = !useWide(600);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const go = (all: Project[], id: string) => {
    const project = all.find((p) => p.id === id);
    if (!project) return;
    setProjects(null);
    onGo({ project });
  };
  const start = async () => {
    setProblem(''); setBusy(true);
    try {
      const open = (await projectApi.list()).filter((p) => p.status !== 'closed');
      const only = projectId ?? (open.length === 1 ? open[0].id : '');
      if (only) go(open, only);
      else if (open.length) setProjects(open);
      else setProblem('There is no open project.');
    } catch (e) { setProblem(errText(e)); } finally { setBusy(false); }
  };

  return (
    <View style={phone ? styles.fill : undefined}>
      <Button title={title} icon="plus" onPress={() => void start()} loading={busy} testID={testID} />
      {problem ? <ErrorBanner message={problem} testID={`${testID}-problem`} /> : null}
      {projects ? (
        <Dialog title={title} help="Choose the project it is for." onClose={() => setProjects(null)} testID={`${testID}-picker`} footer={<Button title="Cancel" variant="outline" onPress={() => setProjects(null)} testID={`${testID}-cancel`} />}>
          <SelectField label="Project" value="" onChange={(id) => go(projects, id)} options={projects.map((p) => ({ value: p.id, label: brandName(p.name), hint: brandName(p.clientName) }))} startOpen testID={`${testID}-project`} />
        </Dialog>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
