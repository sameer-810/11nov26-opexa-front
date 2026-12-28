// Settings: one Save for the working day, holidays and company details; wrong numbers are not sent.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { settingsApi, type CompanySettings } from '../src/modules/settings/settingsApi';
import { invoiceApi, type Billing } from '../src/modules/invoice/invoiceApi';
import { SettingsScreen } from '../src/modules/settings/screens/SettingsScreen';

jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u', role: 'owner', permissions: [] }, signOut: jest.fn(), setCurrentUser: jest.fn() }) }));

const settings = { shiftHours: 9, features: { payroll: true }, attendance: { defaultRadiusM: 300, breakMinutes: 0, weeklyOffs: [0], holidays: [{ date: '2027-01-01', name: 'New Year' }] }, payroll: { heads: [], allocationMethod: 'attendance_hours' } } as unknown as CompanySettings;
const billing = { legalName: 'Demo Ltd', address: 'Thane', gstin: '27ABCDE1234F1Z5', state: 'Maharashtra', email: '', bankName: 'HDFC', bankAccount: '1', ifsc: '', invoicePrefix: 'INV', terms: '' } as Billing;

// The full form is the computer page.
jest.mock('../src/shared/ui/page', () => ({ ...jest.requireActual('../src/shared/ui/page'), useWide: () => true }));

test('save sends the working day, the holidays left and the changed company address, and keeps the bank details', async () => {
  jest.spyOn(settingsApi, 'get').mockResolvedValue(settings);
  jest.spyOn(invoiceApi, 'billing').mockResolvedValue(billing);
  const update = jest.spyOn(settingsApi, 'update').mockResolvedValue(settings);
  const setBilling = jest.spyOn(invoiceApi, 'setBilling').mockImplementation(async (b) => b);
  const props = { navigation: { navigate: jest.fn() }, route: { key: 's', name: 'Settings' } } as never;
  await render(<NavigationContainer><SettingsScreen {...(props as object as Parameters<typeof SettingsScreen>[0])} /></NavigationContainer>);

  await waitFor(() => expect(screen.getByTestId('set-company-name').props.value).toBe('Demo Ltd'));
  await fireEvent.changeText(screen.getByTestId('set-shift'), '20');
  await fireEvent.press(screen.getByTestId('save-attendance'));
  expect(await screen.findByTestId('settings-problem')).toHaveTextContent(/1 to 16/);
  expect(update).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByTestId('set-shift'), '8');
  await fireEvent.changeText(screen.getByTestId('set-company-address'), 'Omega Park');
  await fireEvent.press(screen.getByTestId('holiday-remove-2027-01-01'));
  await fireEvent.press(screen.getByTestId('save-attendance'));
  await waitFor(() => expect(update).toHaveBeenCalledWith({ shiftHours: 8, attendance: { defaultRadiusM: 300, breakMinutes: 0, weeklyOffs: [0], holidays: [] } }));
  expect(setBilling).toHaveBeenCalledWith({ ...billing, address: 'Omega Park' });
  expect(await screen.findByTestId('settings-saved')).toBeTruthy();
});
