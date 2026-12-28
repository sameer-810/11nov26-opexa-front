import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { SelectField } from '../../../shared/ui/SelectField';
import { b } from '../../inventory/blocks';
import { errText, useData } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';
import { requisitionApi } from '../../requisition/api/requisitionApi';

type Props = { title: string; projectId?: string; onClose: () => void; onPick: (requisitionId: string) => void };

// A challan is written against an approved material request: choose the project (when it is not known) and the request.
export function PickRequest({ title, projectId, onClose, onPick }: Props) {
  const [project, setProject] = useState(projectId ?? '');
  const [requests, setRequests] = useState<{ value: string; label: string }[] | null>(null);
  const [problem, setProblem] = useState('');
  const { data: projects, error } = useData(useCallback(async () => (projectId ? [] : (await projectApi.list()).filter((p) => p.status !== 'closed')), [projectId]));
  useEffect(() => {
    if (!project) return;
    requisitionApi.list({ projectId: project }).then((rs) => setRequests(rs.filter((r) => r.status === 'open').map((r) => ({ value: r.id, label: r.number ?? r.id })))).catch((e) => setProblem(errText(e)));
  }, [project]);
  return (
    <Dialog title={title} help="A challan is written against an approved material request." onClose={onClose} testID="challan-picker" footer={<Button title="Cancel" variant="outline" onPress={onClose} testID="challan-picker-cancel" />}>
      {projectId ? null : <SelectField label="Project" value={project} onChange={(v) => { setRequests(null); setProject(v); }} options={(projects ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.clientName }))} placeholder="Choose the project" testID="challan-picker-project" />}
      {project && !requests && !problem ? <ActivityIndicator /> : null}
      {requests?.length ? <SelectField label="Material Request" value="" onChange={onPick} options={requests} placeholder="Choose the request" startOpen testID="challan-picker-request" /> : null}
      {requests && !requests.length ? <Text style={b.text} testID="challan-picker-none">This project has no approved material request yet. Make one and get it approved first.</Text> : null}
      {problem || error ? <ErrorBanner message={problem || error} /> : null}
    </Dialog>
  );
}
