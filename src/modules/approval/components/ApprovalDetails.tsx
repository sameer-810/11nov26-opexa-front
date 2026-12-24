import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../../../shared/designSystem';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import type { ApprovalDetail } from '../api/approvalApi';
import { SupplierPaymentApprovalDetails } from '../../supplierPayment/components/SupplierPaymentApprovalDetails';
import { LocalPurchaseApprovalDetails } from '../../localPurchase/components/LocalPurchaseApprovalDetails';
import type { LocalPurchase } from '../../localPurchase/types';
import type { ClosureException } from '../../project/types';
import type { Variation } from '../../variation/types';

// What the approver decides on, per kind of request.
export function ApprovalDetails({ d, onOpenLp }: { d: ApprovalDetail['details']; onOpenLp?: (id: string) => void }) {
  if (!d) return null;
  if (d.kind === 'closure_exception') {
    const ex = d as unknown as ClosureException & { projectCode?: string; projectName?: string };
    return (
      <View style={styles.gap} testID="approval-closure-exception">
        <Text style={styles.text}>Close {ex.projectCode} {ex.projectName} with {ex.leftovers.length} item(s) left. Nothing is written off.</Text>
        <Text style={styles.text}>Reason: {ex.reason}{ex.remarks ? ` · ${ex.remarks}` : ''} · responsible: {ex.responsible?.name ?? '—'} · {ex.documents} document(s)</Text>
        {ex.leftovers.map((l) => <Text key={l.key} style={styles.text}>• {l.description}{l.qty ? `: ${formatNumber(l.qty)} ${l.unit}` : ''}{l.location ? ` at ${l.location}` : ''}{l.custodian ? ` (with ${l.custodian})` : ''}</Text>)}
      </View>
    );
  }
  if (d.kind === 'boq_variation') {
    const v = d as unknown as Variation & { projectCode?: string; projectName?: string };
    return (
      <View style={styles.gap} testID="approval-variation">
        {(v.revision ?? 1) > 1 ? <Text style={styles.text} testID="approval-variation-revision">Revision {v.revision}: changed after it was first sent. You are deciding this latest revision; earlier requests are superseded.</Text> : null}
        <Text style={styles.text}>{v.projectCode} {v.projectName} · S.No {v.serialNo} {v.description}: +{formatNumber(v.extraQty)} {v.unit} over the approved {formatNumber(v.boqQty)}{v.approvedBefore ? ` (approved extra so far ${formatNumber(v.approvedBefore)})` : ''}</Text>
        <Text style={styles.text}>Why: {v.reason}{v.requisition ? ` · raised by material request ${v.requisition.number}` : ''} · by {v.requestedBy?.name ?? '—'}</Text>
        <Text style={styles.text}>The approved BOQ quantity stays as it is; once approved this extra may be requested, bought and billed.</Text>
      </View>
    );
  }
  if (d.kind === 'boq_revision' || d.kind === 'additional_work') {
    return (
      <View style={styles.gap} testID="approval-boq-change">
        <Text style={styles.text}>{d.projectCode} {d.projectName} · {d.kind === 'boq_revision' ? `Tender BOQ revision ${d.revisionNo}` : 'Additional (non-tendered) work'}</Text>
        <Text style={styles.text}>Why: {d.reason || '—'}{d.clientApprovalRef ? ` · client reference ${d.clientApprovalRef}` : ''}</Text>
        {d.boqChanges?.map((c, i) => {
          const a = c.after;
          if (!a) return null;
          const qty = c.before && c.before.quantity !== a.quantity ? `quantity ${formatNumber(c.before.quantity)} → ${formatNumber(a.quantity)} ${a.unit}` : `quantity ${formatNumber(a.quantity)} ${a.unit}`;
          const rate = a.rate === undefined ? '' : c.before && c.before.rate !== a.rate ? ` · rate ${formatMoney(c.before.rate ?? 0)} → ${formatMoney(a.rate)}` : ` · rate ${formatMoney(a.rate)}`;
          const value = a.rate === undefined ? '' : ` · value ${c.before ? `${formatMoney(c.before.quantity * (c.before.rate ?? 0))} → ` : ''}${formatMoney(a.quantity * a.rate)}`;
          return <Text key={i} style={styles.text}>• {c.before ? 'Change' : 'New line'} S.No {a.serialNo} {a.description}: {qty}{rate}{value}</Text>;
        })}
        <Text style={styles.text}>The approved BOQ and the contract value stay as they are until this is approved.</Text>
      </View>
    );
  }
  if (d.kind === 'local_purchase') { const lp = d as unknown as LocalPurchase; return <LocalPurchaseApprovalDetails d={lp} onOpen={() => onOpenLp?.(lp.id)} />; }
  if (d.kind === 'supplier_selection') return <View style={styles.gap}><Text style={styles.text}>Why: {d.justification}</Text>{d.allocations?.map((a, i) => <Text key={i} style={styles.text}>S.No {a.serialNo} {a.description}: {formatNumber(a.qty)} {a.unit} from {a.vendorName} @ {formatMoney(a.rate)} = {formatMoney(a.amount)}{a.lowest ? '' : ' (not the lowest)'}</Text>)}</View>;
  if (d.kind === 'expense') return (
    <View style={styles.gap} testID="approval-expense">
      <Text style={styles.text}>{d.employee?.name} · {d.category} · {formatMoney(d.amount ?? 0)}</Text>
      <Text style={styles.text}>{formatDate(d.date)} · {d.projectCode ? `${d.projectCode} ${d.projectName}` : 'Office expense'}{d.billNo ? ` · bill ${d.billNo}` : ''}</Text>
      {d.note ? <Text style={styles.text}>{d.note}</Text> : null}
      {d.attachments?.length ? null : <Text style={styles.text}>No receipt attached (category needs none)</Text>}
    </View>
  );
  if (d.kind === 'over_receipt') return (
    <View style={styles.gap} testID="approval-over-receipt">
      <Text style={styles.text}>{d.poNumber} · Lot {d.lotNo} · challan {d.challanNo} · Reason: {d.reason}</Text>
      {d.excess?.map((l, i) => <Text key={i} style={styles.text}>S.No {l.serialNo} {l.description}: {formatNumber(l.qty)} {l.unit} extra (PO {l.ordered === null ? '—' : formatNumber(l.ordered)}) @ {formatMoney(l.rate)}</Text>)}
      <Text style={styles.text}>Approve to raise the PO and take it into stock; reject to return it to the supplier.</Text>
    </View>
  );
  if (d.kind === 'supplier_payment') return <SupplierPaymentApprovalDetails d={d} />;
  if (d.kind === 'early_billing') return <View style={styles.gap} testID="approval-early-billing"><Text style={styles.text}>{d.projectCode} {d.projectName} · {d.label}: {d.slab}</Text><Text style={styles.text}>Billing {formatMoney(d.amount ?? 0)} of the {formatMoney(d.planAmount ?? 0)} slab before it is marked complete. Reason: {d.reason}</Text></View>;
  if (d.kind === 'credit_note') return <View style={styles.gap} testID="approval-credit-note"><Text style={styles.text}>{d.label}: {d.noteKind === 'credit' ? 'credit' : 'debit'} note to {d.party} against {d.against}</Text>{d.noteLines?.map((l, i) => <Text key={i} style={styles.text}>{l.description}: {formatNumber(l.qty)} × {formatMoney(l.rate)} = {formatMoney(l.amount)} (GST {l.gstRate}%)</Text>)}<Text style={styles.text}>Taxable {formatMoney(d.taxable ?? 0)} + GST {formatMoney(d.gst ?? 0)} = {formatMoney(d.total ?? 0)}. Reason: {d.reason}</Text></View>;
  if (d.kind === 'attendance_correction') return <View style={styles.gap} testID="approval-attendance-correction"><Text style={styles.text}>{d.user?.name ?? 'Employee'} on {d.date}: {d.original ? `${d.original.checkIn} – ${d.original.checkOut ?? '—'}` : 'not checked in'} → {d.proposed?.checkIn} – {d.proposed?.checkOut}{d.projectCode ? ` at ${d.projectCode}` : d.proposed?.place === 'office' ? ' at office' : ''}</Text><Text style={styles.text}>Reason: {d.reason}</Text></View>;
  if (d.kind === 'po_revision') return <View style={styles.gap}><Text style={styles.text}>Reason: {d.reason}</Text>{d.changes?.map((c, i) => <Text key={i} style={styles.text}>{c.field}: {String(c.from ?? '—').slice(0, 10)} → {String(c.to ?? '—').slice(0, 10)}</Text>)}</View>;
  return (
    <View style={styles.gap}>
      <Text style={styles.text}>{[d.priority && `Priority ${d.priority}`, d.department, d.neededBy && `Required by ${formatDate(d.neededBy)}`].filter(Boolean).join(' · ')}</Text>
      {d.deliveryAddress ? <Text style={styles.text}>Deliver to: {d.deliveryAddress}</Text> : null}
      {d.note ? <Text style={styles.text}>Remarks: {d.note}</Text> : null}
    </View>
  );
}
const styles = StyleSheet.create({ gap: { gap: spacing.sm }, text: { color: colors.textMuted } });
