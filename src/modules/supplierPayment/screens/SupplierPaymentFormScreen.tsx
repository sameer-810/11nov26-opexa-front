import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { PaymentPage } from '../components/PaymentPage';

type Props = NativeStackScreenProps<RootStackParamList, 'SupplierPaymentForm'>;

export const SupplierPaymentFormScreen = ({ navigation, route }: Props) => (
  <PaymentPage vendorId={route.params?.vendorId} editId={route.params?.id} onBack={() => navigation.navigate('Payables')} onSaved={(id) => navigation.navigate('SupplierPaymentDetail', { id })} />
);
