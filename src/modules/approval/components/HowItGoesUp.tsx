import { StyleSheet, Text } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { Lines, Panel, Split, Steps } from '../../../shared/ui/page';
import { levelsOf, Tree } from '../../project/components/PeopleTree';
import { whenText } from '../../reminder/when';
import type { ApprovalDetail } from '../api/approvalApi';
import { roleName } from './ApprovalHistory';

// Where a request stands: by role, who asked, who above was told, and the steps until the material moves.
export function HowItGoesUp({ detail }: { detail: ApprovalDetail }) {
  const levels = levelsOf(detail.roles ?? []);
  const askedAt = levels.findIndex((l) => l.some((r) => r.asked));
  const when = whenText(detail.submittedAt);
  const short = when.replace(/^Today, /, '');
  const waiting = detail.status === 'pending';
  const approved = detail.status === 'approved';
  const material = detail.transactionType === 'requisition';
  const last = [...detail.history].reverse().find((h) => ['approved', 'rejected', 'sent_back'].includes(h.action));
  return (
    <Split width={330}
      main={(
        <Panel testID="goes-up">
          <Tree rows={levels.map((l, i) => l.map((r) => ({
            key: r.role, name: roleName(r.role),
            sub: r.asked ? `Asked, ${when.charAt(0).toLowerCase()}${when.slice(1)}` : r.told ? 'Mail and message sent' : undefined,
            look: r.asked ? 'ring' as const : r.told ? 'told' as const : i > askedAt ? 'soft' as const : 'plain' as const,
          })))} />
          <Text style={styles.text}>The first person above with permission approves for all. The others then see it as approved.</Text>
        </Panel>
      )}
      side={(
        <Panel title="Approval Status">
          <Steps items={[
            { state: 'done', label: 'Asked', right: short },
            { state: 'done', label: 'All Levels Above Told', right: short },
            waiting ? { state: 'now', label: 'Waiting For Approval', right: 'Now' } : { state: 'done', label: 'Checked', right: last ? whenText(last.createdAt) : '' },
            { state: waiting ? 'later' : 'done', label: waiting || approved ? 'Approved' : detail.status === 'rejected' ? 'Rejected' : 'Sent Back', sub: waiting ? 'Everyone gets a message' : undefined },
            ...(material && (waiting || approved) ? [{ state: approved ? 'now' as const : 'later' as const, label: 'Buy Or Send' }] : []),
          ]} />
          {detail.details?.lines?.length ? <Lines items={detail.details.lines.map((l) => ({ label: l.description, value: `${formatNumber(l.qtyRequested)} ${l.unit}` }))} /> : null}
        </Panel>
      )} />
  );
}
const styles = StyleSheet.create({ text: { fontSize: 15, lineHeight: 22, color: colors.text } });
