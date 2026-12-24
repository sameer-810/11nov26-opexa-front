import * as RN from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { BoqGroupedTable } from '../src/modules/project/components/BoqGroupedTable';
import { VariationCard } from '../src/modules/variation/components/VariationCard';
import type { BoqSummary, BoqViewLine } from '../src/modules/project/types';
import type { Variation } from '../src/modules/variation/types';

const base = { projectId: 'p', billedQty: 0, overBoq: false, overBoqQty: 0, executedQty: 0, approvedQty: 0 };
const lines: BoqViewLine[] = [
  { ...base, id: 'a', serialNo: '1', itemCode: 'A-01', description: 'AC Unit 2 TR', unit: 'Nos', quantity: 10, rate: 50000, amount: 500000, variationQty: 2, variationAmount: 100000, variationRemark: 'VAR-0001 +2: Client asked', executionQty: 8, executionAmount: 400000, executionRemark: 'MS-0001 · Ground Floor', revisedQty: 12, balanceQty: 4 },
  { ...base, id: 'b', serialNo: '2', itemCode: 'A-02', description: 'AC Stand', unit: 'Nos', quantity: 10, rate: 1500, amount: 15000, variationQty: -1, variationAmount: -1500, variationRemark: 'VAR-0002 -1: Deleted', executionQty: 9, executionAmount: 13500, executionRemark: '', revisedQty: 9, balanceQty: 0 },
];
const summary: BoqSummary = { tender: { qty: 20, amount: 515000 }, variation: { qty: 1, amount: 98500 }, revised: { qty: 21, amount: 613500 }, execution: { qty: 17, amount: 413500 }, remaining: { qty: 4, amount: 200000 } };
const noMoney = (l: BoqViewLine): BoqViewLine => {
  const { rate, amount, variationAmount, executionAmount, ...rest } = l;
  return rest as BoqViewLine;
};
const size = (width: number) => { const d = { width, height: 900, scale: 2, fontScale: 1 }; RN.Dimensions.set({ window: d, screen: d }); };

test('a minus variation card reads -1 and offers to add a document', async () => {
  const v: Variation = {
    id: 'v1', number: 'VAR-0002', projectId: 'p', workOrderItemId: 'b', serialNo: '2', description: 'AC Stand', unit: 'Nos', extraQty: -1, boqQty: 10, approvedBefore: 0,
    reason: 'One stand deleted', status: 'pending_approval', requisition: null, requestedBy: { id: 'u', name: 'Pooja' }, approvedBy: null, approvedAt: null, decisionNote: '', createdAt: '2026-12-03T10:00:00Z',
    history: [], attachments: [{ id: 'd1', name: 'client-mail.pdf', contentType: 'application/pdf', size: 2048, uploadedAt: '2026-12-03T10:00:00Z' }],
  };
  await render(<VariationCard v={v} busy={false} mayCancel={false} mayResubmit={false} onCancel={jest.fn()} onResubmit={jest.fn()} onOpenRequest={jest.fn()} mayAttach onAttach={jest.fn()} fetchFile={jest.fn()} />);
  expect(screen.getByTestId('variation-VAR-0002')).toHaveTextContent(/S.No 2 · -1 Nos/);
  expect(screen.getByTestId('variation-attach-VAR-0002')).toBeTruthy();
  expect(screen.getByText(/client-mail\.pdf/)).toBeTruthy();
});

test('wide screen: three column groups in the client order, minus variation shown, summary at the bottom', async () => {
  size(1366);
  await render(<BoqGroupedTable lines={lines} summary={summary} />);
  expect(['tender', 'variation', 'execution'].map((g) => screen.getByTestId(`boqg-group-${g}`).props.children)).toEqual(['TENDERING', 'VARIATION', 'EXECUTION']);
  expect(screen.queryAllByTestId(/^boqg-col-/).map((n) => n.props.children)).toEqual([
    'Sr. No.', 'Description', 'Unit', 'Quantity', 'Unit Price', 'BOQ No.', 'Total Amount', 'Variation Qty', 'Variation Total', 'Variation Remark', 'Execution Qty', 'Execution Total', 'Execution Remark', 'Remarks',
  ]);
  const row = within(screen.getByTestId('boqg-row-2'));
  expect(row.getByText('-1')).toBeTruthy();
  expect(row.getByText('VAR-0002 -1: Deleted')).toBeTruthy();
  // One unit in this BOQ, so quantities are shown with it; amounts are the server's totals.
  expect(screen.getByTestId('boq-sum-revised')).toHaveTextContent(/Revised BOQ Total\s*₹\s?6,13,500\.00\s*21 Nos/);
  expect(screen.getByTestId('boq-sum-variation')).toHaveTextContent(/\+1 Nos/);
  expect(screen.getByTestId('boq-sum-remaining')).toHaveTextContent(/4 Nos/);
  expect(screen.queryByTestId('boq-sum-units')).toBeNull();
});

