import { useCallback, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatDate } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Panel } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { useAction, useData } from '../../inventory/ui';
import { projectApi } from '../api/projectApi';

type Props = { projectId: string; manage: boolean; closed: boolean; onChanged: () => void };

// The project's site engineer (managers can change it) and who it was before.
export function SitePanel({ projectId, manage, closed, onChanged }: Props) {
  const fetcher = useCallback(() => Promise.all([projectApi.engineer(projectId), manage ? projectApi.siteEngineers(projectId) : Promise.resolve([])]), [projectId, manage]);
  const { data, error, reload } = useData(fetcher);
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const { busy, problem, run } = useAction(() => { setPick(null); setNote(''); void reload(); onChanged(); });
  if (error) return <ErrorBanner message={error} testID="site-panel-error" />;
  if (!data) return null;
  const [detail, engineers] = data;
  const changed = pick && pick !== detail.engineer?.id;

  return (
    <Panel title="Site Engineer" testID="site-panel">
      <Text style={styles.name} testID="site-engineer">{detail.engineer ? detail.engineer.name : 'Not chosen yet'}</Text>
      {manage && !closed ? (
        <>
          {engineers.length ? (
            <SelectField label={detail.engineer ? 'Change Engineer' : 'Choose Engineer'} value={pick ?? detail.engineer?.id ?? ''} onChange={setPick} options={engineers.map((e) => ({ value: e.id, label: e.name }))} testID="site-engineer-pick" />
          ) : <Text style={styles.small}>First add an engineer in People.</Text>}
          {changed ? (
            <>
              <TextField label="Note" value={note} onChangeText={setNote} maxLength={300} placeholder="Optional" testID="site-engineer-note" />
              <Button title="Save Engineer" onPress={() => run('set', () => projectApi.setEngineer(projectId, { userId: pick, note: note.trim() || undefined }))} loading={busy === 'set'} testID="site-engineer-save" />
            </>
          ) : null}
          {problem ? <ErrorBanner message={problem} testID="site-engineer-problem" /> : null}
        </>
      ) : null}
      {detail.engineerHistory.map((h, i) => (
        <Text key={`${h.userId}-${h.from}`} style={styles.small} testID={`site-history-${i}`}>
          {h.name}, {formatDate(h.from)} to {h.to ? formatDate(h.to) : 'now'}, chosen by {h.assignedBy}{h.note ? `. ${h.note}` : ''}
        </Text>
      ))}
    </Panel>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  small: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
});
