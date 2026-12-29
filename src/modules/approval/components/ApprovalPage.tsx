import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { brandName } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Panel, useWide } from '../../../shared/ui/page';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { whenText } from '../../reminder/when';
import type { PendingApproval } from '../api/approvalApi';
import { useDecision } from '../useDecision';
import { rupees, typeName } from '../words';
import { ApprovalBody, DecisionButtons } from './ApprovalBody';
import { ApprovalReminder } from './ApprovalReminder';
import { HowItGoesUp } from './HowItGoesUp';

export const projectOf = (a: PendingApproval) => (a.projectName ? brandName(a.projectName) : a.projectCode || 'Office');
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

type Props = { id: string; onBack: () => void; onOpenMr: (id: string) => void; onOpenLp: (id: string) => void };

// One request on its own page: what is asked, line by line, and the decision. onBack also runs after the decision.
export function ApprovalPage({ id, onBack, onOpenMr, onOpenLp }: Props) {
  const phone = !useWide(600);
  const [goesUp, setGoesUp] = useState(false);
  const [changed, setChanged] = useState(false); // changed or decided by someone else meanwhile: only to read
  const x = useDecision({ id }, (problem) => (problem ? setChanged(true) : onBack()));
  const a = x.detail;
  const canDecide = Boolean(a && (a.canDecide ?? a.status === 'pending')) && !changed;
  const buttons = a && canDecide ? <DecisionButtons item={a} x={x} /> : null;
  const body = a ? <ApprovalBody item={a} x={x} canDecide={canDecide} phone={phone} onGoesUp={() => setGoesUp(true)} onOpenMr={onOpenMr} onOpenLp={onOpenLp} onForwarded={onBack} /> : null;

  if (a && goesUp) {
    return (
      <AppScreen title={a.transactionNumber} help="When someone asks, all levels above get a message and a mail. One of them approves." onBack={() => setGoesUp(false)} testID="approval-goes-up-screen" footer={buttons ?? undefined}>
        <HowItGoesUp detail={a} />
      </AppScreen>
    );
  }
  return (
    <AppScreen title={a?.transactionNumber ?? 'Approval'} help={canDecide ? (a?.details?.lines ? 'Approve each line, or all together' : 'Check it, then approve or reject') : 'What was asked and what was decided'} onBack={onBack}
      right={canDecide && a ? <ApprovalReminder item={a} /> : undefined} testID="approval-detail" footer={buttons ?? undefined}>
      {x.problem && !canDecide ? <ErrorBanner message={x.problem} testID="approval-problem" /> : null}
      {!a && !x.problem ? <Skeleton /> : null}
      {a ? (
        <>
          <Text style={styles.muted}>{[typeName(a.transactionType), a.requesterName, projectOf(a), a.submittedAt && lower(whenText(a.submittedAt)), a.amount == null ? '' : rupees(a.amount)].filter(Boolean).join(', ')}</Text>
          {phone ? <View style={styles.body}>{body}</View> : <Panel>{body}</Panel>}
        </>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  body: { gap: 12 },
});
