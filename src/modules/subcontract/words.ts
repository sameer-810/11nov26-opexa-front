import type { ComponentProps } from 'react';
import type { StatusChip } from '../../shared/ui/StatusChip';
import { formatNumber } from '../../shared/format';
import { STAGE_LABEL, type Certificate, type Progress, type WorkOrder } from './subcontractApi';

type Chip = { label: string; tone: ComponentProps<typeof StatusChip>['tone'] };

const ENDED: Record<string, string> = { rejected: 'Rejected', sent_back: 'Sent Back', closed: 'Closed', cancelled: 'Cancelled' };

export const orderChip = (w: Pick<WorkOrder, 'status' | 'stage'>): Chip =>
  w.status === 'draft' ? { label: STAGE_LABEL[w.stage], tone: 'info' }
    : w.status === 'pending_approval' ? { label: 'Waiting For Approval', tone: 'warning' }
      : w.status === 'approved' ? { label: 'Approved', tone: 'success' } : { label: ENDED[w.status] ?? 'Closed', tone: 'neutral' };

export const billChip = (c: Pick<Certificate, 'status' | 'paymentStatus'>): Chip =>
  c.status === 'pending_approval' ? { label: 'Waiting For Approval', tone: 'warning' }
    : c.status !== 'approved' ? { label: ENDED[c.status] ?? 'Cancelled', tone: 'danger' }
      : c.paymentStatus === 'paid' ? { label: 'Paid', tone: 'success' } : c.paymentStatus === 'part_paid' ? { label: 'Part Paid', tone: 'info' } : { label: 'To Pay', tone: 'warning' };

export const workChip = (p: Pick<Progress, 'status'>): Chip =>
  p.status === 'approved' ? { label: 'Good', tone: 'success' }
    : p.status === 'verified' ? { label: 'Checked At Site', tone: 'info' }
      : p.status === 'correction_requested' ? { label: 'Sent Back', tone: 'danger' }
        : p.status === 'rejected' ? { label: 'Not Right', tone: 'danger' } : { label: 'To Check', tone: 'warning' };

export const isLive = (c: Pick<Certificate, 'status'>) => c.status === 'approved' || c.status === 'pending_approval';
export const toCheck = (p: Progress) => ['submitted', 'verified', 'correction_requested'].includes(p.status);
export const acceptedQty = (p: Progress) => p.approvedQty ?? p.verifiedQty ?? p.qty;

// Bills of one work order in the order they were made: Bill 1, Bill 2.
export const billsOf = <T extends Pick<Certificate, 'status' | 'number'>>(all: T[]) => all.filter(isLive).sort((a, b) => a.number.localeCompare(b.number));

// How much of the order is done: a quantity when every line has the same unit, otherwise a share.
export function doneWords(w: Pick<WorkOrder, 'lines' | 'progressPct'>, key: 'approvedQty' | 'enteredQty' = 'approvedQty') {
  const units = new Set(w.lines.map((l) => l.unit));
  if (units.size !== 1) return `${formatNumber(w.progressPct)}% done`;
  const sum = (k: 'approvedQty' | 'enteredQty' | 'qty') => formatNumber(w.lines.reduce((a, l) => a + l[k], 0));
  return `${sum(key)} of ${sum('qty')} ${[...units][0]}`;
}
export const workWords = (w: Pick<WorkOrder, 'lines'>) => (w.lines.length === 1 ? `${w.lines[0]!.description}, ${formatNumber(w.lines[0]!.qty)} ${w.lines[0]!.unit}` : `${w.lines[0]?.description ?? ''} and ${w.lines.length - 1} more`);
