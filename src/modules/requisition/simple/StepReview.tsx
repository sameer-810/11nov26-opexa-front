import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate, formatNumber } from '../../../shared/format';
import { Field, Notice, StepHeader } from '../../../shared/ui/simple';
import type { PickedFile } from '../api/requisitionApi';
import { qtyOf, type SimpleLine } from './simpleLines';

type Props = {
  project: string;
  location: string;
  address: string;
  lines: SimpleLine[];
  neededBy: string;
  note: string;
  picked: PickedFile[];
  needsApproval: boolean;
  reason: string;
  onReason: (v: string) => void;
  reasonError: string;
  onEdit: (step: 1 | 2 | 3) => void;
};

function Section({ title, onEdit, children, testID }: { title: string; onEdit: () => void; children: ReactNode; testID: string }) {
  return (
    <View style={styles.section} testID={testID}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Pressable accessibilityRole="button" onPress={onEdit} style={styles.edit} testID={`${testID}-edit`}><Text style={styles.editText}>Edit</Text></Pressable>
      </View>
      {children}
    </View>
  );
}

// Step 4: one calm summary. "Some quantities need manager approval" replaces the BOQ / variation figures.
export function StepReview({ project, location, address, lines, neededBy, note, picked, needsApproval, reason, onReason, reasonError, onEdit }: Props) {
  return (
    <View style={styles.gap} testID="simple-step-review">
      <StepHeader step={4} of={4} title="Check and submit" hint="Make sure everything is right, then tap Submit request." />
      <Section title="Project" onEdit={() => onEdit(1)} testID="simple-review-project">
        <Text style={styles.value}>{project}</Text>
        {location ? <Text style={styles.muted}>Delivery location: {location}</Text> : null}
      </Section>
      <Section title={`Materials (${lines.length})`} onEdit={() => onEdit(2)} testID="simple-review-materials">
        {lines.map((l, i) => (
          <View key={l.key} style={styles.item} testID={`simple-review-line-${i}`}>
            <Text style={[styles.value, styles.flex]}>{l.name}{l.kind === 'new' ? ' (new)' : ''}</Text>
            <Text style={styles.qty}>{formatNumber(qtyOf(l))} {l.unit}</Text>
          </View>
        ))}
      </Section>
      <Section title="Delivery" onEdit={() => onEdit(3)} testID="simple-review-delivery">
        <Text style={styles.value}>{address || 'No address given'}</Text>
        <Text style={styles.muted}>Needed by: {neededBy ? formatDate(neededBy) : 'Not given'}</Text>
        {note ? <Text style={styles.muted}>Reason: {note}</Text> : null}
        <Text style={styles.muted}>Attachments: {picked.length ? picked.map((p) => p.name).join(', ') : 'None'}</Text>
      </Section>
      {needsApproval ? (
        <View style={styles.gap}>
          <Notice tone="wait" testID="simple-needs-approval">Some quantities need manager approval.</Notice>
          <Field label="Why do you need more than planned?" hint="Example: client asked for 2 more units" value={reason} onChangeText={onReason} error={reasonError} maxLength={300} testID="simple-over-reason" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  flex: { flex: 1 },
  section: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  edit: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' },
  editText: { fontSize: 17, fontWeight: '700', color: colors.primary },
  value: { fontSize: 18, fontWeight: '600', color: colors.text },
  muted: { fontSize: 16, color: colors.textMuted },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  qty: { fontSize: 18, fontWeight: '800', color: colors.text },
});
