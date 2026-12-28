import { useCallback } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { SelectField } from '../../../shared/ui/SelectField';
import { projectApi } from '../../project/api/projectApi';
import { b } from '../blocks';
import { useData } from '../ui';

// Outside a project: ask which project first. Closed projects are not offered.
export function PickProject({ title, onClose, onPick, testID }: { title: string; onClose: () => void; onPick: (id: string) => void; testID: string }) {
  const { data, error } = useData(useCallback(async () => (await projectApi.list()).filter((p) => p.status !== 'closed'), []));
  return (
    <Dialog title={title} onClose={onClose} testID={`${testID}-picker`} footer={<Button title="Cancel" variant="outline" onPress={onClose} testID={`${testID}-cancel`} />}>
      {error ? <ErrorBanner message={error} /> : !data ? <ActivityIndicator /> : data.length
        ? <SelectField label="Project" value="" onChange={onPick} options={data.map((p) => ({ value: p.id, label: p.name, hint: p.clientName }))} placeholder="Choose the project" startOpen testID={`${testID}-project`} />
        : <Text style={b.text}>There is no open project.</Text>}
    </Dialog>
  );
}