test('mixed units: no single quantity total; quantities are listed per unit', async () => {
  size(1366);
  await render(<BoqGroupedTable lines={[lines[0], { ...lines[1], unit: 'Rmt' }]} summary={summary} />);
  expect(screen.getByTestId('boq-sum-revised')).not.toHaveTextContent(/21/);
  expect(screen.getByTestId('boq-sum-units')).toHaveTextContent(/Nos\s*10\s*\+2\s*12\s*8\s*4\s*Rmt\s*10\s*-1\s*9\s*9\s*0/);
});

// The spreadsheet: a cell is typed in where it stands; Enter saves that one cell; totals are never typed.
const editOf = (commit: jest.Mock, over: Partial<Parameters<typeof BoqGroupedTable>[0]['edit']> = {}) => ({ canEdit: (_l: BoqViewLine, k: string) => k !== 'unit', commit, ...over });
const key = (k: string, shiftKey = false) => ({ nativeEvent: { key: k, shiftKey } });

test('sheet: click a cell, type, Enter saves that cell only and moves to the next cell; the total follows while it saves', async () => {
  size(1366);
  let done = () => {};
  const commit = jest.fn(() => new Promise<void>((r) => { done = r; }));
  await render(<BoqGroupedTable lines={lines} summary={summary} edit={editOf(commit)} />);
  await fireEvent.press(screen.getByTestId('boqg-cell-1-quantity'));
  expect(screen.getByTestId('boqg-input').props.value).toBe('10');
  await fireEvent.changeText(screen.getByTestId('boqg-input'), '5');
  await fireEvent(screen.getByTestId('boqg-input'), 'keyPress', key('Enter'));
  expect(commit).toHaveBeenCalledTimes(1);
  expect(commit).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), 'quantity', '5');
  // Enter moved to the next cell that takes input (Unit Price), opened for typing with its own value.
  expect(screen.getByTestId('boqg-input').props.accessibilityLabel).toBe('Unit Price, Sr. No. 1');
  expect(screen.getByTestId('boqg-input').props.value).toBe('50000');
  expect(screen.getByTestId('boqg-cell-1-quantity')).toHaveTextContent('5');
  expect(screen.getByTestId('boqg-cell-1-amount')).toHaveTextContent(/2,50,000/);
  expect(screen.getByTestId('boqg-bar')).toHaveTextContent(/Unit Price · Sr. 1/);
  // While it is saving the cell does not open again (no second request for the same cell).
  await fireEvent.press(screen.getByTestId('boqg-cell-1-quantity'));
  expect(screen.queryByTestId('boqg-input')).toBeNull();
  await act(async () => { done(); });
  await waitFor(() => expect(screen.getByTestId('boqg-cell-1-quantity')).toHaveTextContent('10')); // back to the line's own value (the panel patches the line)
});

test('sheet: Escape cancels, Tab skips cells that take no input, calculated cells never open, an unchanged value saves nothing', async () => {
  size(1366);
  const commit = jest.fn(async () => {});
  await render(<BoqGroupedTable lines={lines} summary={summary} edit={editOf(commit)} />);
  await fireEvent.press(screen.getByTestId('boqg-cell-1-amount'));
  expect(screen.queryByTestId('boqg-input')).toBeNull();
  await fireEvent.press(screen.getByTestId('boqg-cell-1-variationQty'));
  expect(screen.queryByTestId('boqg-input')).toBeNull();
  await fireEvent.press(screen.getByTestId('boqg-cell-1-description'));
  await fireEvent.changeText(screen.getByTestId('boqg-input'), 'Something else');
  await fireEvent(screen.getByTestId('boqg-input'), 'keyPress', key('Escape'));
  expect(screen.getByTestId('boqg-cell-1-description')).toHaveTextContent('AC Unit 2 TR');
  await fireEvent.press(screen.getByTestId('boqg-cell-1-description'));
  await fireEvent(screen.getByTestId('boqg-input'), 'keyPress', key('Tab')); // unchanged: nothing sent
  expect(commit).not.toHaveBeenCalled();
  expect(screen.getByTestId('boqg-bar')).toHaveTextContent(/Quantity · Sr. 1/); // Unit takes no input here, so Tab went past it
});

