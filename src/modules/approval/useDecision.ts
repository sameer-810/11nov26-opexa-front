import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/apiClient';
import { formatNumber } from '../../shared/format';
import { stockPlanApi } from '../stockPlan/stockPlanApi';
import { projectApi } from '../project/api/projectApi';
import { approvalApi, type ApprovalLine, type ApprovalAction, type ApprovalDetail, type PendingApproval } from './api/approvalApi';
import { decisionsFor, draftsFor, type LineDraft } from './components/RequisitionLineDecisions';

const text = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

// One opened request: its details, what is chosen for each line, and the decision that is sent. onDone(message)
// runs after a decision, and when the request changed meanwhile (then with the reason).
export function useDecision(item: Pick<PendingApproval, 'id'> | null, onDone: (problem?: string, action?: ApprovalAction) => void) {
  const id = item?.id;
  const [detail, setDetail] = useState<ApprovalDetail | null>(null);
  const [drafts, setDrafts] = useState<Record<string, LineDraft>>({});
  const [plan, setPlan] = useState<Record<string, string>>({});
  const [comment, setComment] = useState('');
  const [asking, setAsking] = useState<'' | 'reject' | 'send_back'>('');
  const [problem, setProblem] = useState('');
  const [acting, setActing] = useState('');

  const load = useCallback(async (live: () => boolean) => {
    setDetail(null); setDrafts({}); setPlan({}); setComment(''); setAsking(''); setProblem('');
    if (!id) return;
    try {
      const d = await approvalApi.get(id);
      if (!live()) return;
      // A BOQ waiting for a decision is answered line by line too, so its lines come with it.
      if (d.status === 'pending' && d.details?.kind === 'boq_baseline' && d.projectId) {
        const view = await projectApi.boqView(d.projectId, d.details.boqId ?? undefined).catch(() => null);
        if (!live()) return;
        const lines = view?.lines.map((l): ApprovalLine => ({
          id: l.id, serialNo: l.serialNo, description: l.description, unit: l.unit, qtyRequested: l.quantity, qtyApproved: l.quantity, overBy: 0,
          status: l.review?.status ?? null, rejectReason: l.review?.reason ?? null, approvedEarlier: l.review?.status === 'approved',
        }));
        if (lines) d.details = { ...d.details, lines };
      }
      setDetail(d); setDrafts(draftsFor(d.details?.lines ?? []));
      if (d.status !== 'pending' || d.details?.kind !== 'requisition' || !d.details.requisitionId) return;
      // Store figures only help to decide: without them the request still opens.
      const stock = await stockPlanApi.get(d.details.requisitionId).catch(() => null);
      if (live() && stock?.lines) setPlan(Object.fromEntries(stock.lines.filter((l) => l.stockLink).map((l) => [l.requisitionLineId, [l.toIssue && `${formatNumber(l.toIssue)} from store`, l.toPurchase && `${formatNumber(l.toPurchase)} to buy`].filter(Boolean).join(', ')])));
    } catch (e) { if (live()) setProblem(text(e, 'Could not open this request')); }
  }, [id]);
  useEffect(() => { let on = true; void load(() => on); return () => { on = false; }; }, [load]);

  const act = async (action: ApprovalAction) => {
    if (!id) return;
    if (action !== 'approve' && !comment.trim()) return setProblem('Write the reason first');
    const d = detail?.details;
    const lines = action === 'approve' ? decisionsFor(d?.lines ?? [], drafts) : [];
    if (typeof lines === 'string') return setProblem(lines);
    setActing(action); setProblem('');
    try {
      await approvalApi.act(id, action, comment.trim() || undefined, lines.length ? lines : undefined, d?.kind === 'boq_variation' ? d.revision : undefined);
      onDone(undefined, action);
    } catch (e) {
      setProblem(text(e, 'Try again'));
      if (e instanceof ApiError && e.code === 'STALE_REVISION') onDone(e.message);
    } finally { setActing(''); }
  };

  const asked = (detail?.details?.lines ?? []).filter((l) => l.status !== 'rejected' && !l.approvedEarlier);
  const rejected = asked.filter((l) => drafts[l.id] && drafts[l.id]!.rejectReason !== null).length;
  // One button for the whole request until a line is rejected; then it says exactly what will be saved.
  const approveTitle = rejected ? (rejected === asked.length ? `Reject ${rejected}` : `Approve ${asked.length - rejected}, Reject ${rejected}`) : asked.length > 1 ? `Approve All ${asked.length} Lines` : 'Approve';
  return { detail, drafts, setDraft: (lineId: string, d: LineDraft) => { setProblem(''); setDrafts((v) => ({ ...v, [lineId]: d })); }, plan, comment, setComment, asking, setAsking, problem, setProblem, acting, act, approveTitle };
}
export type Decision = ReturnType<typeof useDecision>;
