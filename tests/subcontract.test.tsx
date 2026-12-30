import { screen, fireEvent } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openModule } from './helpers/phoneMenu';

jest.mock('expo-location', () => ({ Accuracy: { High: 4 }, requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn() }));

async function openContractors() {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  api.subcontract.subs.push({ id: 's1', code: 'SC-0001', name: 'Cool Fitters', phone: '', gstin: null, categories: [], isActive: true, type: 'labour', contacts: [] });
  api.subcontract.agreements.push({ id: 'a1', number: 'SCA-0001', subcontractorId: 's1', projectId: 'p1', title: 'Piping', retentionPct: 5, advanceRecoveryPct: 0, status: 'active', revision: 0 });
  api.subcontract.wos.push({ id: 'w1', number: 'SWO-0001', agreementId: 'a1', subcontractorId: 's1', projectId: 'p1', status: 'approved', stage: 'final', value: 60000, quotedValue: 60000, approvedValue: 0, progressPct: 0, history: [], lines: [{ id: 'l1', serialNo: '1', description: 'Copper piping', unit: 'Rmt', qty: 1000, rate: 60, approvedQty: 0, enteredQty: 0, pendingQty: 1000, progressPct: 0 }] });
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), 'owner@airtech.in');
  await fireEvent.changeText(screen.getByTestId('signin-password'), 'Owner12345');
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await openModule('subcontract');
  return api;
}

test('the work of a contractor is written on the work order and waits to be checked', async () => {
  const api = await openContractors();
  // The board shows the order; the work done is added on its own page.
  expect(await screen.findByTestId('wo-SWO-0001')).toHaveTextContent(/SWO-0001, Cool Fitters/);
  await fireEvent.press(screen.getByTestId('wo-open-SWO-0001'));
  await fireEvent.press(await screen.findByTestId('wo-enter'));
  await fireEvent.changeText(screen.getByTestId('wo-work-qty'), '100');
  await fireEvent.press(screen.getByTestId('wo-work-save'));
  // The new entry waits to be checked first; no bill can be made while it does.
  expect(await screen.findByTestId('prog-pg1')).toHaveTextContent(/100 Rmt/);
  expect(api.subcontract.progress[0]).toMatchObject({ workOrderId: 'w1', lineId: 'l1', qty: 100 });
  expect(screen.queryByTestId('certify-open')).toBeNull();
  expect(screen.getByTestId('prog-approve')).toHaveTextContent('Approve'); // the owner checks and approves in one press
});

test('checked work goes on a bill with the cuts, and shows what is to be paid', async () => {
  const api = await openContractors();
  await fireEvent.press(await screen.findByTestId('wo-open-SWO-0001'));
  await fireEvent.press(await screen.findByTestId('certify-open'));
  await fireEvent.press(screen.getByTestId('certify-save'));
  const cuts = await screen.findByTestId('cert-totals');
  expect(cuts).toHaveTextContent(/This bill₹6,000/);
  expect(cuts).toHaveTextContent(/Keep back 5%−₹300/);
  expect(cuts).toHaveTextContent(/Pay now₹5,700/);
  expect(screen.getByTestId('wo-lines')).toHaveTextContent(/50 of 60 Rmt told by the contractor/);
  expect(api.subcontract.certs).toHaveLength(1);
});
