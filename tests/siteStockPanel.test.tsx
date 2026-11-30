import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { SiteStockPanel } from '../src/modules/project/components/SiteStockPanel';
import { projectApi } from '../src/modules/project/api/projectApi';
import type { ProjectSite, SiteStockRow } from '../src/modules/project/types';

afterEach(() => jest.restoreAllMocks());

const row: SiteStockRow = { materialId: 'm1', code: 'MAT-00001', name: 'Split AC 2 TR', unit: 'Nos', serialNo: '1', workOrderItemId: 'w1', received: 10, purchased: 0, transferredIn: 0, transferredOut: 0, returned: 0, issued: 0, consumed: 0, adjusted: 0, onHand: 10 };
const site = (id: string, name: string, isMain = false): ProjectSite => ({ id, projectId: 'p1', code: id, name, address: '', location: null, geofenceRadiusM: 200, isMain, isActive: true });

test('site stock: shows this site\'s stock and moves part of it to another site', async () => {
  jest.spyOn(projectApi, 'siteStock').mockResolvedValue([row]);
  jest.spyOn(projectApi, 'sites').mockResolvedValue([site('s1', 'Ground Floor'), site('s2', 'First Floor')]);
  const move = jest.spyOn(projectApi, 'moveBetweenSites').mockResolvedValue({ number: 'SMV-0001' });
  const onMoved = jest.fn();
  await render(<SiteStockPanel projectId="p1" siteId="s1" canMove onMoved={onMoved} />);
  expect(await screen.findByTestId('site-stock-1')).toHaveTextContent(/Split AC 2 TR/);
  await fireEvent.press(await screen.findByTestId('site-move-open'));
  await fireEvent.press(screen.getByTestId('site-move-to-s2'));
  await fireEvent.changeText(screen.getByTestId('site-move-qty-1'), '12');
  await fireEvent.changeText(screen.getByTestId('site-move-reason'), 'First floor units');
  await fireEvent.press(screen.getByTestId('site-move-save'));
  expect(await screen.findByTestId('site-move-error')).toHaveTextContent(/Only 10 Nos of Split AC 2 TR at this site/);
  expect(move).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('site-move-qty-1'), '4');
  await fireEvent.press(screen.getByTestId('site-move-save'));
  await waitFor(() => expect(move).toHaveBeenCalledWith('p1', { fromSiteId: 's1', toSiteId: 's2', reason: 'First floor units', lines: [{ workOrderItemId: 'w1', qty: 4 }] }));
  expect(await screen.findByTestId('site-move-done')).toHaveTextContent('SMV-0001: moved to First Floor');
  expect(onMoved).toHaveBeenCalled();
});

test('site stock: no move button without permission', async () => {
  jest.spyOn(projectApi, 'siteStock').mockResolvedValue([row]);
  jest.spyOn(projectApi, 'sites').mockResolvedValue([site('s1', 'Ground Floor'), site('s2', 'First Floor')]);
  await render(<SiteStockPanel projectId="p1" siteId="s1" canMove={false} onMoved={jest.fn()} />);
  expect(await screen.findByTestId('site-stock-1')).toBeTruthy();
  expect(screen.queryByTestId('site-move-open')).toBeNull();
});
