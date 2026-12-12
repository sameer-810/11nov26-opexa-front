import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { projectApi } from '../../project/api/projectApi';
import type { Project, ProjectSite } from '../../project/types';
import { errText, s } from '../../inventory/ui';

type Props = { onContinue: (pick: { projectId: string; siteId: string }) => void; onCancel: () => void };

// "+ Create project voucher": 1 project, 2 one of its open sites, 3 the project's details, then the voucher form.
export function ProjectVoucherStart({ onContinue, onCancel }: Props) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectId, setProjectId] = useState('');
  const [sites, setSites] = useState<ProjectSite[] | null>(null);
  const [siteId, setSiteId] = useState('');
  const [problem, setProblem] = useState('');
  useEffect(() => { projectApi.list().then((l) => setProjects(l.filter((p) => p.status !== 'closed'))).catch((e: unknown) => setProblem(errText(e))); }, []);
  useEffect(() => {
    setSites(null); setSiteId('');
    if (!projectId) return;
    projectApi.sites(projectId).then((l) => {
      const open = l.filter((x) => x.isActive);
      setSites(open);
      setSiteId((open.find((x) => x.isMain) ?? open[0])?.id ?? '');
    }).catch((e: unknown) => setProblem(errText(e)));
  }, [projectId]);
  const project = projects?.find((p) => p.id === projectId);
  const site = sites?.find((x) => x.id === siteId);

  return (
    <View style={s.form} testID="pv-start">
      <Text style={s.title}>Create project voucher</Text>
      {problem ? <ErrorBanner message={problem} /> : null}
      {!projects ? <ActivityIndicator /> : null}
      {projects && !projects.length ? <Text style={s.muted}>No open projects.</Text> : null}
      {projects?.length ? <ChoiceChips label="1. Project" value={projectId} onChange={setProjectId} options={projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} testID="pv-project" /> : null}
      {projectId && !sites ? <ActivityIndicator /> : null}
      {sites?.length ? <ChoiceChips label="2. Site" value={siteId} onChange={setSiteId} options={sites.map((x) => ({ value: x.id, label: x.name }))} testID="pv-site" /> : null}
      {sites && !sites.length ? <Text style={s.muted}>This project has no open site.</Text> : null}
      {project && site ? (
        <View style={s.card} testID="pv-details">
          <Text style={s.number}>{project.code} · {project.name}</Text>
          <Text style={s.muted}>Client: {project.clientName}</Text>
          <Text style={s.muted}>Site: {site.name}{site.code ? ` (${site.code})` : ''}</Text>
          <Text style={s.muted}>Address: {site.address || project.siteAddress || '—'}</Text>
          {project.clientPoNumber ? <Text style={s.muted}>Client PO: {project.clientPoNumber}</Text> : null}
          {project.projectManager?.name ? <Text style={s.muted}>Project manager: {project.projectManager.name}</Text> : null}
        </View>
      ) : null}
      <View style={s.row}>
        <Button title="Continue to voucher" onPress={() => onContinue({ projectId, siteId })} disabled={!project || !site} testID="pv-continue" />
        <Button title="Cancel" variant="ghost" onPress={onCancel} testID="pv-cancel" />
      </View>
    </View>
  );
}
