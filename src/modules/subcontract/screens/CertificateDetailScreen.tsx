import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { AttachmentList, pickAttachment } from '../../requisition/components/Attachments';
import { openPrint } from '../../invoice/invoiceApi';
import { s, useAction, useData } from '../../inventory/ui';
import { PAY_MODE, subcontractApi, type CertLineCum, type Payment } from '../subcontractApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SubcontractCertificate'>;
const PAY_TONE = { unpaid: 'warning', part_paid: 'info', paid: 'success' } as const;

// P4: the subcontractor bill - contract / previous / this bill / cumulative per line, GST and TDS, the
// subcontractor's own invoice reference, bill attachments, payments with mode, proof and a printable voucher.
export function CertificateDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const finance = can(user, PERMS.SUPPLIER_INVOICE_VERIFY) || can(user, PERMS.PROJECT_MANAGE);
  const fetcher = useCallback(() => subcontractApi.certificate(id), [id]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [pay, setPay] = useState({ amount: '', reference: '', mode: 'bank' as Payment['mode'] });
  const back = () => navigation.navigate('Subcontract');
  const record = () => run('pay', async () => { const a = parseNumber(pay.amount); if (!a || a <= 0) throw new Error('Enter the amount'); await subcontractApi.pay(id, a, pay.reference.trim() || undefined, pay.mode); setPay({ amount: '', reference: '', mode: 'bank' }); });
  const proof = (i: number) => run(`proof-${i}`, async () => { const f = await pickAttachment(); if (f) await subcontractApi.addPaymentProof(id, i, f); });
  const voucher = (i: number) => run(`v-${i}`, async () => openPrint((await subcontractApi.voucherLink(id, i)).url));
  const bill = () => run('bill', async () => { const f = await pickAttachment(); if (f) await subcontractApi.addCertificateAttachment(id, f, 'Subcontractor bill'); });
  const print = () => run('print', async () => openPrint((await subcontractApi.certificatePrintLink(id)).url));
  const columns: Column<CertLineCum>[] = [
    { key: 'item', label: 'Item', width: 240, render: (l) => l.description },
    { key: 'contract', label: 'Contract', width: 110, align: 'right', render: (l) => `${formatNumber(l.contractQty)} ${l.unit}` },
    { key: 'prev', label: 'Previous bills', width: 110, align: 'right', render: (l) => formatNumber(l.previousQty) },
    { key: 'this', label: 'This bill', width: 100, align: 'right', render: (l) => formatNumber(l.qty) },
    { key: 'cum', label: 'Cumulative', width: 110, align: 'right', render: (l) => formatNumber(l.cumulativeQty) },
    { key: 'rate', label: 'Rate', width: 100, align: 'right', render: (l) => formatMoney(l.rate) },
    { key: 'amt', label: 'This bill ₹', width: 120, align: 'right', render: (l) => formatMoney(l.amount), total: (rows) => formatMoney(rows.reduce((a, r) => a + r.amount, 0)) },
    { key: 'cumAmt', label: 'Cumulative ₹', width: 130, align: 'right', render: (l) => formatMoney(l.cumulativeAmount) },
  ];
  return (
    <AppScreen title={data ? data.number : 'Certificate'} subtitle={data ? `${data.workOrderNumber} · ${data.status.replace('_', ' ')}${data.invoiceNo ? ` · subcontractor bill ${data.invoiceNo}${data.invoiceDate ? ` of ${formatDate(data.invoiceDate)}` : ''}` : ''}` : undefined} onBack={back} testID="cert-detail" crumbs={[{ label: 'Subcontractors', onPress: back }, { label: data?.number ?? '…' }]}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      {data ? (
        <View style={s.list}>
          <View style={s.row}>
            {data.paymentStatus ? <StatusChip label={data.paymentStatus.replace('_', ' ')} tone={PAY_TONE[data.paymentStatus]} testID="cert-paystatus" /> : <StatusChip label={data.status.replace('_', ' ')} tone="warning" />}
            <Text style={s.muted} testID="cert-cum">Contract {formatMoney(data.contractValue)} · previous bills {formatMoney(data.previousGross)} · with this bill {formatMoney(data.cumulativeGross)}</Text>
            <Button title="Print / PDF" variant="outline" onPress={print} loading={busy === 'print'} testID="cert-print" />
          </View>
          <DataTable exportName="Certificate lines" columns={columns} rows={data.lines} keyOf={(l) => l.lineId} testID="cert-lines" empty="No measured work on this bill." />
          {data.extraLines.map((x, i) => <Text key={i} style={s.muted} testID={`cert-extra-${i}`}>{x.description} (lump sum): {formatMoney(x.amount)}</Text>)}
          <View style={s.card} testID="cert-totals">
            <Text style={s.title}>Gross (before GST) {formatMoney(data.gross)}</Text>
            {data.gstAmount ? <Text style={s.muted}>Add GST {data.gstPct}%: {formatMoney(data.gstAmount)}</Text> : null}
            <Text style={s.muted}>Less retention {formatMoney(data.retention)} · advance recovery {formatMoney(data.advanceRecovery)}{data.tdsAmount ? ` · TDS ${data.tdsPct}% ${formatMoney(data.tdsAmount)}` : ''}{data.otherDeductions.map((d) => ` · ${d.label} ${formatMoney(d.amount)}`).join('')}</Text>
            <Text style={s.number}>Net payable {formatMoney(data.net)} · paid {formatMoney(data.paid)} · outstanding {formatMoney(data.outstanding)}</Text>
          </View>

          <Text style={s.title}>Subcontractor's bill and attachments</Text>
          <AttachmentList items={data.documents.map((d) => ({ ...d, name: d.label ? `${d.label} · ${d.name}` : d.name }))} onError={setProblem} fetchFile={(a) => subcontractApi.certificateAttachment(id, a.id)} />
          {finance ? <Button title="Attach bill / document" variant="outline" onPress={bill} loading={busy === 'bill'} testID="cert-attach" style={s.self} /> : null}

          <Text style={s.title}>Payments</Text>
          {data.payments.map((p) => (
            <View key={p.index} style={s.row} testID={`cert-pay-${p.index}`}>
              <Text style={[s.muted, s.cell]}>{formatDate(p.date)} · {formatMoney(p.amount)} by {PAY_MODE[p.mode]}{p.reference ? ` · ${p.reference}` : ''}{p.proofId ? ' · proof attached' : ''}</Text>
              {finance && !p.proofId ? <Button title="Attach proof" variant="ghost" onPress={() => proof(p.index)} loading={busy === `proof-${p.index}`} testID={`cert-proof-${p.index}`} /> : null}
              <Button title="Voucher" variant="ghost" onPress={() => voucher(p.index)} testID={`cert-voucher-${p.index}`} />
            </View>
          ))}
          {!data.payments.length ? <Text style={s.muted}>No payments yet.</Text> : null}
          {finance && data.outstanding > 0 ? (
            <View style={s.form} testID="cert-payform">
              <ChoiceChips label="Mode" options={(Object.keys(PAY_MODE) as Payment['mode'][]).map((m) => ({ value: m, label: PAY_MODE[m] }))} value={pay.mode} onChange={(v) => setPay({ ...pay, mode: v as Payment['mode'] })} testID="cert-pay-mode" />
              <View style={s.row}>
                <View style={s.cell}><TextField label={`Amount (up to ${formatMoney(data.outstanding)})`} value={pay.amount} onChangeText={(v) => setPay({ ...pay, amount: v })} keyboardType="decimal-pad" testID="cert-pay-amount" /></View>
                <View style={s.cell}><TextField label="Reference (UTR / cheque no.)" value={pay.reference} onChangeText={(v) => setPay({ ...pay, reference: v })} testID="cert-pay-ref" /></View>
              </View>
              <Button title="Record payment" onPress={record} loading={busy === 'pay'} testID="cert-pay-save" style={s.self} />
            </View>
          ) : null}
        </View>
      ) : null}
    </AppScreen>
  );
}
