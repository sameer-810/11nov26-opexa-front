import { StyleSheet, View } from 'react-native';
import { TextField } from '../../../shared/ui/TextField';
import { spacing } from '../../../shared/designSystem';

export type MakeRemark = { make?: string; remark?: string };
type Props = MakeRemark & { onChange: (v: MakeRemark) => void; testID: string };

// The MR sheet's "Approved Suppliers / Make" and "Remark" columns, per line.
export function MakeRemarkFields({ make = '', remark = '', onChange, testID }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}><TextField label="Approved suppliers / make (optional)" value={make} onChangeText={(t) => onChange({ make: t, remark })} placeholder="e.g. Daikin / Blue Star" maxLength={120} testID={`${testID}-make`} /></View>
      <View style={styles.flex}><TextField label="Remark (optional)" value={remark} onChangeText={(t) => onChange({ make, remark: t })} maxLength={300} testID={`${testID}-remark`} /></View>
    </View>
  );
}

// Request payload: only what was filled in.
export const makeRemarkOf = ({ make, remark }: MakeRemark) => ({ ...(make?.trim() ? { make: make.trim() } : {}), ...(remark?.trim() ? { remark: remark.trim() } : {}) });

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flexGrow: 1, flexBasis: 200 },
});
