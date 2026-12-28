import { useState } from 'react';
import type { ViewStyle } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import type { IconName } from '../../../shared/ui/Icon';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Dialog } from '../../../shared/ui/Dialog';
import { List } from '../../../shared/ui/page';
import { projectApi } from '../../project/api/projectApi';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import { errorText, Loading } from '../ui';

type Option = { id: string; title: string; sub?: string };
type Props = { title: string; ask: string; empty: string; load: () => Promise<Option[]>; onPick: (id: string) => void; variant?: 'primary' | 'outline'; icon?: IconName; style?: ViewStyle; testID: string };

// A button that first asks what the new record is for, in a small window.
export function PickFirst({ title, ask, empty, load, onPick, variant, icon, style, testID }: Props) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Option[] | null>(null);
  const [problem, setProblem] = useState('');
  const start = () => {
    setOpen(true); setOptions(null); setProblem('');
    load().then(setOptions).catch((e: unknown) => setProblem(errorText(e, 'Could not load')));
  };
  return (
    <>
      <Button title={title} variant={variant} icon={icon} style={style} onPress={start} testID={testID} />
      {open ? (
        <Dialog title={ask} onClose={() => setOpen(false)} testID={`${testID}-picker`}>
          {problem ? <ErrorBanner message={problem} /> : <Loading error="" onRetry={start} loaded={Boolean(options)} />}
          {options ? <List empty={empty} items={options.map((o) => ({ key: o.id, title: o.title, sub: o.sub, onPress: () => { setOpen(false); onPick(o.id); }, testID: `${testID}-pick-${o.id}` }))} /> : null}
        </Dialog>
      ) : null}
    </>
  );
}

// Approved material requests that still have something to buy.
export const requestsToBuy = (projectId?: string) => async (): Promise<Option[]> => (await requisitionApi.list({ projectId }))
  .filter((r) => r.status === 'open' && r.lines.some((l) => (l.toOrder ?? 0) > 0))
  .map((r) => ({ id: r.id, title: r.number, sub: [r.projectName, `${r.lines.filter((l) => (l.toOrder ?? 0) > 0).length} items to buy`].filter(Boolean).join(', ') }));
export const openProjects = async (): Promise<Option[]> => (await projectApi.list()).filter((p) => p.status !== 'closed').map((p) => ({ id: p.id, title: p.name, sub: p.clientName ?? undefined }));
