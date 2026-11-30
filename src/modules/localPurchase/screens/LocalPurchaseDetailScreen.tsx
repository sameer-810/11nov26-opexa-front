import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate, formatDateTime, formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { openBlob, saveBlob } from '../../../shared/download';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { pickAttachment } from '../../requisition/components/Attachments';
import { localPurchaseApi } from '../localPurchaseApi';
import { DOC_KIND, LP_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, type LocalPurchase, type LpDocKind, type PaymentStatus } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'LocalPurchaseDetail'>;
const kinds = Object.keys(DOC_KIND).map((value) => ({ value, label: DOC_KIND[value as LpDocKind] }));

// One local purchase: where it stands (approval, receipt, stock), its bills (preview / download / add), receipt,
// payment and corrections, and the full history. Buttons show only when the status and the person allow them.
export function LocalPurchaseDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const [lp, setLp] = useState<LocalPurchase | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(route.params.failedUploads ? `${route.params.failedUploads} document(s) could not be uploaded. Attach them again below.` : '');
  const [busy, setBusy] = useState('');
  const [got, setGot] = useState('');
  const [note, setNote] = useState('');
  const [docKind, setDocKind] = useState<LpDocKind>('bill');
  const [payStatus, setPayStatus] = useState<PaymentStatus | ''>('');
  const load = useCallback(async () => {
    try { setLp(await localPurchaseApi.get(id)); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load'); }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));
  const run = async (key: string, fn: () => Promise<LocalPurchase>, done: string) => {
    setBusy(key); setError(''); setMessage('');
    try { setLp(await fn()); setMessage(done); } catch (e) { setError(e instanceof ApiError ? (e.details.length ? `${e.message}: ${e.details.map((d) => d.message).join('; ')}` : e.message) : 'Something went wrong'); }
    setBusy('');
  };
  const back = () => (lp ? navigation.navigate('LocalPurchases', { id: lp.projectId }) : navigation.navigate('Dashboard'));
  if (!lp) return <AppScreen title="Local purchase" onBack={back}>{error ? <ErrorBanner message={error} /> : <ActivityIndicator />}</AppScreen>;

  const mine = lp.createdBy?.id === user?.id;
  const manager = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.PURCHASE_MANAGE);
  const accounts = [PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.SUPPLIER_INVOICE_VERIFY].some((p) => can(user, p));
  const open = !['received', 'rejected'].includes(lp.status);
  const mayReceive = open && lp.qtyReceived == null && (mine || manager || can(user, PERMS.RECEIVING_RECORD));
  const mayAddDoc = lp.status !== 'rejected' && (mine || manager || accounts || can(user, PERMS.RECEIVING_RECORD));
  const mayPay = lp.status !== 'rejected' && (manager || accounts || (mine && ['pending_approval', 'sent_back'].includes(lp.status)));
  const st = LP_STATUS[lp.status];
  const next = { pending_approval: 'Waiting for the project manager to approve the bill.', sent_back: 'Sent back: correct it and it goes for approval again.', approved: 'Approved. Confirm the receipt at site to add it to stock.', received: `In stock at ${lp.siteName ?? 'the site'}.`, rejected: 'Rejected: it never reaches stock.' }[lp.status];
  const show = async (docId: string, name: string, download: boolean) => {
    try {
      const blob = await localPurchaseApi.document(lp.id, docId);
      if (!(download ? saveBlob(blob, name) : openBlob(blob))) setError('Open this on the web to view documents.');
    } catch { setError('Could not open the document'); }
  };
  const addDoc = async () => {
    const p = await pickAttachment();
    if (p) await run('doc', () => localPurchaseApi.addDocument(lp.id, p, docKind), `${DOC_KIND[docKind]} added`);
  };

  return (
    <AppScreen
      title={`${lp.number} · ${lp.description}`}
      subtitle={`${lp.projectName ?? ''}${lp.siteName ? ` · ${lp.siteName}` : ''}`}
      onBack={back}
      crumbs={[{ label: 'Projects', onPress: () => navigation.navigate('Projects') }, { label: lp.projectName ?? 'Project', onPress: () => navigation.navigate('ProjectDetail', { id: lp.projectId }) }, { label: 'Local purchase', onPress: back }, { label: lp.number }]}
      right={<StatusChip label={st.label} tone={st.tone} testID="lpd-status" />}
      testID="lp-detail-screen"
    >
      <View style={styles.next} testID="lpd-next"><Text style={styles.nextText}>{next}</Text>{lp.decisionNote ? <Text style={styles.muted}>Approver: {lp.decisionNote}</Text> : null}</View>
      {message ? <Text style={styles.ok} testID="lpd-message">{message}</Text> : null}
      {error ? <ErrorBanner message={error} testID="lpd-error" /> : null}
      <View style={styles.facts}>
        <Fact label="Item" value={`${lp.serialNo ? `${lp.serialNo}. ` : ''}${lp.description}${lp.billable ? '' : ' (outside BOQ)'}`} />
        <Fact label="Quantity" value={`${formatNumber(lp.qty)} ${lp.unit}${lp.qtyReceived != null ? ` · received ${formatNumber(lp.qtyReceived)}` : ''}`} testID="lpd-qty" />
        {lp.amount !== undefined ? <Fact label="Rate × qty" value={`${formatMoney(lp.rate ?? 0)} × ${formatNumber(lp.qty)} = ${formatMoney(lp.amount)}`} testID="lpd-amount" /> : null}
        <Fact label="Supplier / shop" value={`${lp.vendorName}${lp.supplierContact ? ` · ${lp.supplierContact}` : ''}`} />
        <Fact label="Bill" value={`${lp.billNo} · ${formatDate(lp.purchaseDate)}`} testID="lpd-bill" />
        <Fact label="Payment" value={`${PAYMENT_METHOD[lp.paymentMethod]} · ${PAYMENT_STATUS[lp.paymentStatus]}`} testID="lpd-payment" />
        <Fact label="Bought by" value={lp.purchasedBy?.name ?? '—'} />
        <Fact label="Approved" value={lp.approvedAt ? `${lp.approvedBy?.name ?? '—'} · ${formatDateTime(lp.approvedAt)}` : '—'} />
        <Fact label="Received" value={lp.receivedAt ? `${lp.receivedBy?.name ?? '—'} · ${formatDateTime(lp.receivedAt)}` : '—'} />
      </View>
      {lp.itemDescription ? <Text style={styles.text}>Description: {lp.itemDescription}</Text> : null}
      <Text style={styles.muted}>Why locally: {lp.reason}{lp.overBy ? ` · over BOQ by ${formatNumber(lp.overBy)} ${lp.unit}` : ''}</Text>

      {mayReceive ? (
        <View style={styles.box} testID="lpd-receive">
          <Text style={styles.title}>Confirm receipt at site</Text>
          <View style={styles.row}>
            <View style={styles.half}><TextField label={`Received (${lp.unit})`} value={got} onChangeText={setGot} placeholder={String(lp.qty)} keyboardType="decimal-pad" inputMode="decimal" testID="lpd-got" /></View>
            <View style={styles.wide}><TextField label="Note (optional)" value={note} onChangeText={setNote} testID="lpd-note" /></View>
          </View>
          <Button title="Confirm receipt" onPress={() => void run('receive', () => localPurchaseApi.receive(lp.id, { ...(got ? { qtyReceived: parseNumber(got) ?? 0 } : {}), note: note || undefined }), 'Receipt recorded')} loading={busy === 'receive'} testID="lpd-receive-save" style={styles.self} />
        </View>
      ) : null}

      <View style={styles.box} testID="lpd-docs">
        <Text style={styles.title}>Bills and receipts ({lp.attachments.length})</Text>
        {!lp.attachments.length ? <Text style={styles.muted}>No document yet. Attach the purchase bill.</Text> : null}
        {lp.attachments.map((a) => (
          <View key={a.id} style={styles.row} testID={`lpd-doc-${a.name}`}>
            <Text style={styles.text}>{DOC_KIND[a.kind]}: {a.name} · {Math.max(1, Math.ceil(a.size / 1024))} KB</Text>
            <View style={styles.row}>
              <Button title="Preview" variant="ghost" onPress={() => void show(a.id, a.name, false)} testID={`lpd-preview-${a.name}`} />
              <Button title="Download" variant="ghost" onPress={() => void show(a.id, a.name, true)} testID={`lpd-download-${a.name}`} />
            </View>
          </View>
        ))}
        {mayAddDoc ? (
          <>
            <ChoiceChips label="Add a document" value={docKind} onChange={(v) => setDocKind(v as LpDocKind)} options={kinds} testID="lpd-doc-kind" />
            <Button title="Attach file" variant="outline" onPress={() => void addDoc()} loading={busy === 'doc'} testID="lpd-attach" style={styles.self} />
          </>
        ) : null}
      </View>

      {mayPay ? (
        <View style={styles.box} testID="lpd-pay">
          <Text style={styles.title}>Payment status</Text>
          <ChoiceChips label="Mark as" value={payStatus || lp.paymentStatus} onChange={(v) => setPayStatus(v as PaymentStatus)} options={Object.keys(PAYMENT_STATUS).map((value) => ({ value, label: PAYMENT_STATUS[value as PaymentStatus] }))} testID="lpd-paystatus" />
          {payStatus && payStatus !== lp.paymentStatus ? (
            <Button title="Save payment status" onPress={() => void run('pay', () => localPurchaseApi.update(lp.id, { paymentStatus: payStatus, note: `Payment marked ${PAYMENT_STATUS[payStatus].toLowerCase()}` }), 'Payment status saved')} loading={busy === 'pay'} testID="lpd-pay-save" style={styles.self} />
          ) : null}
        </View>
      ) : null}

      <View style={styles.box} testID="lpd-history">
        <Text style={styles.title}>History</Text>
        {lp.history.map((h, i) => (
          <Text key={`${h.at}-${i}`} style={styles.text}>
            {formatDateTime(h.at)} · {h.action.replace('_', ' ')}{h.by ? ` by ${h.by.name}` : ''}{h.note ? ` · ${h.note}` : ''}
            {h.changes.length ? ` (${h.changes.map((c) => `${c.field}: ${String(c.old ?? '—')} → ${String(c.new ?? '—')}`).join(', ')})` : ''}
          </Text>
        ))}
      </View>
    </AppScreen>
  );
}

function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return <View style={styles.fact}><Text style={styles.factLabel}>{label}</Text><Text style={styles.factValue} testID={testID}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  next: { backgroundColor: '#EEF4FF', borderRadius: radius.md, padding: spacing.md, gap: 4 },
  nextText: { fontSize: 15, fontWeight: '700', color: colors.primaryDark },
  ok: { fontSize: 14, color: colors.success, fontWeight: '700' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fact: { flexGrow: 1, flexBasis: 200, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  factLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '700', textTransform: 'uppercase' },
  factValue: { fontSize: 15, color: colors.text, marginTop: 4 },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  title: { fontSize: 16, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  half: { flex: 1, minWidth: 140 },
  wide: { flex: 2, minWidth: 200 },
  text: { fontSize: 14, color: colors.text, flexShrink: 1 },
  muted: { fontSize: 13, color: colors.textMuted },
  self: { alignSelf: 'flex-start' },
});
