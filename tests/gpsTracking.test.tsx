import { screen, fireEvent, waitFor } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openModule } from './helpers/phoneMenu';

async function signInAs(email: string, password: string) {
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), email);
  await fireEvent.changeText(screen.getByTestId('signin-password'), password);
  await fireEvent.press(screen.getByTestId('signin-submit'));
}

describe('People - GPS tracking setting', () => {
  test('owner switches an employee to GPS tracking and saves it', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    const ravi = api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
    await signInAs('owner@airtech.in', 'Owner12345');
    await openModule('team');
    await fireEvent.press(await screen.findByTestId('member-ravi@airtech.in'));

    expect(await screen.findByTestId('emp-gps-gps')).toBeTruthy();
    expect(screen.getByTestId('save-gps')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('emp-gps-gps'));
    await fireEvent.press(screen.getByTestId('save-gps'));

    await waitFor(() => expect(screen.getByTestId('member-message')).toHaveTextContent('GPS setting saved'));
    expect(ravi.gpsTracking).toBe(true);
  });

  test('an administrator cannot change their own GPS setting, but can change someone else', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    api.addUser({ email: 'admin@airtech.in', password: 'Admin12345', role: 'admin', name: 'Asha Admin', permissions: ['team.manage', 'project.manage', 'project.view'] });
    api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
    await signInAs('admin@airtech.in', 'Admin12345');
    await openModule('team');

    await fireEvent.press(await screen.findByTestId('member-admin@airtech.in'));
    expect(await screen.findByTestId('emp-gps-readonly')).toHaveProp('value', 'Standard Attendance — No GPS');
    expect(screen.queryByTestId('emp-gps-gps')).toBeNull();
    expect(screen.queryByTestId('save-gps')).toBeNull();
    await fireEvent.press(screen.getByTestId('back'));

    await fireEvent.press(await screen.findByTestId('member-ravi@airtech.in'));
    expect(await screen.findByTestId('emp-gps-gps')).toBeTruthy();
  });

  test('a project manager sets GPS tracking from the GPS list, not from the Team screen', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    // The mock has no default rights for project_manager, so give the rights explicitly.
    api.addUser({ email: 'pm@airtech.in', password: 'Pm12345678', role: 'project_manager', name: 'Pooja PM', permissions: ['project.manage', 'project.view'] });
    const ravi = api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
    await signInAs('pm@airtech.in', 'Pm12345678');
    await openModule('gps-tracking');

    expect(await screen.findByTestId('gps-tracking-screen')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId(`gps-${ravi.id}-gps`));
    await waitFor(() => expect(screen.getByTestId('gps-message')).toHaveTextContent('GPS setting saved for Ravi Kumar'));
    expect(ravi.gpsTracking).toBe(true);
  });
});
