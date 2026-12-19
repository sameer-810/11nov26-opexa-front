import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { errText, s } from '../../inventory/ui';

type Props = { onContinue: (pick: { projectId: string }) => void; onCancel: () => void };

// "+ Create project voucher": 1 project, 2 the project's details, then the voucher form.
export function ProjectVoucherStart({ onContinue, onCancel }: Props) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectId, setProjectId] = useState('');
  const [problem, setProblem] = useState('');
  useEffect(() => { projectApi.list().then((l) => setProjects(l.filter((p) => p.status !== 'closed'))).catch((e: unknown) => setProblem(errText(e))); }, []);
  const project = projects?.find((p) => p.id === projectId);

  return (
    <View style={s.form} testID="pv-start">
      <Text style={s.title}>Create project voucher</Text>
      {problem ? <ErrorBanner message={problem} /> : null}
      {!projects ? <ActivityIndicator /> : null}
      {projects && !projects.length ? <Text style={s.muted}>No open projects.</Text> : null}
      {projects?.length ? <ChoiceChips label="1. Project" value={projectId} onChange={setProjectId} options={projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} testID="pv-project" /> : null}
      {project ? (
        <View style={s.card} testID="pv-details">
          <Text style={s.number}>{project.code} · {project.name}</Text>
          <Text style={s.muted}>Client: {project.clientName}</Text>
          <Text style={s.muted}>Site address: {project.siteAddress || '—'}</Text>
          {project.clientPoNumber ? <Text style={s.muted}>Client PO: {project.clientPoNumber}</Text> : null}
          {project.projectManager?.name ? <Text style={s.muted}>Project manager: {project.projectManager.name}</Text> : null}
        </View>
      ) : null}
      <View style={s.row}>
        <Button title="Continue to voucher" onPress={() => onContinue({ projectId })} disabled={!project} testID="pv-continue" />
        <Button title="Cancel" variant="ghost" onPress={onCancel} testID="pv-cancel" />
      </View>
    </View>
  );
}
