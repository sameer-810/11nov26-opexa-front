import { act, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { CommonActions } from '@react-navigation/native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openMenu, openModule } from './helpers/phoneMenu';

jest.mock('expo-location', () => ({ Accuracy: { High: 4 }, requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn() }));

const line = { id: 'l1', userId: 'u2', name: 'Raju', employeeCode: 'T01', payType: 'daily', rate: 800, otRatePerHour: 100, daysPresent: 3, workedMinutes: 1620, otMinutes: 180, workingDays: 27, flaggedDays: 1, basePay: 2400, otPay: 300, allowance: 500, adjustment: 0, gross: 3200, advanceOutstanding: 1000, advanceDeduction: 1000, otherDeduction: 0, net: 2200, note: '', edited: false };

async function signIn(api: ReturnType<typeof installMockApi>, email: string, pw: string) {
  const ref = await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), email);
  await fireEvent.changeText(screen.getByTestId('signin-password'), pw);
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await screen.findByTestId('dashboard-screen');
  return ref;
}

const accounts = () => {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
  api.addUser({ email: 'meena@airtech.in', password: 'Meena12345', role: 'accounts', name: 'Meena' });
  api.payroll.run = { id: 'run1', month: '2026-10', status: 'draft', totals: { gross: 3200, advanceDeduction: 1000, otherDeduction: 0, net: 2200 }, calculatedAt: new Date().toISOString(), finalizedAt: null, reopenReason: null, lines: [{ ...line }] };
  return api;
};

describe('Phase 11 - Payroll screens', () => {
  test('accounts edits a line; flagged attendance is called out', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    api.addUser({ email: 'meena@airtech.in', password: 'Meena12345', role: 'accounts', name: 'Meena' });
    api.payroll.run = { id: 'run1', month: '2026-10', status: 'draft', totals: { gross: 3200, advanceDeduction: 1000, otherDeduction: 0, net: 2200 }, calculatedAt: new Date().toISOString(), finalizedAt: null, reopenReason: null, lines: [line] };
    await signIn(api, 'meena@airtech.in', 'Meena12345');
    await openMenu();
    expect(screen.getByTestId('menu-payroll')).toBeTruthy();
    expect(screen.getByTestId('menu-team-attendance')).toBeTruthy();
    // open the run directly by URL-like navigation through the payroll list is covered in the browser test
    await openModule('payroll');
    await screen.findByTestId('payroll-screen');
  });

  test('pay of a month: a number typed in a box is saved, turns yellow and is listed as changed by hand', async () => {
    const api = accounts();
    const ref = await signIn(api, 'meena@airtech.in', 'Meena12345');
    await act(async () => { ref.dispatch(CommonActions.navigate('PayrollRun', { id: 'run1' })); });
    expect(await screen.findByTestId('payroll-flagged')).toHaveTextContent(/Raju \(1 day\)/);
    await fireEvent.press(screen.getByTestId('payroll-line-Raju'));
    await fireEvent.changeText(await screen.findByTestId('pl-advance'), '600');
    await fireEvent.changeText(screen.getByTestId('pl-other'), '200');
    await fireEvent.press(screen.getByTestId('pl-save'));
    await waitFor(() => expect(screen.getByTestId('payroll-changes')).toHaveTextContent(/Raju, Advance Cut, ₹1,000 to ₹600\. Raju, Other, ₹0 to -₹200\./));
    expect(api.payroll.edits[0]).toMatchObject({ adjustment: 0, advanceDeduction: 600, otherDeduction: 200 });
  });

  test('staff sees the payslip breakdown', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    api.addUser({ email: 'raju@airtech.in', password: 'Raju123456', role: 'staff', name: 'Raju' });
    api.payroll.payslips.push({ month: '2026-10', daysPresent: 3, workedMinutes: 1620, otMinutes: 180, basePay: 2400, otPay: 300, allowance: 500, adjustment: 100, gross: 3300, advanceDeduction: 600, otherDeduction: 200, net: 2500, note: 'Canteen' });
    await signIn(api, 'raju@airtech.in', 'Raju123456');
    await openMenu();
    expect(screen.getByTestId('menu-payslips')).toBeTruthy();
    expect(screen.queryByTestId('menu-payroll')).toBeNull();
    await openModule('payslips');
    const slip = await screen.findByTestId('payslip-2026-10');
    expect(slip).toHaveTextContent(/Days3/);
    expect(slip).toHaveTextContent(/Pay₹2,400/);
    expect(slip).toHaveTextContent(/Extra hours3 hours₹300/);
    expect(slip).toHaveTextContent(/Advance cut-₹600/);
    expect(slip).toHaveTextContent(/Other cut-₹200/);
    expect(slip).toHaveTextContent(/To pay₹2,500Canteen/);
    expect(screen.getByTestId('payslip-net')).toHaveTextContent('₹2,500');
    expect(screen.getByTestId('payslip-advance')).toHaveTextContent(/₹400/);
  });
});
