import { StyleSheet, Text } from 'react-native';
import { colors } from '../../../shared/designSystem';
import type { BoqHeader, BoqPerson } from '../../projectFinance/projectFinanceApi';
import { ROLE_LABEL } from '../../team/types';

const roleOf = (p: BoqPerson) => (p ? ROLE_LABEL[p.role as keyof typeof ROLE_LABEL] ?? p.role : '');

// Who an approved BOQ is assigned to. Assigning is done in the "Assigned to" cell of the BOQ list (BoqAssignCell);
// variation quantities are typed in the BOQ sheet.
export function BoqAssignment({ boq }: { boq: BoqHeader }) {
  if (boq.status !== 'approved') return null;
  return <Text style={styles.text} testID="boq-assigned-to">{boq.assignedTo ? `Assigned to ${boq.assignedTo.name} (${roleOf(boq.assignedTo)})${boq.assignedBy ? ` by ${boq.assignedBy.name}` : ''}${boq.assignedAt ? ` on ${boq.assignedAt.slice(0, 10)}` : ''}` : 'Not assigned to anyone yet.'}</Text>;
}

const styles = StyleSheet.create({ text: { fontSize: 14, color: colors.text, flexShrink: 1 } });
