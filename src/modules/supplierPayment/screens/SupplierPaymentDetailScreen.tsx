import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { formatDate, parseNumber, todayLocal } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { FormGrid, Lines, List, Panel, Split, Steps, useWide } from '../../../shared/ui/page';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { s, useAction, useData } from '../../inventory/ui';
import { DateBox } from '../../procurement/components/DateBox';
import { styles } from '../../procurement/ui';
import { rupees } from '../../purchaseOrder/where';
import { AttachmentList, pickAttachment } from '../../requisition/components/Attachments';
import { PayBy } from '../components/usePaymentForm';
import { canPaySuppliers, MODE_LABEL, STATUS_LABEL, statusTone, supplierPaymentApi, type OpenInvoice, type SupplierPaymentMode } from '../supplierPaymentApi';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'SupplierPaymentDetail'>;

export function SupplierPaymentDetailScreen({ navigation, route }: Props) {
  const owner = useIsOwner();
  const { id } = route.params;
  const { user } = useAuth();
  const wide = useWide(900);
  const beside = useWide();
  const writes = canPaySuppliers(user);
  const fetcher = useCallback(() => supplierPaymentApi.get(id), [id]);
  const { data: p, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [paidDate, setPaidDate] = useState(todayLocal());
  const [mode, setMode] = useState<SupplierPaymentMode | ''>('');
  const [reference, setReference] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState<OpenInvoice[] | null>(null);
  const [adjust, setAdjust] = useState<Record<string, string>>({});

  if (error) return <AppScreen title="Payment" onBack={() => navigation.navigate('SupplierPayments')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!p) return <AppScreen title="Payment" onBack={() => navigation.navigate('SupplierPayments')}><Skeleton kind="record" /></AppScreen>;

  const payMode = mode || p.mode;
  const pay = () => {
    const ref = reference.trim() || p.reference;
    if (payMode !== 'cash' && !ref) return setProblem('Write the number of the payment or cheque');
    return run('pay', () => supplierPaymentApi.pay(p.id, { paidDate, mode: payMode, reference: ref || undefined }));
  };
  const loadOpen = async () => {
    if (!p.vendor) return;
    try { setOpen(await supplierPaymentApi.openInvoices(p.vendor.id)); } catch { setProblem('Could not load the bills'); }
  };
  const doAdjust = () => {
    const allocations = Object.entries(adjust).map(([supplierInvoiceId, v]) => ({ supplierInvoiceId, amount: parseNumber(v) ?? 0 })).filter((a) => a.amount > 0);
    if (!allocations.length) return setProblem('Enter an amount for at least one bill');
    return run('adjust', async () => { await supplierPaymentApi.adjust(p.id, allocations); setOpen(null); setAdjust({}); });
  };

  const live = !['cancelled', 'rejected'].includes(p.status);
  const isDraft = ['draft', 'sent_back'].includes(p.status);
  const sent = !isDraft;
  const agreed = p.status === 'approved' || p.status === 'paid';
  const grow = wide ? undefined : { flex: 1 };
  const buttons = writes && (live || isDraft) ? (
    <>
      {live && wide ? <Button title="Cancel Payment" variant="outline" onPress={() => { setProblem(''); setCancelling(true); }} testID="spay-cancel-open" /> : null}
      {isDraft ? <Button title="Edit" variant="outline" onPress={() => navigation.navigate('SupplierPaymentForm', { id: p.id })} style={grow} testID="spay-edit" /> : null}
      {isDraft ? <Button title={owner ? 'Approve' : 'Send For Approval'} onPress={() => void run('submit', () => supplierPaymentApi.submit(p.id))} loading={busy === 'submit'} style={grow} testID="spay-detail-submit" /> : null}
      {p.status === 'approved' ? <Button title="Mark As Paid" onPress={() => void pay()} loading={busy === 'pay'} style={grow} testID="spay-mark-paid" /> : null}
    </>
  ) : null;

  return (
    <AppScreen title={`Payment To ${p.vendor?.name ?? 'Supplier'}`} onBack={() => navigation.navigate('SupplierPayments')} right={wide ? buttons : null} footer={!wide && writes && (isDraft || p.status === 'approved') ? buttons : null} testID="supplier-payment-detail">
      {problem && !cancelling ? <ErrorBanner message={problem} testID="spay-detail-problem" /> : null}
      <Split sideFirst={!beside}
        main={(
          <>
            {writes && p.status === 'approved' ? (
              <Panel title="Pay Now" testID="spay-pay-form">
                <PayBy value={payMode} onChange={setMode} testID="spay-pay-mode" />
                <FormGrid>
                  <DateBox label="Paid On" value={paidDate} onChange={setPaidDate} testID="spay-paid-date" />
                  <TextField label={payMode === 'cheque' ? 'Cheque Number' : 'Payment Number'} value={reference} onChangeText={setReference} placeholder={p.reference} maxLength={80} testID="spay-pay-ref" />
                </FormGrid>
              </Panel>
            ) : null}
            <List title="Bills" items={p.allocations.map((a) => ({ key: a.supplierInvoiceId, title: a.invoiceNumber ?? '', sub: [a.invoiceDate ? formatDate(a.invoiceDate) : '', a.adjustedAt ? `from the advance, ${formatDate(a.adjustedAt)}` : ''].filter(Boolean).join(', '), right: rupees(a.amount), onPress: () => navigation.navigate('SupplierInvoiceDetail', { id: a.supplierInvoiceId }) }))} empty="No bill yet. This is an advance." />
            {writes && p.status === 'paid' && p.isAdvance ? (
              <Panel title="Set The Advance Against Bills">
                {!open ? <Button title="Show Bills To Pay" variant="outline" onPress={() => void loadOpen()} style={s.self} testID="spay-adjust-open" /> : null}
                {open?.filter((i) => i.payableNow > 0).map((i) => <TextField key={i.id} label={`${i.number}, can pay ${rupees(i.payableNow)}`} value={adjust[i.id] ?? ''} onChangeText={(v) => setAdjust((a) => ({ ...a, [i.id]: v }))} keyboardType="decimal-pad" testID={`spay-adjust-${i.number}`} />)}
                {open ? <Button title="Save" variant="outline" onPress={() => void doAdjust()} loading={busy === 'adjust'} style={s.self} testID="spay-adjust-save" /> : null}
              </Panel>
            ) : null}
            <AttachmentList items={p.attachments} onError={setProblem} fetchFile={(a) => supplierPaymentApi.downloadAttachment(p.id, a)} />
            {writes && p.status !== 'cancelled' && p.attachments.length < 5 ? (
              <Button title="Add Payment Photo Or PDF" icon="upload" variant="outline" style={s.self} loading={busy === 'attach'} testID="spay-attach"
                onPress={() => void pickAttachment().then((f) => (f ? run('attach', () => supplierPaymentApi.addAttachment(p.id, f)) : undefined))} />
            ) : null}
            {live && !wide && writes ? <Button title="Cancel Payment" variant="outline" onPress={() => { setProblem(''); setCancelling(true); }} testID="spay-cancel-open" /> : null}
          </>
        )}
        side={(
          <Panel title={p.number} right={<StatusChip label={STATUS_LABEL[p.status]} tone={statusTone(p.status)} testID="spay-status" />}>
            <Lines items={[
              { label: 'Amount', value: rupees(p.amount) },
              ...(p.tds ? [{ label: 'TDS cut', value: rupees(p.tds) }] : []),
              { label: 'Pay by', value: MODE_LABEL[p.mode] },
              ...(p.reference ? [{ label: 'Number', value: p.reference }] : []),
              { label: 'Date', value: formatDate(p.date) },
            ]} />
            {p.isAdvance && p.status !== 'cancelled' ? <StatusChip label={`Advance ${rupees(p.onAccount)} not adjusted`} tone="warning" testID="spay-advance-chip" /> : null}
            {p.remarks ? <Text style={styles.text}>{p.remarks}</Text> : null}
            {p.reviewComment ? <Text style={styles.warn} testID="spay-review">Reply: {p.reviewComment}</Text> : null}
            {p.cancelled ? <Text style={styles.danger}>Cancelled {formatDate(p.cancelled.at)}: {p.cancelled.reason}</Text> : null}
            {live ? <Steps items={[
              { state: sent ? 'done' : 'now', label: owner && !sent ? 'You Approve' : 'You Send', sub: p.submittedAt ? formatDate(p.submittedAt) : undefined },
              { state: agreed ? 'done' : p.status === 'submitted' ? 'now' : 'later', label: 'Approval', sub: p.approvedAt ? formatDate(p.approvedAt) : owner ? undefined : p.status === 'submitted' ? 'All levels above got the message, one of them approves' : 'Goes to all levels above' },
              { state: p.status === 'paid' ? 'done' : p.status === 'approved' ? 'now' : 'later', label: 'Paid', sub: p.paidAt ? formatDate(p.paidAt) : undefined },
            ]} /> : null}
          </Panel>
        )}
      />
      {cancelling ? (
        <Dialog title="Cancel This Payment?" onClose={() => setCancelling(false)}
          footer={<><Button title="Keep It" variant="outline" onPress={() => setCancelling(false)} /><Button title="Cancel Payment" onPress={() => (reason.trim().length < 3 ? setProblem('Write the reason') : void run('cancel', async () => { await supplierPaymentApi.cancel(p.id, reason.trim()); setCancelling(false); }))} loading={busy === 'cancel'} testID="spay-cancel" /></>}>
          {problem ? <ErrorBanner message={problem} /> : null}
          <TextField label="Why?" value={reason} onChangeText={setReason} maxLength={500} testID="spay-cancel-reason" />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}
