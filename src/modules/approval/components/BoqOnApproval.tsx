import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { projectApi } from '../../project/api/projectApi';
import { BoqGroupedTable } from '../../project/components/BoqGroupedTable';
import { toSheetLine } from '../../project/components/boqSheetRows';
import type { BoqView } from '../../project/types';
import type { ApprovalDetail } from '../api/approvalApi';

type Details = NonNullable<ApprovalDetail['details']>;

// Which stage of the BOQ is being approved, in the words of the BOQ page.
function stage(d: Details) {
  const which = d.boqNumber ? `addendum ${d.boqNumber}` : 'the BOQ';
  if (d.kind === 'boq_baseline') return d.boqNumber ? `Tendering: ${which}` : 'Tendering: the tender BOQ';
  if (d.kind === 'additional_work') return 'Variation: new work that was not in the tender';
  return `Variation: a change to ${which}`;
}

export const isBoqApproval = (kind?: string) => ['boq_baseline', 'boq_revision', 'additional_work', 'boq_variation'].includes(kind ?? '');

// Says whether it is the tender or a variation and shows the whole BOQ, so it can be read where it is approved.
export function BoqOnApproval({ projectId, d }: { projectId: string; d: Details }) {
  const [view, setView] = useState<BoqView | null>(null);
  const [failed, setFailed] = useState(false);
  const boqId = d.boqId ?? undefined;
  useEffect(() => {
    projectApi.boqView(projectId, boqId).then(setView).catch(() => setFailed(true));
  }, [projectId, boqId]);
  return (
    <View style={styles.gap} testID="approval-boq">
      <Text style={styles.stage} testID="approval-boq-stage">{stage(d)}</Text>
      {failed ? <ErrorBanner message="The BOQ could not be loaded." testID="approval-boq-error" /> : null}
      {!view && !failed ? <ActivityIndicator /> : null}
      {view ? <BoqGroupedTable lines={view.lines.map(toSheetLine)} summary={view.summary} split={view.boqFormat === 'supply_installation'} units={false} /> : null}
    </View>
  );
}
const styles = StyleSheet.create({ gap: { gap: 10 }, stage: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text } });
