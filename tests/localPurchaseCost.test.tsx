import { render, screen, fireEvent } from '@testing-library/react-native';
import { LocalPurchaseCost } from '../src/modules/costing/LocalPurchaseCost';
import type { LpCosting } from '../src/modules/costing/costingApi';

const lp: LpCosting = {
  counted: 5200, countedBoq: 2500, countedNonBoq: 2700, committed: 200, pendingApproval: 50, unpaid: 2500, count: 2,
  rows: [
    { id: 'a', number: 'LP-0001', status: 'received', description: 'Copper pipe', serialNo: '2', siteName: 'Ground Floor', qty: 5, unit: 'RMT', rate: 500, amount: 2500, vendorName: 'Local Supplier A', billNo: 'INV-101', purchaseDate: '2026-11-28', paymentStatus: 'unpaid', documents: 1, inBoq: true },
    { id: 'b', number: 'LP-0002', status: 'pending_approval', description: 'Brazing rod', serialNo: null, siteName: 'Ground Floor', qty: 1, unit: 'Kg', rate: 50, amount: 50, vendorName: 'Shop', billNo: 'C-4', purchaseDate: '2026-11-28', paymentStatus: 'paid', documents: 0, inBoq: false },
  ],
};

test('project costing: local purchases counted, committed, waiting and unpaid; a row opens the purchase', async () => {
  const onOpen = jest.fn();
  await render(<LocalPurchaseCost lp={lp} onOpen={onOpen} />);
  expect(screen.getByTestId('pc-lp-counted')).toHaveTextContent(/5,200/);
  expect(screen.getByTestId('pc-lp-committed')).toHaveTextContent(/200/);
  expect(screen.getByTestId('pc-lp-pending')).toHaveTextContent(/50/);
  expect(screen.getByTestId('pc-lp-unpaid')).toHaveTextContent(/2,500/);
  expect(screen.getByTestId('pc-lp-LP-0002')).toHaveTextContent(/outside BOQ.*no bill attached/s);
  await fireEvent.press(screen.getByTestId('pc-lp-LP-0001'));
  expect(onOpen).toHaveBeenCalledWith('a');
});

test('project costing: nothing shown when the project has no local purchase', async () => {
  await render(<LocalPurchaseCost lp={{ ...lp, count: 0, rows: [] }} onOpen={jest.fn()} />);
  expect(screen.queryByTestId('pc-local-purchases')).toBeNull();
});
