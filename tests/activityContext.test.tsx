import { render, screen } from '@testing-library/react-native';
import { ActivityTimeline } from '../src/modules/activity/ActivityTimeline';
import type { ActivityEntry } from '../src/modules/activity/activityApi';

const entry = (over: Partial<ActivityEntry>): ActivityEntry => ({
  id: 'a1', entityType: 'boq_variation', entityId: 'v1', entityNumber: 'VAR-0001', action: 'requested', projectId: 'p1', project: null, workOrderItemId: null,
  user: { id: 'u1', name: 'Salman', role: 'engineer' }, at: '2026-11-30T10:00:00Z', changes: [{ field: 'status', old: null, new: 'pending_approval' }],
  approvalStatus: null, approverId: null, remarks: null, documentIds: [], ...over,
});

test('transaction history shows where it happened, what it came from, who must act and the status change', async () => {
  await render(<ActivityTimeline entries={[
    entry({ site: 'Ground Floor', source: { type: 'requisition', id: 'r1', number: 'MR-0003' } }),
    entry({ id: 'a2', entityType: 'stock_transfer', entityNumber: 'TRF-0001', action: 'dispatched', store: 'Central Store', assignedTo: 'Rizwan', changes: [{ field: 'status', old: 'approved', new: 'dispatched' }] }),
    entry({ id: 'a3', site: null, store: null, source: null }),
  ]} />);
  expect(screen.getByTestId('activity-a1')).toHaveTextContent(/BOQ variation VAR-0001.*Requested/);
  expect(screen.getByTestId('activity-a1-context')).toHaveTextContent('Site: Ground Floor · From: Material request MR-0003');
  expect(screen.getByTestId('activity-a1-change-0')).toHaveTextContent('Status: — → pending_approval');
  expect(screen.getByTestId('activity-a2-context')).toHaveTextContent('Store: Central Store · Assigned to: Rizwan');
  expect(screen.queryByTestId('activity-a3-context')).toBeNull();
});
