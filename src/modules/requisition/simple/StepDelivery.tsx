import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate } from '../../../shared/format';
import { Field, StepHeader } from '../../../shared/ui/simple';
import type { PickedFile } from '../api/requisitionApi';
import { AttachmentPicker } from '../components/Attachments';
import { dateIn } from './simpleLines';

type Props = {
  address: string;
  onAddress: (v: string) => void;
  neededBy: string;
  onNeededBy: (v: string) => void;
  dateError: string;
  note: string;
  onNote: (v: string) => void;
  picked: PickedFile[];
  onPick: (v: PickedFile[]) => void;
};

const QUICK = [{ label: 'Today', days: 0 }, { label: 'Tomorrow', days: 1 }, { label: 'In 3 days', days: 3 }, { label: 'In 1 week', days: 7 }];

// Step 3: where and when. The address starts as the site's address.
export function StepDelivery({ address, onAddress, neededBy, onNeededBy, dateError, note, onNote, picked, onPick }: Props) {
  const quick = QUICK.map((q) => ({ ...q, value: dateIn(q.days) }));
  const custom = neededBy && !quick.some((q) => q.value === neededBy);
  return (
    <View style={styles.gap} testID="simple-step-delivery">
      <StepHeader step={3} of={4} title="Delivery details" hint="Check the address and tell us when you need the material." />
      <Field label="Delivery address" hint="Change it only if the material must go somewhere else." value={address} onChangeText={onAddress} multiline maxLength={300} testID="simple-address" />
      <View style={styles.gap}>
        <Text style={styles.label}>When do you need it?</Text>
        <View style={styles.row} accessibilityRole="radiogroup">
          {quick.map((q) => {
            const on = neededBy === q.value;
            return (
              <Pressable key={q.label} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onNeededBy(on ? '' : q.value)} style={[styles.chip, on && styles.chipOn]} testID={`simple-date-${q.days}`}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{q.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Field
          label="Or type a date"
          hint={neededBy && !dateError ? `Selected: ${formatDate(neededBy)}` : 'Example: 2026-12-20 (year-month-day)'}
          error={dateError}
          value={custom ? neededBy : ''}
          onChangeText={onNeededBy}
          maxLength={10}
          placeholder="YYYY-MM-DD"
          testID="simple-date"
        />
      </View>
      <Field label="Reason for request (optional)" hint="Example: needed for floor 3 ducting" value={note} onChangeText={onNote} multiline maxLength={500} testID="simple-note" />
      <AttachmentPicker picked={picked} onPick={onPick} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  label: { fontSize: 17, fontWeight: '700', color: colors.text },
  chip: { minHeight: 52, paddingHorizontal: spacing.md, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  chipOn: { borderColor: colors.primary, backgroundColor: '#E6F4F8' },
  chipText: { fontSize: 17, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.primary },
});
