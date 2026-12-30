import type { MaterialReturn } from '../material/types';
import type { Transfer } from '../inventory/types';
import type { LotToReceive } from '../receiving/api/receivingApi';
import type { DeliveryChallan } from './types';

export type ChallanKind = 'lot' | 'site' | 'transfer' | 'return';
export type ChallanRow = {
  key: string; kind: ChallanKind; id: string; projectId: string; testID: string; number: string; sub: string; from: string; to: string; items: number; date: string;
  why: 'Received After Order' | 'Project To Main Store'; status: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
};
type Named = { id: string; name: string }[];

const num = (n: number) => Number(n.toFixed(3));
const short = (n: number) => ({ status: `${num(n)} Short`, tone: 'danger' as const });
const SITE = { pending_confirmation: { status: 'To Confirm', tone: 'warning' }, active: { status: 'Received', tone: 'success' }, cancelled: { status: 'Cancelled', tone: 'neutral' } } as const;

// Every paper that moves with material in one list, newest first: supplier lots, challans made at site, what the main
// store sent, and what project stores sent back.
export function challanRows(d: { lots: LotToReceive[]; challans: DeliveryChallan[]; transfers: Transfer[]; returns: MaterialReturn[]; projects: Named }): ChallanRow[] {
  const name = (id: string, known?: string | null) => known ?? d.projects.find((p) => p.id === id)?.name ?? 'Project';
  // A challan written at site also makes a lot; it is one paper, so it shows once.
  const written = new Set(d.challans.filter((c) => c.status === 'active' && c.vendorChallanNo).map((c) => `${c.projectId} ${c.vendorChallanNo}`));
  const rows: ChallanRow[] = [
    ...d.lots.filter((l) => !written.has(`${l.projectId} ${l.challanNo}`)).map((l): ChallanRow => {
      const less = l.lines.reduce((n, x) => n + (x.qtyShort ?? 0), 0);
      const state = l.status === 'in-transit' ? { status: 'On The Way', tone: 'warning' as const } : less > 0 ? short(less) : { status: 'Received', tone: 'success' as const };
      return { key: `l${l.id}`, kind: 'lot', id: l.id, projectId: l.projectId, testID: `challan-lot-${l.lotNo}`, number: l.challanNo || `Delivery ${l.lotNo}`, sub: `Delivery ${l.lotNo} of ${l.poNumber ?? 'an order'}`, from: l.vendorName ?? 'Supplier', to: name(l.projectId, l.projectName), items: l.lines.length, date: l.dispatchDate, why: 'Received After Order', ...state };
    }),
    ...d.challans.map((c): ChallanRow => ({ key: `c${c.id}`, kind: 'site', id: c.id, projectId: c.projectId, testID: `dc-${c.number}`, number: c.number, sub: [c.requisitionNumber, c.vendorChallanNo && `their challan ${c.vendorChallanNo}`].filter(Boolean).join(', '), from: c.supplierName || 'Main Store', to: name(c.projectId, c.projectName), items: c.lines.length, date: c.date, why: 'Received After Order', ...SITE[c.status] })),
    ...d.transfers.filter((t) => t.to.kind === 'site' && t.dispatchedAt).map((t): ChallanRow => {
      const less = t.lines.reduce((n, l) => n + l.qtyShort + l.qtyDisputed, 0);
      const state = ['dispatched', 'partially_received'].includes(t.status) ? { status: 'On The Way', tone: 'warning' as const } : less > 0 ? short(less) : { status: 'Received', tone: 'success' as const };
      return { key: `t${t.id}`, kind: 'transfer', id: t.id, projectId: t.to.id, testID: `challan-${t.number}`, number: t.challanNo || t.number, sub: t.issueNo || t.reason, from: 'Main Store', to: name(t.to.id), items: t.lines.length, date: t.dispatchedAt ?? t.createdAt, why: 'Received After Order', ...state };
    }),
    ...d.returns.filter((r) => r.type === 'store' && (r.dispatchedAt || r.flow !== 'routed')).map((r): ChallanRow => {
      const state = r.status === 'dispatched' ? { status: 'On The Way', tone: 'warning' as const } : r.status === 'discrepancy' ? short(r.lines.reduce((n, l) => n + (l.qtyDispatched ?? l.qty) - (l.qtyReceived ?? 0), 0))
        : r.status === 'pending' ? { status: 'To Count', tone: 'warning' as const } : r.status === 'rejected' ? { status: 'Rejected', tone: 'neutral' as const } : { status: 'Received', tone: 'success' as const };
      return { key: `r${r.id}`, kind: 'return', id: r.id, projectId: r.projectId, testID: `challan-${r.number}`, number: r.challanNo || r.number, sub: 'Return Challan', from: name(r.projectId, r.projectName), to: r.warehouseName ?? 'Main Store', items: r.lines.length, date: r.dispatchedAt ?? r.createdAt, why: 'Project To Main Store', ...state };
    }),
  ];
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}
