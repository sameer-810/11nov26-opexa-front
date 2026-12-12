import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { SelectField } from '../../../shared/ui/SelectField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { errText, s } from '../../inventory/ui';
import { projectApi } from '../api/projectApi';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import type { Project } from '../types';

type Option = { value: string; label: string };
export type CreateTarget = { project: Project; requisitionId?: string };
type Props = {
  title: string;
  testID: string;
  // Opened from inside a project: that project is used and not asked again.
  projectId?: string | null;
  // POs and challans start from an approved material request of the project.
  pickRequest?: boolean;
  onGo: (t: CreateTarget) => void;
};

// "+ Create ..." on a management page: asks only for what the existing create flow needs (the project, and for a
// PO or challan the approved material request), then opens that flow with it. Closed projects are not offered.
export function CreateNew({ title, testID, projectId, pickRequest, onGo }: Props) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [requests, setRequests] = useState<Option[] | null>(null);
  const [pick, setPick] = useState({ project: '', request: '' });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const choose = async (all: Project[], id: string) => {
    const project = all.find((p) => p.id === id);
    if (!project) return;
    setPick({ project: id, request: '' });
    if (!pickRequest) return onGo({ project });
    setRequests(null);
    try {
      const rs = await requisitionApi.list({ projectId: id });
      const open = rs.filter((r) => r.status === 'open').map((r) => ({ value: r.id, label: r.number ?? r.id }));
      setRequests(open);
      if (open.length === 1) onGo({ project, requisitionId: open[0].value });
    } catch (e) { setProblem(errText(e)); }
  };
  const start = async () => {
    setProblem(''); setBusy(true);
    try {
      const all = (await projectApi.list()).filter((p) => p.status !== 'closed');
      setProjects(all);
      const only = projectId ?? (all.length === 1 ? all[0].id : '');
      if (only) await choose(all, only);
      else if (!all.length) setProblem('There is no open project to create this for.');
    } catch (e) { setProblem(errText(e)); } finally { setBusy(false); }
  };
  const close = () => { setProjects(null); setRequests(null); setPick({ project: '', request: '' }); setProblem(''); };
  const project = projects?.find((p) => p.id === pick.project);
  const asking = projects && (!pick.project || (pickRequest && requests && requests.length !== 1));

  return (
    <View style={s.list}>
      <Button title={title} onPress={() => void start()} loading={busy} testID={testID} style={s.self} />
      {problem ? <ErrorBanner message={problem} testID={`${testID}-problem`} /> : null}
      {asking ? (
        <View style={s.form} testID={`${testID}-picker`}>
          {projectId ? null : <SelectField label="Select project" value={pick.project} onChange={(v) => void choose(projects, v)} options={projects.map((p) => ({ value: p.id, label: `${p.code} ${p.name}`, hint: p.clientName }))} startOpen testID={`${testID}-project`} />}
          {pickRequest && pick.project && requests ? (
            requests.length ? (
              <ChoiceChips label="Approved material request" value={pick.request} onChange={(v) => setPick((x) => ({ ...x, request: v }))} options={requests} testID={`${testID}-request`} />
            ) : <Text style={s.muted} testID={`${testID}-no-request`}>{project?.code} has no approved material request yet. Raise one and get it approved first.</Text>
          ) : null}
          <View style={s.row}>
            {pickRequest && project && pick.request ? <Button title="Continue" onPress={() => onGo({ project, requisitionId: pick.request })} testID={`${testID}-go`} /> : null}
            <Button title="Cancel" variant="ghost" onPress={close} testID={`${testID}-cancel`} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
