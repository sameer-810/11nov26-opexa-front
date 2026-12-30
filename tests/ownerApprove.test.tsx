import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ledgerApi, type LedgerRow } from '../src/modules/costing/costingApi';
import { useCostRows } from '../src/modules/costing/CostRows';
import { requisitionBlockers } from '../src/modules/requisition/blockers';
import type { Requisition } from '../src/modules/requisition/types';
import { AskedAbove } from '../src/shared/ui/AskedAbove';
import { Blockers } from '../src/shared/ui/Blockers';

let mockRole = 'owner';
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u', role: mockRole, permissions: [] } }) }));
beforeEach(() => { mockRole = 'owner'; jest.restoreAllMocks(); });

test('nobody is "asked above" for the owner; other roles keep the line', async () => {
  await render(<AskedAbove testID="asked" />);
  expect(screen.queryByTestId('asked')).toBeNull();
  mockRole = 'director';
  await render(<AskedAbove testID="asked" />);
  expect(screen.getByTestId('asked')).toBeTruthy();
});

test('blockers show what a request already says, errors first', async () => {
  const line = { description: 'Cable', unit: 'm', overBy: 5, workOrderItemId: null, billable: true, newMaterial: false, variationId: 'v1', status: null };
  const items = requisitionBlockers({ status: 'pending_approval', lines: [line] } as unknown as Requisition);
  expect(items.map((x) => x.message)).toEqual(['Cable: 5 m more than the BOQ', 'Cable: not in the BOQ', 'Cable: a BOQ change was asked for the extra quantity']);
  await render(<Blockers items={[...items, { level: 'error', message: 'Stop' }]} />);
  expect(screen.getAllByText(/^(Problem|Check):/)[0]).toHaveTextContent('Problem: Stop');
});

const Rows = () => {
  const c = useCostRows('p1', true, () => undefined, 'cost');
  return <><Text>rows</Text>{c.actions({ source: 'manual', entryId: 'e1', status: 'draft' } as LedgerRow)}{c.windows}</>;
};

test.each([['submitted', 1], ['approved', 0]])('owner approves a draft cost in one press (sent comes back %s)', async (status, approvals) => {
  const submit = jest.spyOn(ledgerApi, 'submit').mockResolvedValue({ status } as never);
  const approve = jest.spyOn(ledgerApi, 'approve').mockResolvedValue({ status: 'approved' } as never);
  await render(<Rows />);
  await fireEvent.press(screen.getByTestId('cost-approve-e1'));
  await waitFor(() => expect(submit).toHaveBeenCalled());
  await waitFor(() => expect(approve).toHaveBeenCalledTimes(approvals));
});
