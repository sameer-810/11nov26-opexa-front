import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { ErrorBanner } from '../../shared/ui/Banner';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { s, useAction } from '../inventory/ui';
import { CostEntryForm } from './CostEntryForm';
import { ledgerApi, type LedgerRow } from './costingApi';
import { useIsOwner } from '../../shared/useIsOwner';

const STATE = { draft: ['Draft', 'neutral'], submitted: ['Waiting For Approval', 'warning'], approved: ['Approved', 'success'], void: ['Removed', 'danger'] } as const;
export const CostState = ({ row }: { row: LedgerRow }) => {
  const [label, tone] = row.source === 'manual' ? STATE[row.status as keyof typeof STATE] ?? [row.status, 'neutral'] : ['Counted', 'success'] as const;
  return <StatusChip label={label} tone={tone} />;
};

// The windows of the cost lines typed by hand: add or change one, and open one to send, approve or remove it.
// Used by the project costing tab and the cost statement, so both work the same way.
export function useCostRows(projectId: string, mayEdit: boolean, reload: () => void, prefix: string) {
  const owner = useIsOwner();
  const [editing, setEditing] = useState<string | null>(null); // 'new' or an entry id
  const [opened, setOpened] = useState<LedgerRow | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const close = () => { setOpened(null); setReason(null); };
  const { busy, problem, run, setProblem } = useAction(() => { reload(); close(); });
  const e = opened?.entryId ?? '';
  // The owner's one Approve: a draft is sent first, and approved only if sending did not already approve it.
  const approve = async (entryId: string, status: string) => {
    if (owner && status === 'draft' && (await ledgerApi.submit(projectId, entryId))?.status === 'approved') return;
    await ledgerApi.approve(projectId, entryId);
  };
  const actions = (r: LedgerRow) => (r.source === 'manual' && r.entryId && mayEdit ? (
    <View style={s.row}>
      {r.status !== 'approved' && r.status !== 'void' ? <Button title="Approve" onPress={() => void run(`approve:${r.entryId}`, () => approve(r.entryId!, r.status))} loading={busy === `approve:${r.entryId}`} variant="outline" testID={`${prefix}-approve-${r.entryId}`} /> : null}
      <Button title="Open" variant="outline" onPress={() => { setProblem(''); setOpened(r); }} testID={`${prefix}-edit-${r.entryId}`} />
    </View>
  ) : null);
  const windows = (
    <>
      {problem && !opened ? <ErrorBanner message={problem} /> : null}
      {editing ? <CostEntryForm projectId={projectId} entryId={editing === 'new' ? null : editing} onDone={() => { setEditing(null); reload(); }} onCancel={() => setEditing(null)} /> : null}
      {opened ? (
        <Dialog title={opened.description} help={reason === null ? 'A cost line typed by hand. It counts after it is approved.' : 'It is no longer counted. The record and the reason stay in the history.'} onClose={close}
          footer={reason === null ? (
            <>
              {opened.status !== 'void' ? <Button title="Remove" variant="outline" onPress={() => setReason('')} testID={`${prefix}-void-${e}`} /> : null}
              <Button title={opened.status === 'approved' ? 'See Files' : 'Change'} variant="outline" onPress={() => { close(); setEditing(e); }} testID={`${prefix}-change-${e}`} />
              {opened.status === 'draft' ? <Button title={owner ? 'Approve' : 'Send For Approval'} onPress={() => void run('submit', () => (owner ? approve(e, opened.status) : ledgerApi.submit(projectId, e)))} loading={busy === 'submit'} testID={`${prefix}-submit-${e}`} /> : null}
            </>
          ) : (
            <>
              <Button title="Cancel" variant="outline" onPress={() => setReason(null)} />
              <Button title="Remove" onPress={() => { if (reason.trim().length < 3) return setProblem('Write the reason'); void run('void', () => ledgerApi.void(projectId, e, reason.trim())); }} loading={busy === 'void'} testID={`${prefix}-void-confirm`} />
            </>
          )}>
          {reason === null ? <View style={s.row}><CostState row={opened} /></View> : <TextField label="Reason" value={reason} onChangeText={setReason} testID={`${prefix}-void-reason`} />}
          {problem ? <ErrorBanner message={problem} /> : null}
        </Dialog>
      ) : null}
    </>
  );
  const open = (r: LedgerRow) => { if (r.source === 'manual' && r.entryId && mayEdit) { setProblem(''); setOpened(r); } };
  return { actions, windows, open, add: () => setEditing('new') };
}
