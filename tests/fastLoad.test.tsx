import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { api, cached, clearApiMemory } from '../src/shared/api/apiClient';
import { kvStore } from '../src/shared/offline/kvStore';

const project = (n: number) => ({ id: `p${n}`, code: `P-00${n}`, name: `Project ${n}`, clientName: 'Lodha', status: 'active', siteAddress: null, clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [] });

async function signedIn(email = 'owner@airtech.in', password = 'Owner12345') {
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), email);
  await fireEvent.changeText(screen.getByTestId('signin-password'), password);
  await fireEvent.press(screen.getByTestId('signin-submit'));
  await screen.findByTestId('dashboard-screen');
}

// Lets a test hold the "confirm my session" request, the way a slow or waking server does.
function holdRefresh() {
  const real = globalThis.fetch;
  let release = () => undefined as void;
  const gate = new Promise<void>((r) => { release = r; });
  const calls = { refresh: 0 };
  (globalThis as unknown as { fetch: unknown }).fetch = jest.fn(async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/auth/refresh')) { calls.refresh += 1; await gate; }
    return real(url, init);
  });
  return { release, calls };
}

describe('Fast loading', () => {
  test('reopening the app shows the dashboard from the saved profile before the server answers', async () => {
    const m = installMockApi();
    m.addUser({ email: 'owner@airtech.in', password: 'Owner12345', name: 'Asha Mehta' });
    m.projects.push(project(1));
    await signedIn();
    await api('/projects'); // a list this person has seen
    await screen.unmount();
    clearApiMemory();

    const held = holdRefresh();
    await renderApp({ showLanding: false });
    expect(await screen.findByTestId('dashboard-screen')).toBeTruthy();
    expect(held.calls.refresh).toBe(1); // the session is being confirmed, and the screen did not wait for it
    // What was seen last time is on screen at once; the server's answer is still waiting for the session.
    const seen: number[] = [];
    const fresh = cached(() => api<unknown[]>('/projects'), (rows) => seen.push(rows.length));
    await waitFor(() => expect(seen).toEqual([1]));
    m.projects.push(project(2));
    await act(async () => { held.release(); await fresh; });
    expect(seen).toEqual([1, 2]);
    expect(await screen.findByTestId('dashboard-screen')).toBeTruthy();
    expect(screen.queryByTestId('signin-screen')).toBeNull();
  });

  test('a session the server has ended signs the person out, even though the app opened from the saved profile', async () => {
    const m = installMockApi();
    m.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    await signedIn();
    await screen.unmount();

    await kvStore.set('opexa.refreshToken', 'revoked-by-the-server');
    await renderApp({ showLanding: false });
    expect(await screen.findByTestId('signin-screen')).toBeTruthy();
    expect(await AsyncStorage.getItem('opexa.me')).toBeNull();
    expect((await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('opexa.cache:'))).toEqual([]);
  });

  test('cached(): last-seen answer first, then the fresh one; nothing saved is shown after a change made here', async () => {
    const m = installMockApi();
    m.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    m.projects.push(project(1));
    await signedIn();
    const counts = async () => {
      const seen: number[] = [];
      clearApiMemory(); // as after a page reload: only the copy saved on the device is left
      await act(async () => { await cached(() => api<unknown[]>('/projects'), (rows) => seen.push(rows.length)); });
      return seen;
    };
    await api('/projects');
    m.projects.push(project(2));
    expect(await counts()).toEqual([1, 2]); // saved copy, then the server's

    await api('/notifications/read-all', { method: 'POST' }).catch(() => undefined); // any change made on this device
    m.projects.push(project(3));
    expect(await counts()).toEqual([3]); // the copy from before the change is not shown
  });

  test('saved screens are dropped when the person\'s rights have changed since the last visit', async () => {
    const m = installMockApi();
    m.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    const buyer = m.addUser({ email: 'priya@airtech.in', password: 'Priya12345', role: 'purchaser', name: 'Priya' });
    await signedIn('priya@airtech.in', 'Priya12345');
    await api('/vendors');
    await waitFor(async () => expect(await AsyncStorage.getItem('opexa.cache:/vendors')).not.toBeNull());
    await screen.unmount();

    buyer.permissions = buyer.permissions.filter((p) => p !== 'purchase.manage'); // the admin took a right away
    await renderApp({ showLanding: false });
    await screen.findByTestId('dashboard-screen');
    await waitFor(async () => expect(await AsyncStorage.getItem('opexa.cache:/vendors')).toBeNull());
  });
});
