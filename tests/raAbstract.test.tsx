import { fireEvent, render, screen } from '@testing-library/react-native';
import { RaAbstractTab } from '../src/modules/billing/RaAbstractTab';
import { billingApi, type RaAbstract } from '../src/modules/billing/billingApi';

jest.mock('../src/modules/billing/billingApi', () => ({ billingApi: { raAbstract: jest.fn() } }));

const data: RaAbstract = {
  current: { id: 'd1', label: 'Draft 3', status: 'draft', invoiceDate: '2026-12-03' },
  lines: [
    { workOrderItemId: 'a', serialNo: '1', description: 'AC Unit 2 TR', unit: 'Nos', revisedQty: 12, rate: 50000, previousQty: 5, currentQty: 3, cumulativeQty: 8, remainingQty: 4, previousAmount: 250000, currentAmount: 150000, cumulativeAmount: 400000, remainingAmount: 200000 },
    { workOrderItemId: 'b', serialNo: '2', description: 'Not billed yet', unit: 'Nos', revisedQty: 10, rate: 100, previousQty: 0, currentQty: 0, cumulativeQty: 0, remainingQty: 10, previousAmount: 0, currentAmount: 0, cumulativeAmount: 0, remainingAmount: 1000 },
  ],
  milestones: [{ milestoneId: 'm1', name: 'Advance', planAmount: 100000, previousAmount: 100000, currentAmount: 0, cumulativeAmount: 100000, remainingAmount: 0 }],
  bills: [
    { id: 'i1', label: 'GAT/26-27/001', kind: 'milestone', invoiceDate: '2026-11-01', total: 100000, outstanding: 0, paymentStatus: 'paid' },
    { id: 'i2', label: 'GAT/26-27/002', kind: 'measurement', invoiceDate: '2026-11-20', total: 250000, outstanding: 50000, paymentStatus: 'part_paid' },
  ],
};

test('RA abstract: previous / this bill / cumulative / remaining per line, slabs, and payment badges', async () => {
  (billingApi.raAbstract as jest.Mock).mockResolvedValue(data);
  const onInvoice = jest.fn();
  await render(<RaAbstractTab projectId="p1" onInvoice={onInvoice} />);
  expect(await screen.findByTestId('ra-line-1')).toHaveTextContent(/1 AC Unit 2 TRNos125₹\s?2,50,0003₹\s?1,50,0008₹\s?4,00,0004₹\s?2,00,000/);
  expect(screen.queryByTestId('ra-line-2')).toBeNull(); // nothing billed on it yet
  expect(screen.getByText(/This bill: Draft 3 \(draft\)/)).toBeTruthy();
  expect(screen.getByTestId('ra-slab-Advance')).toHaveTextContent(/Advance₹\s?1,00,000₹\s?1,00,000₹\s?0₹\s?1,00,000₹\s?0/);
  expect(screen.getByTestId('ra-pay-GAT/26-27/001')).toHaveTextContent('Paid');
  expect(screen.getByTestId('ra-pay-GAT/26-27/002')).toHaveTextContent('Part paid');
  await fireEvent.press(screen.getByTestId('ra-bill-GAT/26-27/002'));
  expect(onInvoice).toHaveBeenCalledWith('i2');
});
