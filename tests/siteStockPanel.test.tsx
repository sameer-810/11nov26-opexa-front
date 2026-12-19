import { render, screen } from '@testing-library/react-native';
import { SiteStockPanel } from '../src/modules/project/components/SiteStockPanel';
import { projectApi } from '../src/modules/project/api/projectApi';
import type { SiteStockRow } from '../src/modules/project/types';

afterEach(() => jest.restoreAllMocks());

const row: SiteStockRow = { materialId: 'm1', code: 'MAT-00001', name: 'Split AC 2 TR', unit: 'Nos', serialNo: '1', workOrderItemId: 'w1', received: 10, purchased: 0, transferredIn: 0, transferredOut: 0, returned: 0, issued: 0, consumed: 0, adjusted: 0, onHand: 10 };

test('site stock: shows the project\'s own stock, with no move between sites', async () => {
  const stock = jest.spyOn(projectApi, 'stock').mockResolvedValue([row]);
  await render(<SiteStockPanel projectId="p1" />);
  expect(await screen.findByTestId('site-stock-1')).toHaveTextContent(/Split AC 2 TR/);
  expect(stock).toHaveBeenCalledWith('p1');
  expect(screen.queryByTestId('site-move-open')).toBeNull();
});
