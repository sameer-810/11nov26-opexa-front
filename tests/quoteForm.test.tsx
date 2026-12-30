import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QuoteForm } from '../src/modules/procurement/components/QuoteForm';
import { procurementApi } from '../src/modules/procurement/api/procurementApi';
import type { Quotation, Rfq } from '../src/modules/procurement/types';

jest.mock('../src/modules/procurement/api/procurementApi', () => ({ procurementApi: { addQuote: jest.fn().mockResolvedValue({}) } }));

const rfq = {
  id: 'q1', suppliers: [{ vendorId: 'v1', vendorName: 'Cool Traders' }],
  lines: [{ requisitionLineId: 'l1', serialNo: '1', description: 'Copper pipe', specification: '', unit: 'Rmt', qty: 10 }, { requisitionLineId: 'l2', serialNo: '2', description: 'Split AC', specification: '', unit: 'Nos', qty: 2 }],
} as unknown as Rfq;
const addQuote = procurementApi.addQuote as jest.Mock;

test('sheet shows the server amount (discount off the line, GST on the rest) and sends only priced lines', async () => {
  await render(<QuoteForm rfq={rfq} onSaved={jest.fn()} onCancel={jest.fn()} />);
  await fireEvent.changeText(screen.getByTestId('qf-number'), 'CT/1');
  await fireEvent.changeText(screen.getByTestId('qf-rate-1'), '500');
  await fireEvent.changeText(screen.getByTestId('qf-disc-1'), '100');
  expect(screen.getByTestId('qf-lines-total-amount')).toHaveTextContent('₹5,782');
  await fireEvent.press(screen.getByTestId('qf-save'));
  await waitFor(() => expect(addQuote).toHaveBeenCalledWith('q1', { vendorId: 'v1', number: 'CT/1', freight: 0, deliveryDays: undefined, paymentTerms: '', validUntil: undefined, lines: [{ requisitionLineId: 'l1', qty: 10, rate: 500, taxPercent: 18, discount: 100 }] }));
});

test('revise is prefilled from the current quote and keeps what has no box', async () => {
  addQuote.mockClear();
  const from = { vendorId: 'v1', number: 'CT/1', validUntil: '2027-01-31T00:00:00.000Z', deliveryDays: 5, freight: 200, other: 50, remarks: 'Ex works', paymentTerms: '30 days', lines: [{ requisitionLineId: 'l1', qty: 8, rate: 500, discount: 0, taxPercent: 12, specification: 'ISI', make: 'Mandev', model: '' }] } as unknown as Quotation;
  await render(<QuoteForm rfq={rfq} from={from} onSaved={jest.fn()} onCancel={jest.fn()} />);
  await fireEvent.press(screen.getByTestId('qf-save'));
  await waitFor(() => expect(addQuote).toHaveBeenCalledWith('q1', { vendorId: 'v1', number: 'CT/1', freight: 200, other: 50, remarks: 'Ex works', deliveryDays: 5, paymentTerms: '30 days', validUntil: '2027-01-31', lines: [{ requisitionLineId: 'l1', qty: 8, rate: 500, taxPercent: 12, discount: 0, specification: 'ISI', make: 'Mandev', model: '' }] }));
});
