// How the server's variation figures show on the sheet. Variation Qty is the line's NEW TOTAL: the pending total while a
// variation waits (draft, sent, sent back), else the approved revised total, else nothing.
import { formatMoney } from '../../../shared/format';
import type { BoqViewLine, PendingStatus } from '../types';

const PENDING: Record<PendingStatus, string> = { draft: 'Draft, not sent', pending_approval: 'Pending approval', sent_back: 'Sent back' };

// A total that does not count yet: the amount, how far it is from the approved one, and that it is pending.
export const pendingMoney = (total: number, approved: number) =>
  `${formatMoney(total)} (${total < approved ? '−' : '+'}${formatMoney(Math.abs(total - approved))}) Pending`;

export function toSheetLine(l: BoqViewLine): BoqViewLine {
  const extra = l.tendered === false;
  const changed = Boolean(l.netVariationQty || l.netVariationAmount || l.hasVariation);
  const state = l.pendingStatus ? PENDING[l.pendingStatus] : '';
  const item = extra ? `Variation item, ${l.approvalStatus === 'approved' || l.approvalStatus === 'rejected' ? l.approvalStatus : 'pending approval'}` : '';
  return {
    ...l,
    ...(l.review ? { reviewText: l.review.status === 'approved' ? 'Approved already' : `Rejected: ${l.review.reason}` } : {}),
    // A variation-only item has nothing under Tendering.
    ...(extra ? { quantity: 0, ...(l.amount === undefined ? {} : { amount: 0 }) } : {}),
    variationQty: l.pendingStatus ? l.pendingRevisedQty ?? null : l.netVariationQty || l.hasVariation ? l.revisedQty ?? null : null,
    // No rate means no price access: the sheet then has no money at all.
    ...(l.rate === undefined ? {} : { variationAmount: l.pendingStatus ? l.pendingRevisedAmount ?? null : changed ? l.revisedAmount ?? null : null }),
    variationRemark: [item || (state && `Pending: ${state.toLowerCase()}`), l.pendingStatus ? l.pendingRemark : '', l.variationRemark].filter(Boolean).join('; '),
  };
}
