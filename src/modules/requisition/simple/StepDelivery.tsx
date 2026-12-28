import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { Field } from '../../../shared/ui/simple';
import { DateField } from '../../invoice/components/DateField';
import type { PickedFile } from '../api/requisitionApi';
import { AttachmentPicker } from '../components/Attachments';
import { dateIn } from './simpleLines';
import { StepTitle } from './StepTitle';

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

const QUICK = [{ label: 'Today', days: 0 }, { label: 'Tomorrow', days: 1 }, { label: '3 Days', days: 3 }, { label: '1 Week', days: 7 }];

// Step 3: where and when. The address starts as the site's address.
export function StepDelivery({ address, onAddress, neededBy, onNeededBy, dateError, note, onNote, picked, onPick }: Props) {
  const quick = QUICK.map((q) => ({ ...q, value: dateIn(q.days) }));
  return (
    <View style={styles.gap} testID="simple-step-delivery">
      <StepTitle title="Where And When" hint="Check the address and tell us when you need the material." />
      <Field label="Delivery Address" hint="Change it only if the material must go somewhere else." value={address} onChangeText={onAddress} multiline maxLength={300} testID="simple-address" />
      <View style={styles.gap}>
        <Text style={styles.label}>When Do You Need It</Text>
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
        <DateField label="Another Date" value={neededBy} onChange={onNeededBy} testID="simple-date" />
        {dateError ? <Text style={styles.error}>{dateError}</Text> : null}
      </View>
      <Field label="Remarks" hint="Example: needed for floor 3 ducting" value={note} onChangeText={onNote} multiline maxLength={500} testID="simple-note" />
      <AttachmentPicker picked={picked} onPick={onPick} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: 'row', gap: 6 },
  label: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  error: { fontSize: 14, lineHeight: 19, color: colors.danger },
  chip: { flex: 1, minHeight: 46, paddingHorizontal: 4, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  chipOn: { borderColor: colors.primary, backgroundColor: '#EDF4FE' },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.primary },
});
