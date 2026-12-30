import { useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { projectApi } from '../src/modules/project/api/projectApi';
import { serviceApi, type Asset } from '../src/modules/service/api/serviceApi';
import { AssetsScreen } from '../src/modules/service/screens/AssetsScreen';

afterEach(() => jest.restoreAllMocks());
const machine = { id: 'a1', name: 'Split AC', brand: 'Voltas', model: '', serialNo: 'SN1', location: 'Floor 3', projectId: 'p1', projectName: 'Worli Tower', installedOn: '2026-01-10', warrantyEnd: '2027-01-10', underWarranty: true, nextPmDate: null } as unknown as Asset;

// A row opens the same screen with `open` set: stand in for the navigator.
function Machines() {
  const [open, setOpen] = useState<string>();
  const nav = { navigate: jest.fn(), push: (_: string, p: { open: string }) => setOpen(p.open), goBack: () => setOpen(undefined), canGoBack: () => true } as never;
  return <AssetsScreen navigation={nav} route={{ key: 'k', name: 'ServiceAssets', params: { open } }} />;
}

test('machines: a row of the sheet opens the machine on its own page', async () => {
  jest.spyOn(serviceApi, 'assets').mockResolvedValue([machine]);
  jest.spyOn(projectApi, 'list').mockResolvedValue([]);
  await render(<NavigationContainer><Machines /></NavigationContainer>);
  await fireEvent.press(await screen.findByTestId('as-row-SN1'));
  expect(screen.getByTestId('as-detail')).toHaveTextContent(/Machine numberSN1.*PlaceFloor 3/);
  expect(screen.queryByTestId('as-list')).toBeNull();
});
