import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Lines, Panel, Split, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { rupees } from '../../purchaseOrder/where';
import { procurementApi } from '../api/procurementApi';
import { BILL_LABEL, INVOICE_TONE, type SupplierInvoice } from '../types';
import { Done, History, Loading, Section, errorText, styles, useLoad } from '../ui';
import { Blockers } from '../../../shared/ui/Blockers';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'SupplierInvoiceDetail'>;
type Line = SupplierInvoice['lines'][number];
const amount = (l: Line) => l.qty * l.rate - l.discount;
const COLS: Column<Line>[] = [
  { key: 'item', label: 'Item', width: 280, render: (l) => l.description, total: () => 'Before GST' },
  { key: 'qty', label: 'Billed', width: 110, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
  { key: 'rate', label: 'Rate', width: 110, align: 'right', render: (l) => rupees(l.rate) },
  { key: 'gst', label: 'GST', width: 80, align: 'right', render: (l) => `${l.taxPercent}%` },
  { key: 'amount', label: 'Amount', width: 130, align: 'right', render: (l) => rupees(amount(l)), total: (rs) => rupees(rs.reduce((t, l) => t + amount(l), 0)) },
];
type Action = 'start' | 'rematch' | 'approve' | 'reject' | 'cancel' | 'submit';

export function SupplierInvoiceDetailScreen({ navigation, route }: Props) {
  const owner = useIsOwner();
  const { id } = route.params;
  const { user } = useAuth();
  const finance = can(user, PERMS.SUPPLIER_INVOICE_VERIFY);
  const fetcher = useCallback(() => procurementApi.invoice(id), [id]);
  const { data: inv, error, reload, setData } = useLoad(fetcher);
  const [remarks, setRemarks] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');
  const act = async (a: Action) => {
    if ((a === 'reject' || a === 'cancel') && remarks.trim().length < 3) return setProblem('Write the reason in the note');
    setBusy(a); setProblem('');
    try { setData(await procurementApi.invoiceAction(id, a, remarks.trim() || undefined)); setRemarks(''); } catch (e) { setProblem(errorText(e)); } finally { setBusy(''); }
  };
  // The owner's one Approve on a new bill: check it, then approve only if it matches.
  const approveDraft = async () => {
    setBusy('approve'); setProblem('');
    try {
      const sent = await procurementApi.invoiceAction(id, 'submit', remarks.trim() || undefined);
      setData(sent);
      if (['matched', 'under_verification'].includes(sent.status)) setData(await procurementApi.invoiceAction(id, 'approve', remarks.trim() || undefined));
      setRemarks('');
    } catch (e) { setProblem(errorText(e)); } finally { setBusy(''); }
  };
  const live = inv && !['approved', 'rejected', 'cancelled'].includes(inv.status);

  const wide = useWide(900);
  const beside = useWide();
  const grow = wide ? undefined : { flex: 1 };
  const canApprove = finance && inv && ['matched', 'under_verification'].includes(inv.status);
  // The main decision is at the top (at the bottom on a phone); the rest is in the panel.
  const main = live ? (
    <>
      {inv.status !== 'draft' ? <Button title="Check Again" variant="outline" onPress={() => act('rematch')} loading={busy === 'rematch'} style={grow} testID="sinv-rematch" /> : null}
      {inv.status === 'draft' ? (owner ? <Button title="Approve" icon="check" onPress={approveDraft} loading={busy === 'approve'} style={grow} testID="sinv-approve" /> : <Button title="Send To Check" onPress={() => act('submit')} loading={busy === 'submit'} style={grow} testID="sinv-submit" />) : null}
      {canApprove ? <Button title="Approve" icon="check" onPress={() => act('approve')} loading={busy === 'approve'} style={grow} testID="sinv-approve" /> : null}
    </>
  ) : null;

  return (
    <AppScreen title={inv ? `Bill ${inv.number}` : 'Supplier Bill'} onBack={() => navigation.navigate('SupplierInvoices')} right={wide ? main : null} footer={wide ? null : main} testID="sinv-detail">
      <Loading kind="record" error={error} onRetry={reload} loaded={Boolean(inv)} />
      {problem ? <ErrorBanner message={problem} testID="sinv-problem" /> : null}
      {inv ? (
        <>
          <Blockers items={inv.mismatches.map((m) => ({ level: 'error' as const, message: m.message }))} testID="sinv-mismatches" />
          <Split sideFirst={!beside}
            main={(
              <>
                {!inv.mismatches.length && inv.status !== 'draft' ? <Done message="This bill matches the order and what came at site." /> : null}
                <DataTable columns={COLS} rows={inv.lines} keyOf={(l) => l.poLineId} testID="sinv-lines" footLabel="" serial compactBelow={0} />
                {live ? (
                  <Section title="Note">
                    <TextField label="Write what you checked, or why you reject" value={remarks} onChangeText={setRemarks} multiline testID="sinv-remarks" />
                    <View style={styles.end}>
                      <Button title="Cancel This Bill" variant="outline" onPress={() => act('cancel')} loading={busy === 'cancel'} testID="sinv-cancel" />
                      {finance && ['matched', 'mismatch', 'submitted'].includes(inv.status) ? <Button title="I Am Checking It" variant="outline" onPress={() => act('start')} loading={busy === 'start'} testID="sinv-start" /> : null}
                      {finance && inv.status !== 'draft' ? <Button title="Reject" variant="outline" onPress={() => act('reject')} loading={busy === 'reject'} testID="sinv-reject" /> : null}
                    </View>
                  </Section>
                ) : null}
              </>
            )}
            side={(
              <Panel title={inv.vendor?.name ?? 'Supplier'} right={<StatusChip label={BILL_LABEL[inv.status]} tone={INVOICE_TONE[inv.status]} testID="sinv-status" />}>
                <Lines items={[
                  { label: 'Order', value: inv.purchaseOrderNumber ?? '', onPress: () => navigation.navigate('PurchaseOrderDetail', { id: inv.purchaseOrderId }) },
                  { label: 'Challan', value: inv.lots.map((l) => l.challanNo).join(', ') || 'None' },
                  { label: 'Bill date', value: formatDate(inv.invoiceDate) },
                  { label: 'GST number', value: inv.supplierGstin ?? 'Not written', sub: inv.vendor?.gstin && inv.supplierGstin && inv.vendor.gstin !== inv.supplierGstin ? `We have ${inv.vendor.gstin}` : undefined },
                  { label: 'Before GST', value: rupees(inv.taxable) },
                  ...(inv.igst ? [{ label: 'IGST', value: rupees(inv.igst) }] : [{ label: 'CGST', value: rupees(inv.cgst) }, { label: 'SGST', value: rupees(inv.sgst) }]),
                  ...(inv.other ? [{ label: 'Other', value: rupees(inv.other) }] : []),
                  { label: 'Total', value: rupees(inv.total) },
                ]} />
                {inv.verificationRemarks ? <Text style={styles.text}>{inv.verificationRemarks}</Text> : null}
              </Panel>
            )}
          />
          <History rows={inv.history} />
        </>
      ) : null}
    </AppScreen>
  );
}
