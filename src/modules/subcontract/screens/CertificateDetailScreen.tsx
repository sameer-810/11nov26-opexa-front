import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { BillPage } from '../BillPage';

type Props = NativeStackScreenProps<RootStackParamList, 'SubcontractCertificate'>;

export const CertificateDetailScreen = ({ navigation, route }: Props) => (
  <BillPage billId={route.params.id} onBack={() => navigation.navigate('Subcontract')} onBill={(id) => navigation.navigate('SubcontractCertificate', { id })} onContractor={(id) => navigation.navigate('SubcontractorDetail', { id })} />
);
