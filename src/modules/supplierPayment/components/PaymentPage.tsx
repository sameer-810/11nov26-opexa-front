import { AppScreen } from '../../../shared/ui/AppScreen';
import { Panel, useWide } from '../../../shared/ui/page';
import { usePaymentForm } from './usePaymentForm';

type Props = { vendorId?: string; billId?: string; editId?: string; onSaved: (paymentId: string) => void; onBack: () => void };

// The payment form as a page of its own: a new payment, a change to one, and paying a bill on a phone.
export function PaymentPage({ onBack, ...input }: Props) {
  const wide = useWide(900);
  const form = usePaymentForm(input);
  return (
    <AppScreen title={form.name ? `Pay ${form.name}` : 'Pay A Supplier'} help={wide ? undefined : 'Choose the bills and send for approval'} onBack={onBack} right={wide ? form.buttons : null} footer={wide ? null : form.buttons} testID="supplier-payment-form">
      {wide ? <Panel style={{ maxWidth: 720 }}>{form.fields}</Panel> : form.fields}
    </AppScreen>
  );
}
