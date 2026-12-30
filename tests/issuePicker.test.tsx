import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { IssuesTab } from '../src/modules/inventory/components/IssuesTab';
import { inventoryApi } from '../src/modules/inventory/api/inventoryApi';
import { approvalApi } from '../src/modules/approval/api/approvalApi';
import { projectApi } from '../src/modules/project/api/projectApi';
import type { Warehouse } from '../src/modules/inventory/types';

// A store manager cannot read the team list (/users); the engineers to issue to come from /approvals/people,
// which every user of the company may read. Found in the recorded demo (Test 5).
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u9', name: 'Rizwan', permissions: ['store.manage'] } }) }));

jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => undefined }));

test('D2: the store manager picks the engineer from the company people list', async () => {
  const wh = { id: 'w1', label: 'Mumbai Main Store', isActive: true } as Warehouse;
  jest.spyOn(inventoryApi, 'issues').mockResolvedValue([]);
  jest.spyOn(inventoryApi, 'warehouses').mockResolvedValue([wh]);
  jest.spyOn(inventoryApi, 'stock').mockResolvedValue([]);
  jest.spyOn(projectApi, 'list').mockResolvedValue([]);
  const people = jest.spyOn(approvalApi, 'people').mockResolvedValue([{ id: 'u3', name: 'Salman', role: 'engineer', canApprove: false }]);
  await render(<IssuesTab row={{ open: '', show: jest.fn(), hide: jest.fn() }} />);
  await fireEvent.press(await screen.findByTestId('issue-new'));
  await fireEvent.press(screen.getByText('Our Person'));
  await fireEvent.press(screen.getByTestId('issue-person'));
  await waitFor(() => expect(screen.getByTestId('issue-person-u3')).toHaveTextContent('Salman'));
  expect(people).toHaveBeenCalled();
});
