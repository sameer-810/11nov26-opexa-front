import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import { formatDate, formatNumber } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { Button } from '../../../shared/ui/Button';
import { Panel } from '../../../shared/ui/page';
import { b } from '../../inventory/blocks';
import { materialApi } from '../api/materialApi';
import type { Usage } from '../types';
import { IssueActions } from './IssueActions';

// Material given to the signed-in person that they have not accepted yet. A notification opens one of them (`usage`).
export function AwaitingMe({ projectId, usage, onChanged, onReturned }: { projectId: string; usage?: string; onChanged: () => void; onReturned: (id: string) => void }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Usage[]>([]);
  const [open, setOpen] = useState(usage ?? '');
  const load = useCallback(() => materialApi.usage(projectId)
    .then((all) => setRows(all.filter((u) => u.acceptance === 'pending' && !u.cancelledAt && u.recipientUserId === user?.id)))
    .catch(() => setRows([])), [projectId, user?.id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (usage) setOpen(usage); }, [usage]);
  return (
    <>
      {rows.length ? (
        <Panel title="Waiting For You To Accept" testID="awaiting-me">
          {rows.map((u) => (
            <Button key={u.id} title={`${formatDate(u.date)}: ${u.lines.map((l) => `${formatNumber(l.qty)} ${l.unit} ${l.description}`).join(', ')}`} variant="outline" onPress={() => setOpen(u.id)} testID={`awaiting-${u.id}`} />
          ))}
          <Text style={b.small}>It counts as used after you accept it.</Text>
        </Panel>
      ) : null}
      {open ? <IssueActions projectId={projectId} usageId={open} onClose={() => setOpen('')} onChanged={() => { void load(); onChanged(); }} onReturned={onReturned} /> : null}
    </>
  );
}
