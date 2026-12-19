import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { useData } from '../../inventory/ui';
import { AdditionalWorkForm } from '../../projectFinance/AdditionalWorkForm';
import { projectFinanceApi } from '../../projectFinance/projectFinanceApi';

type Tone = 'neutral' | 'warning' | 'success' | 'danger';
const chip = (status: string): { label: string; tone: Tone } =>
  status.includes('awaiting internal') ? { label: 'Pending Approval', tone: 'warning' }
    : status.includes('rejected') ? { label: 'Rejected', tone: 'danger' }
      : status.includes('regularised') ? { label: 'Approved · client confirmed', tone: 'success' }
        : { label: 'Approved', tone: 'success' };

interface Props { projectId: string; canAdd: boolean; showRate: boolean; onChanged: () => void }

// Additional (non-tendered) work on an approved BOQ: what was asked, its approval status, and the request form.
export function BoqAdditionalWorkPanel({ projectId, canAdd, showRate, onChanged }: Props) {
  const fetcher = useCallback(() => projectFinanceApi.regularisation(projectId), [projectId]);
  const { data, reload } = useData(fetcher);
  const [open, setOpen] = useState(false);
  const rows = (data?.rows ?? []).filter((r) => !r.tendered);
  if (!canAdd && !rows.length) return null;
  return (
    <View style={styles.wrap} testID="boq-additional">
      <View style={styles.row}>
        <Text style={styles.title}>Additional work</Text>
        {canAdd ? <Button title={open ? 'Close' : 'Request additional work'} variant="outline" onPress={() => setOpen(!open)} testID="boq-additional-add" /> : null}
      </View>
      {open ? <AdditionalWorkForm projectId={projectId} showRate={showRate} onDone={() => { setOpen(false); void reload(); onChanged(); }} /> : null}
      {rows.map((r) => {
        const st = chip(r.status);
        return (
          <View key={r.workOrderItemId} style={styles.row} testID={`boq-additional-${r.serialNo}`}>
            <Text style={styles.name}>S.No {r.serialNo} {r.description}</Text>
            <Text style={styles.muted}>{formatNumber(r.boqQty)} {r.unit}{typeof r.additionalValue === 'number' ? ` · ${formatMoney(r.additionalValue)}` : ''}</Text>
            <StatusChip label={st.label} tone={st.tone} />
          </View>
        );
      })}
      {rows.some((r) => r.status.includes('awaiting internal')) ? <Text style={styles.muted}>Pending work is not part of the contract value until the company owner approves it.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  title: { fontSize: 13, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.6, flexGrow: 1 },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
