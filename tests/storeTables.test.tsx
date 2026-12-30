import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { IssuesTab } from '../src/modules/inventory/components/IssuesTab';
import { TransfersTab } from '../src/modules/inventory/components/TransfersTab';

const line = { id: 'l1', materialId: 'm1', name: 'Copper pipe', unit: 'Rmt', workOrderItemId: null, billable: true, qty: 50, qtyDispatched: 50, qtyReceived: 20, qtyShort: 0, qtyDamaged: 0, qtyDisputed: 0, qtyReturned: 0, resolution: '', inTransit: 30 };
jest.mock('../src/modules/inventory/api/inventoryApi', () => ({
  inventoryApi: {
    transferPages: async () => ({ total: 1, asked: 1, more: false, items: [{ id: 't1', number: 'TR-0001', status: 'dispatched', fromWarehouseId: 'w1', to: { kind: 'site', id: 'p1' }, reason: '', challanNo: '', gatePassNo: 'GP-7', vehicleNo: 'MH01', dispatchedAt: null, createdAt: '2026-12-01T00:00:00Z', lines: [line], issueNo: '', receiverId: null, discrepancy: null }] }),
    issues: async () => [{ id: 'i1', number: 'IS-0001', status: 'issued', from: { kind: 'warehouse', id: 'w1' }, projectId: null, issuedTo: { kind: 'subcontractor', name: 'Cool Fitters' }, purpose: '', createdAt: '2026-12-02T00:00:00Z', lines: [{ id: 'il1', name: 'Copper pipe', unit: 'Rmt', qty: 10, qtyReturned: 2, qtyConsumed: 3, withHolder: 5 }] }],
    warehouses: async () => [{ id: 'w1', label: 'Central Store', isActive: true }],
    stock: async () => [],
  },
}));
jest.mock('../src/modules/project/api/projectApi', () => ({ projectApi: { list: async () => [{ id: 'p1', code: 'P-001', name: 'Worli' }] } }));
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('../src/modules/approval/api/approvalApi', () => ({ approvalApi: { people: async () => [] } }));
jest.mock('../src/modules/subcontract/subcontractApi', () => ({ subcontractApi: { subcontractors: async () => [], workOrders: async () => [] } }));

jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => undefined }));
// Stands in for the Store route: a row sets `open`, back clears it.
function Page({ Tab }: { Tab: typeof IssuesTab }) {
  const [open, setOpen] = useState('');
  return <Tab row={{ open, show: setOpen, hide: () => setOpen('') }} />;
}

test('transfers are a table; a row opens its details with the receive action', async () => {
  await render(<Page Tab={TransfersTab} />);
  expect(await screen.findByTestId('transfer-TR-0001')).toHaveTextContent(/TR-0001.*Worli.*From Central Store.*50.*50.*20.*30.*On The Way/);
  expect(screen.queryByTestId('transfer-detail')).toBeNull();
  await fireEvent.press(screen.getByTestId('transfer-TR-0001'));
  expect(screen.getByTestId('tr-receive-TR-0001')).toBeTruthy();
  expect(screen.getByTestId('transfer-detail')).toHaveTextContent(/GP-7.*MH01/);
  expect(screen.queryByTestId('transfer-TR-0001')).toBeNull(); // the transfer has the page to itself
});

test('issues are a table; a row opens its return / consume actions', async () => {
  await render(<Page Tab={IssuesTab} />);
  expect(await screen.findByTestId('issue-IS-0001')).toHaveTextContent(/IS-0001.*Central Store.*Cool Fitters.*Contractor.*10.*2.*3.*5.*With Them/);
  await fireEvent.press(screen.getByTestId('issue-IS-0001'));
  expect(screen.getByTestId('issue-detail')).toHaveTextContent(/with them 5/);
});
