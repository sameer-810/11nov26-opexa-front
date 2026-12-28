import { act, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openModule } from './helpers/phoneMenu';
import { permissionColumns } from '../src/modules/team/components/PermissionEditor';

async function signInAs(email: string, password: string) {
  const ref = await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), email);
  await fireEvent.changeText(screen.getByTestId('signin-password'), password);
  await fireEvent.press(screen.getByTestId('signin-submit'));
  return ref;
}

function company() {
  const api = installMockApi();
  api.addUser({ email: 'owner@airtech.in', password: 'Owner12345', name: 'Ehtesham Salik' });
  const admin = api.addUser({ email: 'admin@airtech.in', password: 'Admin12345', role: 'admin', name: 'Asha Admin', permissions: ['team.manage', 'project.manage', 'project.view'] });
  const ravi = api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
  return { api, admin, ravi };
}

describe('Team list: edit, reset password and delete', () => {
  test('the owner gets all three on another person, and only Edit on their own row', async () => {
    company();
    await signInAs('owner@airtech.in', 'Owner12345');
    await openModule('team');
    expect(await screen.findByTestId('edit-user-ravi@airtech.in')).toBeTruthy();
    expect(screen.getByTestId('reset-user-ravi@airtech.in')).toBeTruthy();
    expect(screen.getByTestId('delete-user-ravi@airtech.in')).toBeTruthy();
    expect(screen.getByTestId('edit-user-owner@airtech.in')).toBeTruthy();
    expect(screen.queryByTestId('reset-user-owner@airtech.in')).toBeNull();
    expect(screen.queryByTestId('delete-user-owner@airtech.in')).toBeNull();
  });

  test('an administrator who is not the owner can edit and reset, but is not offered Delete', async () => {
    company();
    await signInAs('admin@airtech.in', 'Admin12345');
    await openModule('team');
    expect(await screen.findByTestId('edit-user-ravi@airtech.in')).toBeTruthy();
    expect(screen.getByTestId('reset-user-ravi@airtech.in')).toBeTruthy();
    expect(screen.queryByTestId('delete-user-ravi@airtech.in')).toBeNull();
    expect(screen.queryByTestId('reset-user-owner@airtech.in')).toBeNull();
  });

  test('Edit opens the person with their saved role and access', async () => {
    company();
    await signInAs('owner@airtech.in', 'Owner12345');
    await openModule('team');
    await fireEvent.press(await screen.findByTestId('edit-user-ravi@airtech.in'));
    expect(await screen.findByTestId('member-detail-screen')).toBeTruthy();
    expect(await screen.findByTestId('detail-role')).toHaveTextContent(/Project Engineer/);
    await fireEvent.press(screen.getByTestId('change-access'));
    expect(await screen.findByTestId('permission-editor')).toBeTruthy();
    expect(screen.getByTestId('perm-requisition.create')).toBeChecked();
    expect(screen.getByTestId('perm-reports.view')).not.toBeChecked();
  });

  test('reset: a weak typed password is refused; an empty box gets a generated one, shown once', async () => {
    const { ravi } = company();
    await signInAs('owner@airtech.in', 'Owner12345');
    await openModule('team');
    await fireEvent.press(await screen.findByTestId('reset-user-ravi@airtech.in'));
    await screen.findByTestId('reset-dialog');
    await fireEvent.changeText(screen.getByTestId('reset-temp-input'), 'short');
    await fireEvent.press(screen.getByTestId('reset-confirm'));
    expect(ravi.password).toBe('Ravi12345');
    expect(screen.queryByTestId('reset-issued')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('reset-temp-input'), '');
    await fireEvent.press(screen.getByTestId('reset-confirm'));
    expect(await screen.findByTestId('reset-issued')).toHaveTextContent(ravi.password);
    expect(ravi.password).not.toBe('Ravi12345');
    expect(ravi.mustChangePassword).toBe(true);
    await fireEvent.press(screen.getByTestId('reset-done'));
    await waitFor(() => expect(screen.queryByTestId('reset-dialog')).toBeNull());
  });

  test('delete: names the person, stays locked until confirmed, then the row is gone', async () => {
    const { api } = company();
    await signInAs('owner@airtech.in', 'Owner12345');
    await openModule('team');
    await fireEvent.press(await screen.findByTestId('delete-user-ravi@airtech.in'));
    const dialog = await screen.findByTestId('delete-dialog');
    expect(dialog).toHaveTextContent(/Ravi Kumar/);
    expect(dialog).toHaveTextContent(/cannot be undone/);
    expect(screen.getByTestId('delete-confirm')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('delete-agree'));
    await fireEvent.press(screen.getByTestId('delete-confirm'));
    await waitFor(() => expect(api.byEmail('ravi@airtech.in')).toBeUndefined());
    await waitFor(() => expect(screen.queryByTestId('member-ravi@airtech.in')).toBeNull());
    expect(screen.queryByTestId('delete-dialog')).toBeNull();
  });
});

