import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { brandName, formatDate, formatNumber } from '../../../shared/format';
import { Lines, Two } from '../../../shared/ui/page';
import type { ApprovalDetail } from '../api/approvalApi';
import { rupees } from '../words';
import { SupplierPaymentApprovalDetails } from '../../supplierPayment/components/SupplierPaymentApprovalDetails';
import { LocalPurchaseApprovalDetails } from '../../localPurchase/components/LocalPurchaseApprovalDetails';
import type { LocalPurchase } from '../../localPurchase/types';
import type { ClosureException } from '../../project/types';
import type { Variation } from '../../variation/types';

type Details = NonNullable<ApprovalDetail['details']>;
type Fact = { label: string; value: string | number; sub?: string };
// Amounts are left out by the server for people who may not see prices: no figure and no label then.
const money = (n: number | undefined) => (n === undefined ? undefined : rupees(n));
const moneyFact = (label: string, n: number | undefined): Fact[] => (n === undefined ? [] : [{ label, value: rupees(n) }]);
const qty = (n: number, unit: string) => `${formatNumber(n)} ${unit}`;
const show = (v: unknown) => (v == null || v === '' ? 'Empty' : /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? formatDate(String(v)) : String(v));
const FIELD: Record<string, string> = { expectedDate: 'Delivery Date', deliveryDate: 'Delivery Date', promisedDate: 'Delivery Date', deliveryAddress: 'Delivery Address', terms: 'Terms', paymentTerms: 'Payment Terms', vendorId: 'Supplier' };
const fieldName = (f: string) => FIELD[f] ?? f.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b[a-z]/g, (c) => c.toUpperCase());

