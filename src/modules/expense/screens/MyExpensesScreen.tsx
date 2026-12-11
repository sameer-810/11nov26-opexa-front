import { useEffect } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'MyExpenses'>;

// Old "My expenses" link: it now lives on the Vouchers page as "My submitted vouchers".
export function MyExpensesScreen({ navigation }: Props) {
  useEffect(() => { navigation.replace('Vouchers', { view: 'mine' }); }, [navigation]);
  return null;
}