describe('Project team: the same actions on the same accounts', () => {
  test('owner deletes an assigned person from the project team; they leave the list and the project', async () => {
    const { api, ravi } = company();
    api.projects.push({ id: 'p1', code: 'P-001', name: 'Worli Tower', clientName: 'Lodha', status: 'active', siteAddress: null, clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [ravi.id] });
    const ref = await signInAs('owner@airtech.in', 'Owner12345');
    await screen.findByTestId('dashboard-screen');
    await act(async () => { ref.navigate('ProjectTeam', { id: 'p1' }); });
    await screen.findByTestId('project-team-screen');
    expect(await screen.findByTestId('tree-ravi@airtech.in')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('team-add'));
    expect(await screen.findByTestId('edit-user-ravi@airtech.in')).toBeTruthy();
    expect(screen.getByTestId('reset-user-ravi@airtech.in')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('delete-user-ravi@airtech.in'));
    await fireEvent.press(await screen.findByTestId('delete-agree'));
    await fireEvent.press(screen.getByTestId('delete-confirm'));
    await waitFor(() => expect(screen.queryByTestId('assign-ravi@airtech.in')).toBeNull());
    expect(api.projects[0].memberIds).toEqual([]);
    expect(screen.getByTestId('assign-admin@airtech.in')).toBeTruthy();
  });

  test('a project manager without team rights sees no user actions there', async () => {
    const { api, ravi } = company();
    api.addUser({ email: 'pm@airtech.in', password: 'Pm12345678', role: 'project_manager', name: 'Pooja PM', permissions: ['project.manage', 'project.view'] });
    api.projects.push({ id: 'p1', code: 'P-001', name: 'Worli Tower', clientName: 'Lodha', status: 'active', siteAddress: null, clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [ravi.id] });
    const ref = await signInAs('pm@airtech.in', 'Pm12345678');
    await screen.findByTestId('dashboard-screen');
    await act(async () => { ref.navigate('ProjectTeam', { id: 'p1' }); });
    await fireEvent.press(await screen.findByTestId('team-add'));
    expect(await screen.findByTestId('assign-ravi@airtech.in')).toBeTruthy();
    expect(screen.queryByTestId('edit-user-ravi@airtech.in')).toBeNull();
    expect(screen.queryByTestId('delete-user-ravi@airtech.in')).toBeNull();
  });
});

describe('Access cards', () => {
  test('two tables side by side on a desktop, one on a tablet and a phone', () => {
    expect([1440, 1200, 1024, 640, 390].map(permissionColumns)).toEqual([2, 2, 1, 1, 1]);
  });

  test('create employee: the role loads its defaults, which can then be changed before saving', async () => {
    const { api } = company();
    await signInAs('owner@airtech.in', 'Owner12345');
    await openModule('team');
    await fireEvent.press(await screen.findByTestId('add-member'));
    await screen.findByTestId('add-member-screen');
    expect(screen.queryByTestId('permission-editor')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('member-name'), 'Sara Khan');
    await fireEvent.changeText(screen.getByTestId('member-email'), 'sara@airtech.in');
    await fireEvent.changeText(screen.getByTestId('member-phone'), '9000000002');
    await fireEvent.press(screen.getByTestId('member-role'));
    await fireEvent.press(screen.getByTestId('member-role-engineer'));
    await screen.findByTestId('permission-editor');
    const defaults = api.byEmail('ravi@airtech.in')!.permissions;
    expect(screen.getByTestId(`perm-${defaults[0]}`)).toBeChecked();
    expect(screen.getByTestId('perm-reports.view')).not.toBeChecked();
    await fireEvent.press(screen.getByTestId('perm-reports.view'));
    await fireEvent.press(screen.getByTestId('member-submit'));
    await screen.findByTestId('member-detail-screen');
    expect(api.byEmail('sara@airtech.in')?.permissions).toEqual(expect.arrayContaining([...defaults, 'reports.view']));
  });
});

describe('Forced password change', () => {
  test('the temporary password cannot be kept; after the change the app carries on with the new session', async () => {
    const { api, ravi } = company();
    ravi.mustChangePassword = true;
    await signInAs('ravi@airtech.in', 'Ravi12345');
    expect(await screen.findByTestId('change-password-screen')).toBeTruthy();
    expect(screen.queryByTestId('dashboard-screen')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('cp-current'), 'Ravi12345');
    await fireEvent.changeText(screen.getByTestId('cp-new'), 'Ravi12345');
    await fireEvent.changeText(screen.getByTestId('cp-confirm'), 'Ravi12345');
    await fireEvent.press(screen.getByTestId('cp-submit'));
    await waitFor(() => expect(screen.queryByTestId('dashboard-screen')).toBeNull());
    expect(ravi.mustChangePassword).toBe(true);

    await fireEvent.changeText(screen.getByTestId('cp-new'), 'Mine12345');
    await fireEvent.changeText(screen.getByTestId('cp-confirm'), 'Mine12345');
    const calls = api.fetchMock.mock.calls.length;
    await fireEvent.press(screen.getByTestId('cp-submit'));
    expect(await screen.findByTestId('dashboard-screen')).toBeTruthy();
    // Every request after the change carries the session issued with it, not the one from the temporary sign-in.
    const after = api.fetchMock.mock.calls.slice(calls).map((c) => (c[1] as { headers?: Record<string, string> })?.headers?.Authorization).filter(Boolean);
    expect(after.length).toBeGreaterThan(1);
    expect(new Set(after.slice(1)).size).toBe(1);
    expect(after[after.length - 1]).not.toBe(after[0]);
  });
});
