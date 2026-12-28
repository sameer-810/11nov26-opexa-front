import { fireEvent, render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SupplierLedgerScreen } from '../src/modules/supplierPayment/screens/SupplierLedgerScreen';

jest.mock('../src/modules/supplierPayment/supplierPaymentApi', () => ({
  supplierPaymentApi: {
    ledger: async () => ({
      vendor: { id: 'v1', name: 'Cool Traders', code: null, gstin: null }, from: null, to: null, opening: 0, closing: 6000, advanceUnadjusted: 0,
      totals: { credit: 10000, debit: 4000 },
      rows: [
        { date: '2026-11-01', type: 'invoice', id: 'i1', ref: 'CT/101', narration: 'PO-0001 copper', credit: 10000, debit: 0, balance: 10000 },
        { date: '2026-11-20', type: 'payment', id: 'p1', ref: 'SP-0001', narration: 'NEFT UTR9', credit: 0, debit: 3900, balance: 6100 },
        { date: '2026-11-20', type: 'tds', id: 'p1', ref: 'SP-0001', narration: 'TDS 194C', credit: 0, debit: 100, balance: 6000 },
        ...Array.from({ length: 6 }, (_, i) => ({ date: '2026-11-21', type: 'payment', id: `a${i}`, ref: `SP-01${i}`, narration: 'Advance set against a bill', credit: 0, debit: 0, balance: 6000 })),
      ],
    }),
  },
}));

test('supplier ledger is a table with totals and a running balance; search narrows it', async () => {
  const nav = { navigate: jest.fn() } as never;
  await render(<NavigationContainer><SupplierLedgerScreen navigation={nav} route={{ key: 'k', name: 'SupplierLedger', params: { vendorId: 'v1' } } as never} /></NavigationContainer>);
  expect(await screen.findByTestId('ledger-invoice-CT/101')).toHaveTextContent(/Bill.*CT\/101.*₹10,000.*₹10,000/);
  expect(screen.getByTestId('ledger-tds-SP-0001')).toHaveTextContent(/TDS.*₹100.*₹6,000/);
  expect(screen.getByTestId('ledger-table-total-credit')).toHaveTextContent(/₹10,000/);
  expect(screen.getByTestId('ledger-table-total-debit')).toHaveTextContent(/₹4,000/);
  expect(screen.getByTestId('ledger-closing')).toHaveTextContent(/₹6,000/);
  await fireEvent.changeText(screen.getByTestId('ledger-search'), 'tds');
  expect(screen.queryByTestId('ledger-invoice-CT/101')).toBeNull();
  expect(screen.getByTestId('ledger-tds-SP-0001')).toBeTruthy();
});
