import { useCallback, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { can, PERMS } from '../../shared/permissions';
import { useAuth } from '../../shared/store/useAuthStore';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { List, Split, Tabs, useWide } from '../../shared/ui/page';
import { useData } from '../inventory/ui';
import { billName, daysWord, lateDays, stageOf } from '../invoice/bills';
import { invoiceApi, type Invoice } from '../invoice/invoiceApi';
import { shortRupees } from '../invoice/money';
import { MeasurementTab } from './MeasurementTab';
import { MoneyToComeTab } from './MoneyToComeTab';
import { RaAbstractTab } from './RaAbstractTab';
import { SlabsTab } from './SlabsTab';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectBilling'>;

function stateOf(i: Invoice) {
  const stage = stageOf(i);
  if (stage === 'waiting') return lateDays(i) > 0 ? daysWord(lateDays(i)) : 'Waiting for money';
  return { making: 'To change', check: 'To check', send: 'To send', paid: 'Paid', cancelled: 'Cancelled' }[stage];
}

// Everything about billing the client of one project: its bills, payment terms, measurement and money to come.
export function ProjectBillingScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const phone = !useWide(600);
  const [tab, setTab] = useState('slabs');
  const mayBill = can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT);
  const { data: bills } = useData(useCallback(async () => (await invoiceApi.list()).filter((i) => i.project.id === id), [id]));
  const openInvoice = (invoiceId: string) => navigation.navigate('InvoiceDetail', { id: invoiceId });
  const make = mayBill ? <Button title="Make A Bill" icon="plus" onPress={() => navigation.navigate('InvoiceForm', { projectId: id })} testID="billing-make" style={phone ? { flex: 1 } : undefined} /> : undefined;
  return (
    <AppScreen title="Client Bills" onBack={() => navigation.navigate('ProjectDetail', { id })} right={phone ? undefined : make} footer={phone ? make : undefined} testID="project-billing-screen">
      <Tabs label="Show" value={tab} onChange={setTab} testID="billing-tab"
        options={[{ value: 'slabs', label: phone ? 'Terms' : 'Payment Terms' }, { value: 'measure', label: phone ? 'Measure' : 'Measurement' }, { value: 'ra', label: phone ? 'Summary' : 'Bill Summary' }, { value: 'recv', label: phone ? 'Money' : 'Money To Come' }]} />
      <Split width={300} sideFirst={phone} side={(
        <List title="Bills Of This Project" empty="No bill yet." testID="billing-bills" items={(bills ?? []).map((i) => ({ key: i.id, title: `${billName(i)}, ${shortRupees(i.total)}`, sub: stateOf(i), onPress: () => openInvoice(i.id), testID: `billing-bill-${i.label}` }))} />
      )} main={(
        <>
          {tab === 'slabs' ? <SlabsTab projectId={id} onInvoice={openInvoice} /> : null}
          {tab === 'measure' ? <MeasurementTab projectId={id} onInvoice={openInvoice} /> : null}
          {tab === 'ra' ? <RaAbstractTab projectId={id} onInvoice={openInvoice} /> : null}
          {tab === 'recv' ? <MoneyToComeTab projectId={id} /> : null}
        </>
      )} />
    </AppScreen>
  );
}
