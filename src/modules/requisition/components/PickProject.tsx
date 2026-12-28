import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Dialog } from '../../../shared/ui/Dialog';
import { SelectField } from '../../../shared/ui/SelectField';
import { errText } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';

// Asked only outside a project: which project the new request is for. Closed projects are not offered.
export function PickProject({ title, onPick, onClose, testID }: { title: string; onPick: (projectId: string) => void; onClose: () => void; testID: string }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { projectApi.list().then((all) => setProjects(all.filter((p) => p.status !== 'closed'))).catch((e) => setError(errText(e))); }, []);
  return (
    <Dialog title={title} help="Choose the project first." onClose={onClose} testID={`${testID}-picker`}>
      {error ? <ErrorBanner message={error} testID={`${testID}-problem`} /> : null}
      {!projects && !error ? <ActivityIndicator /> : null}
      {projects?.length === 0 ? <ErrorBanner message="There is no open project." testID={`${testID}-problem`} /> : null}
      {projects?.length ? <SelectField label="Project" value="" onChange={onPick} options={projects.map((p) => ({ value: p.id, label: p.name, hint: p.clientName }))} startOpen testID={`${testID}-project`} /> : null}
    </Dialog>
  );
}
