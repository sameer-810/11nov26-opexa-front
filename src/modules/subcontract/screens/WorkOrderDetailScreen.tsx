import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { BillPage } from '../BillPage';

type Props = NativeStackScreenProps<RootStackParamList, 'SubcontractWorkOrder'>;

export const WorkOrderDetailScreen = ({ navigation, route }: Props) => (
  <BillPage orderId={route.params.id} onBack={() => navigation.navigate('Subcontract')} onBill={(id) => navigation.navigate('SubcontractCertificate', { id })} onContractor={(id) => navigation.navigate('SubcontractorDetail', { id })} />
);
