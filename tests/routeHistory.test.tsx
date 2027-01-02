import { screen, fireEvent, waitFor } from '@testing-library/react-native';
import { installMockApi } from './helpers/mockApi';
import { renderApp } from './helpers/renderApp';
import { openMenu, openModule } from './helpers/phoneMenu';
import { attendanceApi } from '../src/modules/attendance/api/attendanceApi';
import type { RouteDay } from '../src/modules/attendance/types';

async function signInAs(email: string, password: string) {
  await renderApp({ showLanding: false });
  await fireEvent.changeText(await screen.findByTestId('signin-email'), email);
  await fireEvent.changeText(screen.getByTestId('signin-password'), password);
  await fireEvent.press(screen.getByTestId('signin-submit'));
}

const day = (over: Partial<RouteDay>): RouteDay => ({ id: 'r1', name: 'Ravi Kumar', role: 'engineer', checkInAt: '2027-01-02T04:00:00.000Z', checkOutAt: '2027-01-02T12:30:00.000Z', status: 'ready', pointCount: 42, ...over });

// The test runtime's FileReader cannot read a Blob; a browser or phone can.
const realReader = globalThis.FileReader;
beforeAll(() => {
  globalThis.FileReader = class { result = ''; onload = () => {}; readAsDataURL() { this.result = 'data:image/png;base64,cG5n'; this.onload(); } } as unknown as typeof FileReader;
});
afterAll(() => { globalThis.FileReader = realReader; });
afterEach(() => jest.restoreAllMocks());

describe('Route history', () => {
  test('owner sees each route of the day and opens the image of a ready one', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    jest.spyOn(attendanceApi, 'gpsRoutes').mockResolvedValue([day({}), day({ id: 'r2', name: 'Sana Shaikh', status: 'pending', checkOutAt: null })]);
    const image = jest.spyOn(attendanceApi, 'gpsRouteImage').mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    await signInAs('owner@airtech.in', 'Owner12345');
    await openModule('route-history');

    expect(await screen.findByTestId('route-row-r1')).toHaveTextContent(/9:30\s*am to 6:00\s*pm/i);
    expect(screen.getByTestId('route-row-r2')).toHaveTextContent(/no check-out.*Image is being prepared/i);
    expect(screen.queryByTestId('route-view-r2')).toBeNull();
    await fireEvent.press(screen.getByTestId('route-view-r1'));
    expect((await screen.findByTestId('route-image')).props.source.uri).toMatch(/^data:/);
    expect(image).toHaveBeenCalledWith('r1');
  });

  test('a day with none says so; a half-typed date asks the server nothing', async () => {
    const api = installMockApi();
    api.addUser({ email: 'owner@airtech.in', password: 'Owner12345' });
    const routes = jest.spyOn(attendanceApi, 'gpsRoutes').mockResolvedValue([]);
    await signInAs('owner@airtech.in', 'Owner12345');
    await openModule('route-history');

    expect(await screen.findByTestId('route-empty')).toBeTruthy();
    routes.mockClear();
    await fireEvent(screen.getByTestId('route-date'), 'focus');
    await fireEvent.changeText(screen.getByTestId('route-date'), '28/12');
    expect(screen.queryByTestId('route-empty')).toBeNull();
    expect(routes).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('route-date'), '2026-12-28');
    await waitFor(() => expect(routes).toHaveBeenCalledWith('2026-12-28'));
  });

  test('an engineer has no route history', async () => {
    const api = installMockApi();
    api.addUser({ email: 'ravi@airtech.in', password: 'Ravi12345', role: 'engineer', name: 'Ravi Kumar' });
    await signInAs('ravi@airtech.in', 'Ravi12345');
    await openMenu();
    expect(screen.queryByTestId('menu-route-history')).toBeNull();
  });
});