// The facts of each kind of request, the words below them and the test id of the block.
function describe(d: Details): { facts: Fact[]; notes?: string[]; testID?: string } {
  switch (d.kind) {
    case 'closure_exception': {
      const ex = d as unknown as ClosureException & { projectName?: string };
      return {
        testID: 'approval-closure-exception', notes: [`Close ${brandName(ex.projectName)} with ${ex.leftovers.length} ${ex.leftovers.length === 1 ? 'item' : 'items'} left. Nothing is written off.`],
        facts: [{ label: 'Reason', value: [ex.reason, ex.remarks].filter(Boolean).join('. ') }, { label: 'Who Looks After It', value: ex.responsible?.name ?? 'Not chosen' }, { label: 'Papers Added', value: String(ex.documents) },
          ...ex.leftovers.map((l) => ({ label: l.description, sub: [l.location && `At ${l.location}`, l.custodian && `with ${l.custodian}`].filter(Boolean).join(', '), value: l.qty ? qty(l.qty, l.unit) : '' }))],
      };
    }
    case 'boq_variation': {
      const v = d as unknown as Variation & { variationLines?: Variation[] };
      const lines = v.variationLines ?? [v];
      const change = (l: Variation) => (l.extraQty > 0 ? `${qty(l.extraQty, l.unit)} More` : l.extraQty < 0 ? `${qty(-l.extraQty, l.unit)} Less` : 'No Change');
      return {
        testID: 'approval-variation', notes: ['The BOQ quantity stays as it is. After approval this extra may be asked for, bought and billed.', ...((v.revision ?? 1) > 1 ? [`Version ${v.revision}. It was changed after it was first sent, and this is the latest.`] : [])],
        facts: [...lines.map((l) => ({ label: l.description, sub: `${qty(l.boqQty, l.unit)} in BOQ${l.approvedBefore ? `, ${formatNumber(l.approvedBefore)} extra approved before` : ''}${lines.length > 1 ? `. ${l.reason}` : ''}`, value: change(l) })), ...(lines.length > 1 ? [] : [{ label: 'Why', value: v.reason }]), ...(v.requisition ? [{ label: 'Needed For', value: v.requisition.number }] : [])],
      };
    }
    case 'boq_revision':
    case 'additional_work':
      return {
        testID: 'approval-boq-change', notes: ['The BOQ and the project value stay as they are until this is approved.'],
        facts: [
          ...(d.boqChanges ?? []).flatMap((c) => {
            const { before: b, after: a } = c;
            if (!a) return [];
            const from = b && b.quantity !== a.quantity ? `${formatNumber(b.quantity)} → ` : '';
            const rate = a.rate === undefined ? '' : `Rate ${b && b.rate !== a.rate ? `${rupees(b.rate ?? 0)} → ` : ''}${rupees(a.rate)}, value ${b ? `${rupees(b.quantity * (b.rate ?? 0))} → ` : ''}${rupees(a.quantity * a.rate)}`;
            return [{ label: a.description, sub: [b ? '' : 'New line', rate].filter(Boolean).join(', '), value: `${from}${qty(a.quantity, a.unit)}` }];
          }),
          { label: 'Why', value: d.reason || 'Not written' }, ...(d.clientApprovalRef ? [{ label: 'Client Letter', value: d.clientApprovalRef }] : []),
        ],
      };
    case 'supplier_selection':
      return { facts: [...(d.allocations ?? []).map((a) => ({ label: a.description ?? '', sub: `${a.vendorName ?? ''}${a.rate === undefined ? '' : `, ${qty(a.qty, a.unit ?? '')} at ${rupees(a.rate)}`}${a.lowest ? '' : ', not the lowest price'}`, value: money(a.amount) ?? qty(a.qty, a.unit ?? '') })), { label: 'Why This Supplier', value: d.justification || 'Not written' }] };
    case 'expense':
      return {
        testID: 'approval-expense', notes: d.attachments?.length ? [] : ['No bill photo added. This type of voucher does not need one.'],
        facts: [{ label: 'Paid By', value: d.employee?.name ?? '' }, { label: 'For', value: d.category ?? '' }, ...moneyFact('Amount', d.amount), { label: 'Date', value: formatDate(d.date) }, { label: 'Project', value: d.projectName ? brandName(d.projectName) : 'Office' }, ...(d.billNo ? [{ label: 'Bill Number', value: d.billNo }] : []), ...(d.note ? [{ label: 'Note', value: d.note }] : [])],
      };
    case 'over_receipt':
      return {
        testID: 'approval-over-receipt', notes: ['Approve to keep the extra and add it to the order. Reject to send it back to the supplier.'],
        facts: [...(d.excess ?? []).map((l) => ({ label: l.description, sub: [l.ordered === null ? '' : `${formatNumber(l.ordered)} ordered`, l.rate === undefined ? '' : `rate ${rupees(l.rate)}`].filter(Boolean).join(', '), value: `${qty(l.qty, l.unit)} Extra` })), { label: 'Order', value: `${d.poNumber}, Lot ${d.lotNo}` }, { label: 'Challan', value: d.challanNo ?? '' }, { label: 'Reason', value: d.reason ?? '' }],
      };
    case 'early_billing':
      return { testID: 'approval-early-billing', facts: [{ label: d.label ?? 'Part Of The Bill', value: d.slab ?? '' }, ...moneyFact('Bill Now', d.amount), ...moneyFact('Full Part', d.planAmount), { label: 'Reason', value: d.reason ?? '' }], notes: ['This part of the work is not marked done yet.'] };
    case 'credit_note':
      return {
        testID: 'approval-credit-note',
        facts: [{ label: d.noteKind === 'credit' ? 'Credit Note To' : 'Debit Note To', value: d.party ?? '' }, { label: 'For Bill', value: d.against ?? '' }, ...(d.noteLines ?? []).map((l) => ({ label: l.description, sub: l.rate === undefined ? undefined : `${formatNumber(l.qty)} × ${rupees(l.rate)}, GST ${l.gstRate}%`, value: money(l.amount) ?? formatNumber(l.qty) })), ...moneyFact('Before GST', d.taxable), ...moneyFact('GST', d.gst), ...moneyFact('Total', d.total), { label: 'Reason', value: d.reason ?? '' }],
      };
    case 'attendance_correction':
      return {
        testID: 'approval-attendance-correction',
        facts: [{ label: d.user?.name ?? 'Employee', value: formatDate(d.date) }, { label: 'Now', value: d.original ? `${d.original.checkIn} to ${d.original.checkOut ?? 'not out'}` : 'Not checked in' }, { label: 'Change To', value: `${d.proposed?.checkIn} to ${d.proposed?.checkOut}` }, ...(d.projectName || d.proposed?.place === 'office' ? [{ label: 'Place', value: d.projectName ? brandName(d.projectName) : 'Office' }] : []), { label: 'Reason', value: d.reason ?? '' }],
      };
    case 'po_revision':
      return { facts: [...(d.changes ?? []).map((c) => ({ label: fieldName(c.field), value: `${show(c.from)} → ${show(c.to)}` })), { label: 'Reason', value: d.reason ?? '' }] };
    default:
      return { facts: [...(d.priority && d.priority !== 'normal' ? [{ label: 'Priority', value: fieldName(d.priority) }] : []), ...(d.neededBy ? [{ label: 'Needed By', value: formatDate(d.neededBy) }] : []), ...(d.deliveryAddress ? [{ label: 'Send To', value: d.deliveryAddress }] : []), ...(d.note ? [{ label: 'Note', value: d.note }] : [])] };
  }
}

// What the approver decides on, per kind of request.
export function ApprovalDetails({ d, onOpenLp }: { d: ApprovalDetail['details']; onOpenLp?: (id: string) => void }) {
  if (!d) return null;
  if (d.kind === 'local_purchase') { const lp = d as unknown as LocalPurchase; return <LocalPurchaseApprovalDetails d={lp} onOpen={() => onOpenLp?.(lp.id)} />; }
  if (d.kind === 'supplier_payment') return <SupplierPaymentApprovalDetails d={d} />;
  const { facts, notes, testID } = describe(d);
  if (!facts.length && !notes?.length) return null;
  // Long text goes under its label, short values at the end of the line.
  const long = facts.filter((f) => String(f.value).length > 34);
  return (
    <View style={styles.gap} testID={testID}>
      {facts.length > long.length ? <Lines items={facts.filter((f) => !long.includes(f))} /> : null}
      {long.map((f) => <Two key={f.label} title={f.label} sub={[f.sub, f.value].filter(Boolean).join(', ')} />)}
      {notes?.map((n) => <Text key={n} style={styles.text}>{n}</Text>)}
    </View>
  );
}
const styles = StyleSheet.create({ gap: { gap: 10 }, text: { fontSize: 15, lineHeight: 22, color: colors.text } });
