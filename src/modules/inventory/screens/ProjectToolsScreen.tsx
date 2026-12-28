import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radius, type } from '../../../shared/designSystem';
import { formatDate } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Dialog } from '../../../shared/ui/Dialog';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { RemindMe } from '../../reminder/RemindMe';
import { inventoryApi } from '../api/inventoryApi';
import type { Tool } from '../types';
import { useAction, useData } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectTools'>;

// The company's tools lying at one project. "Return" tells the main store the tool is coming; the store counts it in.
export function ProjectToolsScreen({ navigation, route }: Props) {
  const { projectId } = route.params;
  const wide = useWindowDimensions().width >= 900;
  const fetcher = useCallback(() => inventoryApi.projectTools(projectId), [projectId]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [done, setDone] = useState('');

  const tools = data?.tools ?? [];
  const coming = tools.filter((t) => t.holder?.returningAt).length;
  const ask = async () => {
    if (note.trim().length < 3) return setProblem('Write which tool you need.');
    if (await run('ask', () => inventoryApi.askForTool(projectId, note.trim()))) { setAsking(false); setNote(''); setDone('The main store got your message.'); }
    return undefined;
  };
  const sendBack = async (t: Tool) => { if (await run(t.id, () => inventoryApi.sendToolBack(projectId, t.id))) setDone(`The main store knows that ${t.name} is coming. It will count the tool when it reaches.`); };
  const askButton = <Button title="Ask For A Tool" onPress={() => { setProblem(''); setAsking(true); }} style={wide ? undefined : styles.flex} testID="tools-ask" />;

  return (
    <AppScreen title="Tools" onBack={() => navigation.navigate('ProjectWorkspace', { id: projectId })} testID="project-tools-screen"
      right={<><RemindMe about="tools of this project" projectId={projectId} />{wide ? askButton : null}</>} footer={wide ? undefined : askButton}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {problem && !asking ? <ErrorBanner message={problem} testID="tools-problem" /> : null}
      {done ? <Text style={styles.done} testID="tools-done">{done}</Text> : null}
      {data ? (
        <View style={styles.counts} testID="tools-counts">
          {([['Still At Site', tools.length - coming], ['On The Way Back', coming], ['Already Returned', data.returned.length]] as const).map(([label, n]) => (
            <View key={label} style={styles.count}><Text style={styles.small}>{label}</Text><Text style={styles.number}>{n}</Text></View>
          ))}
        </View>
      ) : null}
      {data && !tools.length ? <EmptyState title="No tools at this project" body="Press Ask For A Tool to tell the main store what you need." /> : null}
      {tools.length ? (
        <View style={styles.card}>
          {tools.map((t, i) => (
            <View key={t.id} style={[styles.row, i > 0 && styles.line]} testID={`project-tool-${t.code}`}>
              <View style={styles.main}><Text style={styles.name}>{t.name}</Text><Text style={styles.small}>{t.code}</Text></View>
              <View style={styles.main}><Text style={styles.text}>With {t.holder?.name}</Text><Text style={styles.small}>Since {formatDate(t.holder?.issuedAt ?? null)}</Text></View>
              {t.serviceDue ? <StatusChip label="Service Due" tone="warning" /> : null}
              {t.holder?.returningAt ? <StatusChip label="On The Way Back" tone="warning" testID={`tool-coming-${t.code}`} />
                : <Button title="Return" variant="outline" loading={busy === t.id} onPress={() => void sendBack(t)} testID={`tool-back-${t.code}`} />}
            </View>
          ))}
        </View>
      ) : null}
      {data?.returned.length ? (
        <View style={styles.card} testID="tools-returned">
          <Text style={[styles.name, styles.head]}>Already Returned</Text>
          {data.returned.map((r) => <View key={r.id} style={[styles.row, styles.line]}><Text style={[styles.text, styles.main]}>{r.name}, {r.code}</Text><Text style={styles.small}>{r.person}, {formatDate(r.date)}</Text></View>)}
        </View>
      ) : null}
      {asking ? (
        <Dialog title="Ask For A Tool" onClose={() => setAsking(false)} testID="tools-ask-dialog">
          <TextField label="Which Tool Do You Need" value={note} onChangeText={setNote} placeholder="Example: aluminium ladder, 8 ft, for 3 days" maxLength={300} testID="tools-ask-note" />
          {problem ? <ErrorBanner message={problem} testID="tools-ask-problem" /> : null}
          <Text style={styles.small}>Everyone who looks after the main store gets this message.</Text>
          <View style={styles.actions}><Button title="Cancel" variant="outline" onPress={() => setAsking(false)} /><Button title="Send" loading={busy === 'ask'} onPress={() => void ask()} testID="tools-ask-send" /></View>
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  count: { flexGrow: 1, flexBasis: 100, padding: 14, gap: 4 },
  number: { fontSize: 20, fontWeight: '700', color: colors.text },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  head: { padding: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 14 },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  main: { flexGrow: 1, flexBasis: 130, gap: 2 },
  name: { fontSize: type.body, fontWeight: '700', color: colors.text },
  text: { fontSize: type.body, color: colors.text },
  small: { fontSize: type.small, color: colors.textMuted },
  done: { fontSize: type.body, color: colors.success, fontWeight: '600' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
});
