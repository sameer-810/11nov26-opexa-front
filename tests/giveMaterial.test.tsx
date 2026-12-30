import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { GiveMaterial } from '../src/modules/material/components/GiveMaterial';
import { materialApi } from '../src/modules/material/api/materialApi';
import type { ProjectStore } from '../src/modules/material/types';
import { IssueSheet, issueGrid } from '../src/modules/requisition/components/IssueSheet';
import type { IssueSheet as Sheet } from '../src/modules/requisition/types';
import * as outbox from '../src/shared/offline/outbox';

jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u1', name: 'Imran Shaikh' } }) }));

const store: ProjectStore = {
  projectId: 'p1', canGive: true, contractors: ['Own Team', 'Cool Fix Team'],
  items: [{ workOrderItemId: 'w1', serialNo: '3.2', description: 'Cassette Unit, 2.0 TR', unit: 'Nos', came: 8, returned: 0, given: 3, inStore: 5, boqQty: 10, executionQty: 3, leftInBoq: 7, lastGiven: null, requests: [{ id: 'r1', number: 'MR-011', lineId: 'l1', left: 5, nextIssue: 2 }] }],
};
const issue = (id: string, qty: number, person: string, leftInStore: number, leftInBoq: number) => ({ id, qty, person, contractor: 'Own Team', mobile: '', at: '2026-12-25T05:50:00.000Z', note: '', givenBy: 'Imran Shaikh', leftInStore, leftInBoq });
const sheet: Sheet = {
  requisitionId: 'r1', number: 'MR-011', projectId: 'p1', closed: false, lots: [{ no: 1, date: '2026-12-18T05:00:00.000Z', ref: 'DC-1' }, { no: 2, date: '2026-12-22T05:00:00.000Z', ref: 'DC-2' }], issueCount: 2,
  lines: [{ lineId: 'l1', workOrderItemId: 'w1', serialNo: '3.2', description: 'Cassette Unit', unit: 'Nos', ordered: 10, lots: [5, 3], received: 8, issues: [issue('a', 3, 'Mahesh Yadav', 2, 7), issue('b', 4, 'Ajay More', 1, 3)], given: 7, leftInStore: 1, boqQty: 10, executionQty: 7, leftInBoq: 3, canGive: true }],
};

const open = async () => {
  jest.spyOn(materialApi, 'store').mockResolvedValue(store);
  const send = jest.spyOn(outbox, 'submitOrQueue').mockResolvedValue({ queued: false, data: {} } as never);
  const onGiven = jest.fn();
  await render(<GiveMaterial projectId="p1" itemId="w1" onClose={jest.fn()} onGiven={onGiven} />);
  await screen.findByTestId('give-qty');
  return { send, onGiven };
};
afterEach(() => jest.restoreAllMocks());

test('giving material names the next issue, shows what changes, and is sent against the request', async () => {
  const { send, onGiven } = await open();
  expect(screen.getByTestId('give-note')).toHaveTextContent(/Issue 2 in MR-011/);
  await fireEvent.changeText(screen.getByTestId('give-qty'), '4');
  for (const t of ['5 to 1 Nos', '3 to 7 Nos', '7 to 3 Nos']) expect(screen.getByText(t)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('give-person'), 'Ajay More');
  await fireEvent.changeText(screen.getByTestId('give-ack'), 'Ajay More');
  await fireEvent.press(screen.getByTestId('give-save'));
  await waitFor(() => expect(onGiven).toHaveBeenCalledWith('4 Nos given to Ajay More, Own Team. Saved as Issue 2 in MR-011.'));
  expect(send.mock.calls[0].slice(1, 4)).toEqual(['POST', '/projects/p1/usage', expect.objectContaining({ requisitionId: 'r1', contractorName: 'Own Team', issuedToName: 'Ajay More', acknowledgedBy: 'Ajay More', lines: [{ workOrderItemId: 'w1', qty: 4 }] })]);
});

test('a missing name or more than what is left is stopped before anything is sent', async () => {
  const { send } = await open();
  await fireEvent.changeText(screen.getByTestId('give-qty'), '6');
  await fireEvent.press(screen.getByTestId('give-save'));
  expect(screen.getByText('Only 5 Nos can be given')).toBeTruthy();
  expect(screen.getByText('Write who is taking it')).toBeTruthy();
  expect(send).not.toHaveBeenCalled();
  // Plus stops at what is in the store.
  await fireEvent.changeText(screen.getByTestId('give-qty'), '4.5');
  await fireEvent.press(screen.getByTestId('give-more'));
  expect(screen.getByTestId('give-qty')).toHaveProp('value', '5');
});

test('trying again after a failure uses the same key, so one issue is saved', async () => {
  const { send } = await open();
  await fireEvent.changeText(screen.getByTestId('give-qty'), '1');
  await fireEvent.changeText(screen.getByTestId('give-person'), 'Ajay More');
  await fireEvent.changeText(screen.getByTestId('give-ack'), 'Ajay More');
  send.mockRejectedValueOnce(new Error('timeout'));
  await fireEvent.press(screen.getByTestId('give-save'));
  await screen.findByTestId('give-problem');
  await fireEvent.press(screen.getByTestId('give-save'));
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls[1][4]).toBe(send.mock.calls[0][4]);
});

test('the request shows Issue 1 and Issue 2 with who, how much and what is left, and Give opens the next', async () => {
  const onGive = jest.fn();
  await render(<IssueSheet sheet={sheet} onGive={onGive} />);
  expect(screen.getByTestId('issue-3.2-1')).toHaveTextContent(/3 Nos.*Mahesh Yadav/);
  expect(screen.getByTestId('issue-3.2-2')).toHaveTextContent(/4 Nos.*Ajay More/);
  await fireEvent.press(screen.getByTestId('issue-give-3.2'));
  expect(onGive).toHaveBeenCalledWith('w1');
  const g = issueGrid(sheet);
  expect(g.rows[0]).toHaveLength(g.head.length);
  expect(g.head).toEqual(expect.arrayContaining(['Delivery 2', 'Issue 2 Given To', 'Execution Qty', 'Left In BOQ']));
});