test('sheet: a wrong value or a failed save stays in the cell with its reason, ready to be sent again', async () => {
  size(1366);
  const commit = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);
  const onStatus = jest.fn();
  await render(<BoqGroupedTable lines={lines} summary={summary} edit={editOf(commit)} onStatus={onStatus} />);
  await fireEvent.press(screen.getByTestId('boqg-cell-1-quantity'));
  await fireEvent.changeText(screen.getByTestId('boqg-input'), 'abc');
  await fireEvent(screen.getByTestId('boqg-input'), 'keyPress', key('Enter'));
  expect(commit).not.toHaveBeenCalled();
  expect(screen.getByTestId('boqg-cell-1-quantity').props.accessibilityLabel).toMatch(/Not saved: Enter a number/);
  await fireEvent.press(screen.getByTestId('boqg-cell-1-quantity'));
  expect(screen.getByTestId('boqg-input').props.value).toBe('abc'); // what was typed is still there
  await fireEvent.changeText(screen.getByTestId('boqg-input'), '7');
  await fireEvent(screen.getByTestId('boqg-input'), 'keyPress', key('Enter'));
  await waitFor(() => expect(screen.getByTestId('boqg-cell-1-quantity').props.accessibilityLabel).toMatch(/Not saved: Could not save/));
  expect(screen.getByTestId('boqg-cell-1-quantity')).toHaveTextContent('7');
  expect(onStatus).toHaveBeenLastCalledWith({ saving: 0, failed: 1 });
  await fireEvent.press(screen.getByTestId('boqg-cell-1-quantity'));
  await fireEvent(screen.getByTestId('boqg-input'), 'keyPress', key('Enter')); // same value, sent again
  await waitFor(() => expect(onStatus).toHaveBeenLastCalledWith({ saving: 0, failed: 0 }));
  expect(commit).toHaveBeenCalledTimes(2);
});

test('sheet: without edit rights no cell opens; a revision in preparation shows its values', async () => {
  size(1366);
  const { unmount } = await render(<BoqGroupedTable lines={lines} summary={summary} />);
  await fireEvent.press(screen.getByTestId('boqg-cell-1-quantity'));
  expect(screen.queryByTestId('boqg-input')).toBeNull();
  await unmount();
  await render(<BoqGroupedTable lines={lines} summary={summary} edit={editOf(jest.fn(), { staged: { a: { quantity: '14' } } })} />);
  expect(screen.getByTestId('boqg-cell-1-quantity')).toHaveTextContent('14');
  expect(screen.getByTestId('boqg-cell-1-amount')).toHaveTextContent(/7,00,000/);
});

test('without rates (engineer): no price or total columns; phone gets one card per line with the three groups', async () => {
  size(1366);
  const redacted = { tender: { qty: 20 }, variation: { qty: 1 }, revised: { qty: 21 }, execution: { qty: 17 }, remaining: { qty: 4 } };
  const { unmount } = await render(<BoqGroupedTable lines={lines.map(noMoney)} summary={redacted} />);
  expect(screen.queryByTestId('boqg-col-rate')).toBeNull();
  expect(screen.queryByTestId('boqg-col-executionAmount')).toBeNull();
  expect(screen.getByTestId('boq-summary')).not.toHaveTextContent(/Amount/);
  await unmount();
  size(390);
  await render(<BoqGroupedTable lines={lines.map(noMoney)} />);
  const card = within(screen.getByTestId('boqg-row-1'));
  expect(card.getByText('TENDERING')).toBeTruthy();
  expect(card.getByText('8 Nos')).toBeTruthy();
  expect(card.getByText('MS-0001 · Ground Floor')).toBeTruthy();
});
