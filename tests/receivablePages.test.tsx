import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { ClientReceiptsScreen } from '../src/modules/receivables/ClientReceiptsScreen';
import { NotesScreen } from '../src/modules/receivables/NotesScreen';
import { setTokenHandlers } from '../src/shared/api/apiClient';

beforeAll(() => setTokenHandlers({ getAccessToken: () => 't', refreshAccessToken: async () => 't' }));
const user = { id: 'u1', name: 'Ravi', role: 'owner', permissions: ['invoice.create', 'invoice.edit'] };
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user }) }));
jest.mock('../src/shared/ui/HubTabs', () => ({ HubTabs: () => null }));

const receipt = { id: 'r1', number: 'RC-1', clientName: 'Lodha', projectId: 'p1', projectName: 'Worli', date: '2026-11-20', mode: 'neft', reference: 'UTR9', amount: 1000, tds: 0, status: 'active', allocations: [], allocated: 0, onAccount: 1000, cancelled: null };
const note = { id: 'n1', side: 'client', kind: 'credit', number: 'CN-1', label: 'CN-1', status: 'issued', noteDate: '2026-11-20', reason: 'Short supply', invoice: null, supplierInvoice: null, project: null, party: { name: 'Lodha' }, requestId: null, lines: [{ description: 'Duct', qty: 2, rate: 50 }], gstSummary: [], taxable: 100, cgst: 9, sgst: 9, igst: 0, total: 118, cancelled: null };

beforeEach(() => {
  (globalThis as unknown as { fetch: unknown }).fetch = jest.fn(async (url: string) => {
    const path = url.replace(/^.*\/api\/v1/, '').split('?')[0];
    const data = path === '/client-receipts' ? [receipt] : path === '/notes' ? [note] : [];
    return { ok: true, status: 200, json: async () => ({ success: true, data }) };
  });
});

function Page({ Screen, name }: { Screen: React.ComponentType<never>; name: string }) {
  const [open, setOpen] = useState<string>();
  const navigation = { navigate: jest.fn(), push: (_: string, p: { open: string }) => setOpen(p.open), goBack: () => setOpen(undefined), canGoBack: () => true };
  const Any = Screen as React.ComponentType<Record<string, unknown>>;
  return <NavigationContainer><Any key={open ?? ''} navigation={navigation} route={{ key: 'k', name, params: { open } }} /></NavigationContainer>;
}

test('a money received row and a note row each open a full page', async () => {
  const money = await render(<Page Screen={ClientReceiptsScreen as never} name="ClientReceipts" />);
  await fireEvent.press(await screen.findByTestId('rc-all'));
  await fireEvent.press(screen.getByTestId('rc-RC-1'));
  expect(await screen.findByTestId('rc-receipt')).toHaveTextContent(/UTR9/);
  expect(screen.getByTestId('rc-adjust-RC-1')).toBeTruthy();
  expect(screen.getByTestId('rc-cancel-RC-1')).toBeTruthy();
  await money.unmount();
  await render(<Page Screen={NotesScreen as never} name="Notes" />);
  await fireEvent.press(await screen.findByTestId('note-CN-1'));
  expect(await screen.findByTestId('note-page')).toHaveTextContent(/Short supply/);
  expect(screen.getByTestId('note-print-CN-1')).toBeTruthy();
});
