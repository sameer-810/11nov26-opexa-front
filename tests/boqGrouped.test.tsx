import * as RN from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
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
    id: 'v1', number: 'VAR-0002', projectId: 'p', siteId: null, workOrderItemId: 'b', serialNo: '2', description: 'AC Stand', unit: 'Nos', extraQty: -1, boqQty: 10, approvedBefore: 0,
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
    'Sr. No.', 'Description', 'Unit', 'Quantity', 'Unit Price', 'BOQ No.', 'Total Amount', 'Variation Qty', 'Variation Remark', 'Variation Total', 'Execution Qty', 'Execution Remark', 'Execution Total',
  ]);
  const row = within(screen.getByTestId('boqg-row-2'));
  expect(row.getByText('-1')).toBeTruthy();
  expect(row.getByText('VAR-0002 -1: Deleted')).toBeTruthy();
  expect(screen.getByTestId('boq-sum-revised')).toHaveTextContent(/Revised BOQ Total\s*21\s*₹\s?6,13,500/);
  expect(screen.getByTestId('boq-sum-variation')).toHaveTextContent(/\+1/);
  expect(screen.getByTestId('boq-sum-remaining')).toHaveTextContent(/Remaining\s*4/);
});

test('wide screen: the edited row takes inputs in place; total follows qty × rate; save sends the line, Escape cancels', async () => {
  size(1366);
  const onSave = jest.fn(async () => {});
  const onCancel = jest.fn();
  await render(<BoqGroupedTable lines={lines} summary={summary} inline={{ editingId: 'a', onStart: jest.fn(), onSave, onCancel, onDelete: jest.fn() }} />);
  expect(screen.getByTestId('inline-quantity').props.value).toBe('10');
  await fireEvent.changeText(screen.getByTestId('inline-quantity'), '5');
  await waitFor(() => expect(screen.getByTestId('boqg-edit-1')).toHaveTextContent(/2,50,000/));
  await fireEvent.press(screen.getByTestId('inline-save'));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), expect.objectContaining({ serialNo: '1', quantity: 5, rate: 50000 })));
  await fireEvent(screen.getByTestId('inline-quantity'), 'keyPress', { nativeEvent: { key: 'Escape' } });
  expect(onCancel).toHaveBeenCalled();
});

test('without rates (engineer): no price or total columns; phone gets one card per line with the three groups', async () => {
  size(1366);
  const redacted = { tender: { qty: 20 }, variation: { qty: 1 }, revised: { qty: 21 }, execution: { qty: 17 }, remaining: { qty: 4 } };
  const { unmount } = await render(<BoqGroupedTable lines={lines.map(noMoney)} summary={redacted} />);
  expect(screen.queryByTestId('boqg-col-rate')).toBeNull();
  expect(screen.queryByTestId('boqg-col-executionAmount')).toBeNull();
  expect(screen.getByTestId('boq-summary')).not.toHaveTextContent(/Amount/);
  unmount();
  size(390);
  await render(<BoqGroupedTable lines={lines.map(noMoney)} />);
  const card = within(screen.getByTestId('boqg-row-1'));
  expect(card.getByText('TENDERING')).toBeTruthy();
  expect(card.getByText('8 Nos')).toBeTruthy();
  expect(card.getByText('MS-0001 · Ground Floor')).toBeTruthy();
});
