import { StyleSheet, Text } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { FormGrid, Panel } from '../../../shared/ui/page';

export const DebitCredit = () => (
  <Panel>
    <FormGrid>
      <Text style={styles.text}><Text style={styles.b}>Debit</Text> is money the person paid from their own pocket.</Text>
      <Text style={styles.text}><Text style={styles.b}>Credit</Text> is money the person got back from the office.</Text>
    </FormGrid>
  </Panel>
);

const styles = StyleSheet.create({ text: { fontSize: 15, lineHeight: 21, color: colors.text }, b: { fontWeight: '600' } });
