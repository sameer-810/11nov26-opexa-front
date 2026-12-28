import { useCallback, useEffect, useState } from 'react';
import { variationApi } from '../../variation/variationApi';
import type { Variation } from '../../variation/types';
import type { BoqSummary, BoqViewLine } from '../types';

const STATE: Record<string, string> = { approved: 'approved', rejected: 'rejected' };

// A variation-only item (not in the tender) as the sheet shows it: no tendering quantity or amount, its quantity under
// Variation. A row still being typed already holds its quantity there.
export function asVariationItem(l: BoqViewLine, typing: boolean): BoqViewLine {
  const qty = typing ? l.variationQty ?? 0 : l.quantity + (l.variationQty ?? 0);
  return {
    ...l, tendered: false, quantity: 0, amount: 0, variationQty: qty,
    ...(l.rate === undefined ? {} : { variationAmount: Math.round(qty * l.rate * 100) / 100 }),
    variationRemark: typing ? 'New variation item' : [`Variation item, ${STATE[l.approvalStatus ?? ''] ?? 'pending approval'}`, l.variationRemark].filter(Boolean).join('; '),
  };
}

// The server counts an approved variation item in the contract (tender) total. On the sheet it belongs under Variation,
// so it is moved there for display; the revised total, and the project's value, stay as they are.
export function underVariation(summary: BoqSummary | undefined, lines: BoqViewLine[]): BoqSummary | undefined {
  if (!summary) return summary;
  const extra = lines.filter((l) => l.tendered === false && l.approvalStatus === 'approved');
  const qty = extra.reduce((s, l) => s + l.quantity, 0);
  const amount = extra.reduce((s, l) => s + (l.amount ?? 0), 0);
  const move = (f: BoqSummary['tender'], sign: 1 | -1) => ({ qty: f.qty + sign * qty, ...(f.amount === undefined ? {} : { amount: f.amount + sign * amount }) });
  return { ...summary, tender: move(summary.tender, -1), variation: move(summary.variation, 1) };
}

// This person's variation quantities that are saved but not sent for approval, one per BOQ line.
export function useMyVariationDrafts(projectId: string, userId: string | undefined, on: boolean) {
  const [drafts, setDrafts] = useState<Variation[]>([]);
  const reload = useCallback(async () => {
    if (!on) return;
    const all = await variationApi.list(projectId, 'open').catch(() => null);
    if (all) setDrafts(all.filter((v) => v.status === 'draft' && v.type !== 'changed' && v.requestedBy?.id === userId && !v.requisition));
  }, [projectId, userId, on]);
  useEffect(() => { void reload(); }, [reload]);
  return { drafts, reload };
}
