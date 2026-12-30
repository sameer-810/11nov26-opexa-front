import { formatNumber } from '../../shared/format';
import type { Blocker } from '../../shared/ui/Blockers';
import type { Requisition } from './types';

// What the request on screen already says: over the BOQ, material outside it, and a BOQ change still to be approved.
export function requisitionBlockers(req: Requisition): Blocker[] {
  if (req.status === 'rejected' || req.status === 'cancelled' || req.closedAt) return [];
  const waiting = req.status === 'pending_approval' || req.status === 'sent_back';
  return req.lines.filter((l) => l.status !== 'rejected').flatMap((l): Blocker[] => [
    ...(l.overBy > 0 ? [{ level: 'warning' as const, message: `${l.description}: ${formatNumber(l.overBy)} ${l.unit} more than the BOQ` }] : []),
    ...(l.newMaterial ? [{ level: 'warning' as const, message: `${l.description}: new material, not checked yet` }] : !l.workOrderItemId || l.billable === false ? [{ level: 'warning' as const, message: `${l.description}: not in the BOQ` }] : []),
    ...(l.variationId && waiting ? [{ level: 'warning' as const, message: `${l.description}: a BOQ change was asked for the extra quantity` }] : []),
  ]);
}
