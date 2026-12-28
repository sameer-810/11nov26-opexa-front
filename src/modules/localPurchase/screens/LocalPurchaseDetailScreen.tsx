import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDateTime, parseNumber } from '../../../shared/format';
import { openBlob, saveBlob } from '../../../shared/download';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid, Lines, List, Panel, Split, Tabs, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { label as wordOf } from '../../procurement/types';
import { Done, errorText, styles } from '../../procurement/ui';
import { pickAttachment } from '../../requisition/components/Attachments';
import { LpPanel, myLpApprovals } from '../components/LpPanel';
import { localPurchaseApi } from '../localPurchaseApi';
import { DOC_KIND, PAYMENT_STATUS, type LocalPurchase, type LpDocKind, type PaymentStatus } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'LocalPurchaseDetail'>;
const kinds = Object.keys(DOC_KIND).map((value) => ({ value, label: DOC_KIND[value as LpDocKind] }));

// One local purchase: where it stands (approval, receipt, stock), its bills (preview / download / add), receipt,
// payment and corrections, and the full history. Buttons show only when the status and the person allow them.
export function LocalPurchaseDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const beside = useWide();
  const [lp, setLp] = useState<LocalPurchase | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(route.params.failedUploads ? `${route.params.failedUploads} photos could not be saved. Add them again below.` : '');
  const [busy, setBusy] = useState('');
  const [got, setGot] = useState('');
  const [note, setNote] = useState('');
  const [docKind, setDocKind] = useState<LpDocKind>('bill');
  const [payStatus, setPayStatus] = useState<PaymentStatus | ''>('');
  const [approvals, setApprovals] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    try { const [one, mine] = await Promise.all([localPurchaseApi.get(id), myLpApprovals()]); setLp(one); setApprovals(mine); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load'); }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));
  const run = async (key: string, fn: () => Promise<LocalPurchase>, done: string) => {
    setBusy(key); setError(''); setMessage('');
    try { setLp(await fn()); setMessage(done); } catch (e) { setError(errorText(e)); }
    setBusy('');
  };
  const back = () => (lp ? navigation.navigate('LocalPurchases', { id: lp.projectId }) : navigation.navigate('Dashboard'));
  if (!lp) return <AppScreen title="Local Purchase" onBack={back}>{error ? <ErrorBanner message={error} /> : <ActivityIndicator />}</AppScreen>;

  const mine = lp.createdBy?.id === user?.id;
  const manager = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.PURCHASE_MANAGE);
  const accounts = [PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.SUPPLIER_INVOICE_VERIFY].some((p) => can(user, p));
  const open = !['received', 'rejected'].includes(lp.status);
  const mayReceive = open && lp.qtyReceived == null && (mine || manager || can(user, PERMS.RECEIVING_RECORD));
  const mayAddDoc = lp.status !== 'rejected' && (mine || manager || accounts || can(user, PERMS.RECEIVING_RECORD));
  const mayPay = lp.status !== 'rejected' && (manager || accounts || (mine && ['pending_approval', 'sent_back'].includes(lp.status)));
  const next = {
    pending_approval: 'Waiting for approval', sent_back: 'Sent back. Correct it, and it goes for approval again.', approved: 'Approved. It is added to the store when it comes at site.', received: 'Approved and at site', rejected: 'Rejected. It is not added to the store.',
  }[lp.status];
  const show = async (docId: string, name: string, download: boolean) => {
    try {
      const blob = await localPurchaseApi.document(lp.id, docId);
      if (!(download ? saveBlob(blob, name) : openBlob(blob))) setError('Open this on a computer to see the file.');
    } catch { setError('Could not open the document'); }
  };
  const addDoc = async () => {
    const p = await pickAttachment();
    if (p) await run('doc', () => localPurchaseApi.addDocument(lp.id, p, docKind), `${DOC_KIND[docKind]} added`);
  };

  return (
    <AppScreen title={lp.description} onBack={back} testID="lp-detail-screen">
      {message ? <Done message={message} testID="lpd-message" /> : null}
      {error ? <ErrorBanner message={error} testID="lpd-error" /> : null}
      <Split sideFirst={!beside}
        main={(
          <>
            <Panel title={next} testID="lpd-next">
              <Lines items={[
                { label: 'Shop', value: lp.vendorName, sub: lp.supplierContact || undefined },
                ...(lp.projectName ? [{ label: 'Project', value: lp.projectName }] : []),
                ...(lp.itemDescription ? [{ label: 'Size or make', value: lp.itemDescription }] : []),
                ...(lp.serialNo ? [{ label: 'BOQ S.No', value: lp.serialNo }] : []),
                ...(lp.approvedAt ? [{ label: 'Approved', value: lp.approvedBy?.name ?? 'Yes', sub: formatDateTime(lp.approvedAt) }] : []),
                ...(lp.receivedAt ? [{ label: 'Came at site', value: lp.receivedBy?.name ?? 'Yes', sub: [formatDateTime(lp.receivedAt), lp.receiptNote].filter(Boolean).join(', ') }] : []),
              ]} />
            </Panel>
            {mayReceive ? (
              <Panel title="Did It Come At Site?" testID="lpd-receive">
                <FormGrid>
                  <TextField label={`How Much Came (${lp.unit})`} value={got} onChangeText={setGot} placeholder={String(lp.qty)} keyboardType="decimal-pad" inputMode="decimal" testID="lpd-got" />
                  <TextField label="Note (Optional)" value={note} onChangeText={setNote} testID="lpd-note" />
                </FormGrid>
                <View style={styles.end}><Button title="Yes, It Came" variant="outline" onPress={() => void run('receive', () => localPurchaseApi.receive(lp.id, { ...(got ? { qtyReceived: parseNumber(got) ?? 0 } : {}), note: note || undefined }), 'Saved. It is at site.')} loading={busy === 'receive'} testID="lpd-receive-save" /></View>
              </Panel>
            ) : null}
            <List title="Bills And Photos" testID="lpd-docs" empty="No bill yet. Add the photo of the bill." items={lp.attachments.map((a) => ({
              key: a.id, title: a.name, sub: `${DOC_KIND[a.kind]}, ${Math.max(1, Math.ceil(a.size / 1024))} KB`, testID: `lpd-doc-${a.name}`,
              right: <View style={styles.row}><Button title="See" variant="outline" onPress={() => void show(a.id, a.name, false)} testID={`lpd-preview-${a.name}`} /><Button title="Download" variant="outline" onPress={() => void show(a.id, a.name, true)} testID={`lpd-download-${a.name}`} /></View>,
            }))} />
            {mayAddDoc ? (
              <Panel title="Add A Bill Or Photo">
                <SelectField label="What Is It" value={docKind} onChange={(v) => setDocKind(v as LpDocKind)} options={kinds} testID="lpd-doc-kind" />
                <View style={styles.end}><Button title="Choose Photo Or PDF" icon="upload" variant="outline" onPress={() => void addDoc()} loading={busy === 'doc'} testID="lpd-attach" /></View>
              </Panel>
            ) : null}
            {mayPay ? (
              <Panel title="Is It Paid?" testID="lpd-pay">
                <Tabs label="Is it paid" value={payStatus || lp.paymentStatus} onChange={(v) => setPayStatus(v as PaymentStatus)} options={Object.keys(PAYMENT_STATUS).map((value) => ({ value, label: PAYMENT_STATUS[value as PaymentStatus] }))} testID="lpd-paystatus" />
                {payStatus && payStatus !== lp.paymentStatus ? <Button title="Save" variant="outline" onPress={() => void run('pay', () => localPurchaseApi.update(lp.id, { paymentStatus: payStatus, note: `Payment marked ${PAYMENT_STATUS[payStatus].toLowerCase()}` }), 'Payment saved')} loading={busy === 'pay'} testID="lpd-pay-save" /> : null}
              </Panel>
            ) : null}
          </>
        )}
        side={<LpPanel lp={lp} approvalId={approvals[lp.number]} onDone={() => void load()} />}
      />
      <Panel title="History" testID="lpd-history">
        <Lines items={lp.history.map((h) => ({
          label: wordOf(h.action), value: formatDateTime(h.at),
          sub: [h.by?.name, h.note, ...h.changes.map((c) => `${wordOf(c.field)}: ${String(c.old ?? 'none')} to ${String(c.new ?? 'none')}`)].filter(Boolean).join(', '),
        }))} />
      </Panel>
    </AppScreen>
  );
}
