import type { Step } from '../../../shared/ui/page';
import { dayMonth } from '../../invoice/money';
import type { Lead } from '../salesApi';

// Enquiry, site visit, quotation, won. A step that was passed without a record is left out, not guessed.
export function leadSteps(lead: Lead, quoting = false): Step[] {
  const visit = lead.notes?.find((n) => n.text === 'Status: Site survey');
  const sent = lead.quotes?.map((q) => q.sentAt).filter(Boolean).sort().at(0);
  const won = lead.status === 'won';
  const visiting = lead.status === 'survey' && !quoting;
  const past = quoting || Boolean(sent) || ['quoted', 'negotiation', 'won', 'lost'].includes(lead.status);
  const steps: Step[] = [{ state: 'done', label: 'Enquiry', right: dayMonth(lead.createdAt, true) }];
  if (visit || visiting || !past) steps.push({ state: visiting ? 'now' : visit ? 'done' : 'later', label: 'Site Visit', right: dayMonth(visit?.at, true) });
  steps.push({ state: quoting || (past && !sent && !won) ? 'now' : sent || won ? 'done' : 'later', label: 'Quotation', right: quoting ? 'Now' : dayMonth(sent, true) });
  steps.push(lead.status === 'lost' ? { state: 'now', label: 'Lost', sub: lead.lostReason } : { state: won ? 'done' : sent && !quoting ? 'now' : 'later', label: 'Won', right: dayMonth(lead.wonAt, true), sub: won ? undefined : 'Becomes a project with this list as its BOQ' });
  return steps;
}
