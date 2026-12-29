// What an addendum BOQ has beside its sheet: discount and tax totals, comments and its change history.
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, spacing } from '../../../shared/designSystem';
import { formatDateTime, formatMoney } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { Panel } from '../../../shared/ui/page';
import { projectFinanceApi, type BoqHeaderDetail, type BoqHistory } from '../../projectFinance/projectFinanceApi';
import { Strip } from './BoqFrame';

// stamp: changes whenever the BOQ was read again, so the totals follow the sheet.
export function BoqAddendumExtras({ projectId, boqId, stamp }: { projectId: string; boqId: string; stamp: unknown }) {
  const [d, setD] = useState<BoqHeaderDetail | null>(null);
  const [history, setHistory] = useState<BoqHistory | null>(null);
  const [comment, setComment] = useState('');
  const [problem, setProblem] = useState('');
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setProblem('');
    try { await fn(); } catch (e) { setProblem(e instanceof ApiError ? e.message : 'That did not work'); }
  }, []);
  useEffect(() => { void run(async () => setD(await projectFinanceApi.boq(projectId, boqId))); }, [projectId, boqId, stamp, run]);

  return (
    <View style={styles.wrap}>
      {problem ? <ErrorBanner message={problem} testID="boq-addendum-error" /> : null}
      {d?.finalValue !== undefined ? (
        <Strip testID="boq-detail-totals" items={[
          { label: 'Subtotal', value: formatMoney(d.subtotal ?? 0) }, { label: `Discount ${d.discountPct}%`, value: formatMoney(d.discount ?? 0) },
          { label: `Tax ${d.taxPct}%`, value: formatMoney(d.tax ?? 0) }, { label: 'Final Total', value: formatMoney(d.finalValue) },
        ]} />
      ) : null}
      {d && d.status !== 'approved' ? <Text style={styles.muted}>This BOQ is not part of the contract value until it is approved.</Text> : null}
      <Panel title="Comments And History" right={<Button title={history ? 'Hide History' : 'History'} variant="outline" onPress={() => run(async () => setHistory(history ? null : await projectFinanceApi.boqHistory(projectId, boqId)))} testID="boq-detail-history" />}>
        {history ? (
          <View style={styles.list} testID="boq-history">
            {history.revisions.map((r) => <Text key={r.id} style={styles.muted}>Change {r.revisionNo} ({r.status.replace('_', ' ')}): {r.reason}</Text>)}
            {history.audit.map((a, n) => <Text key={n} style={styles.muted}>{formatDateTime(a.at)}, {a.action.replace('_', ' ')}{a.by ? ` by ${a.by}` : ''}{a.remarks ? `: ${a.remarks}` : ''}</Text>)}
          </View>
        ) : null}
        {d?.comments.map((c) => <Text key={c.id} style={styles.muted}>{c.by}: {c.text}</Text>)}
        <TextField label="Comment" value={comment} onChangeText={setComment} testID="boq-comment-text" />
        <View style={styles.row}><Button title="Add Comment" variant="outline" disabled={!comment.trim()} onPress={() => run(async () => { setD(await projectFinanceApi.commentBoq(projectId, boqId, comment.trim())); setComment(''); })} testID="boq-comment-add" /></View>
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  muted: { fontSize: 13, color: colors.textMuted },
});
