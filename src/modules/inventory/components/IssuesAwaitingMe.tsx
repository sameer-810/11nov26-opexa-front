import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { formatDate, formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../api/inventoryApi';
import { s, useAction, useData } from '../ui';

// D2: material the store issued to me, waiting for me to accept it (it is then with me) or reject it with a reason.
// Shows nothing when there is none.
export function IssuesAwaitingMe() {
  const fetcher = useCallback(() => inventoryApi.issues({ mine: 'true', status: 'pending_acceptance' }), []);
  const { data, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => void reload());
  const [rejecting, setRejecting] = useState('');
  const [reason, setReason] = useState('');
  if (!data?.length) return null;
  return (
    <View style={s.form} testID="issues-awaiting-me">
      <Text style={s.title}>Material issued to you ({data.length})</Text>
      {problem ? <ErrorBanner message={problem} /> : null}
      {data.map((i) => (
        <View key={i.id} style={s.card} testID={`my-issue-${i.number}`}>
          <Text style={s.number}>{i.number} · {formatDate(i.createdAt)}</Text>
          {i.purpose ? <Text style={s.muted}>{i.purpose}</Text> : null}
          {i.lines.map((l) => <Text key={l.id} style={s.muted}>{l.name}: {formatNumber(l.qty)} {l.unit}</Text>)}
          {rejecting === i.id ? (
            <>
              <TextField label="Why reject?" value={reason} onChangeText={setReason} testID={`my-issue-reason-${i.number}`} />
              <View style={s.row}>
                <Button title="Reject" onPress={() => run(`r-${i.id}`, async () => { await inventoryApi.rejectIssue(i.id, reason.trim()); setRejecting(''); setReason(''); })} loading={busy === `r-${i.id}`} testID={`my-issue-reject-confirm-${i.number}`} />
                <Button title="Back" variant="ghost" onPress={() => setRejecting('')} />
              </View>
            </>
          ) : (
            <View style={s.row}>
              <Button title="Accept" onPress={() => run(`a-${i.id}`, () => inventoryApi.acceptIssue(i.id))} loading={busy === `a-${i.id}`} testID={`my-issue-accept-${i.number}`} />
              <Button title="Reject" variant="outline" onPress={() => setRejecting(i.id)} testID={`my-issue-reject-${i.number}`} />
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
