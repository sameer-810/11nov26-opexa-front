import { useEffect } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'AllLocalPurchases'>;

// Local purchases now live in the third tab of Vouchers; old links land there.
export function AllLocalPurchasesScreen({ navigation }: Props) {
  useEffect(() => { navigation.replace('Vouchers', { tab: 'lp' }); }, [navigation]);
  return null;
}
