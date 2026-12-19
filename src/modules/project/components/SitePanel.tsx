import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { formatDate } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { s, useAction, useData } from '../../inventory/ui';
import { projectApi } from '../api/projectApi';

type Props = { projectId: string; manage: boolean; closed: boolean; onChanged: () => void };

// The project's primary site engineer (managers can change it) and who held it before.
export function SitePanel({ projectId, manage, closed, onChanged }: Props) {
  const fetcher = useCallback(() => Promise.all([projectApi.engineer(projectId), manage ? projectApi.siteEngineers(projectId) : Promise.resolve([])]), [projectId, manage]);
  const { data, error, reload } = useData(fetcher);
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const { busy, problem, run } = useAction(() => { setPick(null); setNote(''); void reload(); onChanged(); });
  if (error) return <ErrorBanner message={error} testID="site-panel-error" />;
  if (!data) return null;
  const [detail, engineers] = data;
  const chosen = pick ?? detail.engineer?.id ?? '';

  return (
    <View style={[s.form, { marginTop: 8 }]} testID="site-panel">
      <Text style={s.title}>Site engineer</Text>
      <Text style={s.muted} testID="site-engineer">{detail.engineer ? detail.engineer.name : 'No site engineer yet'}</Text>
      {manage && !closed ? (
        <>
          {engineers.length ? (
            <ChoiceChips label="Primary site engineer" value={chosen} onChange={setPick} options={engineers.map((e) => ({ value: e.id, label: e.name }))} testID="site-engineer-pick" />
          ) : <Text style={s.muted}>Add a team member with the Project Engineer role first.</Text>}
          {pick && pick !== detail.engineer?.id ? (
            <>
              <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={300} testID="site-engineer-note" />
              <Button title={detail.engineer ? 'Reassign site engineer' : 'Assign site engineer'} onPress={() => run('set', () => projectApi.setEngineer(projectId, { userId: pick, note: note.trim() || undefined }))} loading={busy === 'set'} style={s.self} testID="site-engineer-save" />
            </>
          ) : null}
          {problem ? <ErrorBanner message={problem} testID="site-engineer-problem" /> : null}
        </>
      ) : null}

      {detail.engineerHistory.length ? (
        <>
          <Text style={[s.title, { marginTop: 8 }]}>Engineer history</Text>
          {detail.engineerHistory.map((h, i) => (
            <Text key={`${h.userId}-${h.from}`} style={s.muted} testID={`site-history-${i}`}>
              {h.name} · {formatDate(h.from)} – {h.to ? formatDate(h.to) : 'now'} · by {h.assignedBy}{h.note ? ` · ${h.note}` : ''}
            </Text>
          ))}
        </>
      ) : null}
    </View>
  );
}
