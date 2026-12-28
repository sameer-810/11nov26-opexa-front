import { render, screen } from '@testing-library/react-native';
import { requisitionApi } from '../src/modules/requisition/api/requisitionApi';
import { lifecycleOf, RequestHistory, RequestSteps, useTimeline } from '../src/modules/requisition/components/RequisitionTimeline';
import type { TimelineEvent } from '../src/modules/requisition/types';

const Tracker = () => { const t = useTimeline('r1', 'open'); return <><RequestSteps events={t.events} status="open" /><RequestHistory {...t} /></>; };
const by = { id: 'u1', name: 'Ravi', role: 'engineer' };
const ev = (type: TimelineEvent['type'], comment = '', challanId?: string): TimelineEvent => ({ type, at: '2026-12-01T10:00:00.000Z', by, comment, challanId });
const states = (events: TimelineEvent[], status?: Parameters<typeof lifecycleOf>[1]) => Object.fromEntries(lifecycleOf(events, status).map((s) => [s.key, s.state]));

describe('material request lifecycle (from the recorded history only)', () => {
  test('a request waiting for approval shows approval in progress and nothing after it', () => {
    expect(states([ev('created'), ev('submitted')], 'pending_approval')).toEqual({ created: 'done', approved: 'now', ordered: 'todo', dispatched: 'todo', received: 'todo' });
  });

  test('one level approved is not "approval completed" while the request still waits', () => {
    expect(states([ev('created'), ev('submitted'), ev('approved')], 'pending_approval').approved).toBe('now');
  });

  test('approved, ordered and delivered: each stage carries its reference; the next one is in progress', () => {
    const stages = lifecycleOf([ev('created'), ev('approved'), ev('ordered', 'PO-0007'), ev('dispatched', 'Lot 1 · challan C-9')], 'open');
    expect(stages.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done', 'now']);
    expect(stages[2].refs).toEqual(['PO-0007']);
    expect(stages[3].refs).toEqual(['Lot 1 · challan C-9']);
  });

  test('a cancelled delivery challan does not count as material received', () => {
    const events = [ev('created'), ev('approved'), ev('challan', 'DC-1', 'c1'), ev('challan_cancelled', 'DC-1: wrong', 'c1')];
    expect(states(events, 'open').received).not.toBe('done');
    expect(states([...events, ev('challan', 'DC-2', 'c2')], 'open').received).toBe('done');
  });

  test('a rejected request stops at approval; nothing later reads as in progress', () => {
    const s = lifecycleOf([ev('created'), ev('submitted'), ev('rejected')], 'rejected');
    expect(s.map((x) => x.state)).toEqual(['done', 'stopped', 'todo', 'todo', 'todo']);
    expect(s[1].label).toBe('Rejected');
  });

  test('a draft has not started its approval', () => {
    expect(states([ev('created')], 'draft').approved).toBe('todo');
  });
});

describe('lifecycle tracker on the request page', () => {
  test('shows each stage with its status, person and reference, above the full history', async () => {
    jest.spyOn(requisitionApi, 'timeline').mockResolvedValue([ev('created'), ev('approved'), ev('ordered', 'PO-0007')]);
    await render(<Tracker />);
    expect(await screen.findByTestId('req-stage-ordered')).toHaveTextContent(/Buy Or Send/);
    expect(screen.getByTestId('req-stage-ordered')).toHaveTextContent(/PO-0007/);
    expect(screen.getByTestId('req-stage-ordered')).toHaveTextContent(/Ravi/);
    expect(screen.getByLabelText(/On The Way.*, now$/)).toBeTruthy();
    expect(screen.getByLabelText(/At Site.*, still to come$/)).toBeTruthy();
    expect(screen.getByTestId('req-timeline')).toHaveTextContent(/History.*Asked.*Approved.*Ordered.*PO-0007/);
  });
});
