import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { SitePanel } from '../src/modules/project/components/SitePanel';
import { projectApi } from '../src/modules/project/api/projectApi';
import type { ProjectEngineer } from '../src/modules/project/types';

afterEach(() => jest.restoreAllMocks());

const base: ProjectEngineer = {
  projectId: 'p1',
  engineer: { id: 'u1', name: 'Salman' },
  engineerHistory: [{ userId: 'u1', name: 'Salman', from: '2026-11-01T05:00:00.000Z', to: null, assignedBy: 'Pooja', note: '' }],
};

test('the PM reassigns the project\'s site engineer with a note; history is shown', async () => {
  jest.spyOn(projectApi, 'engineer').mockResolvedValue(base);
  jest.spyOn(projectApi, 'siteEngineers').mockResolvedValue([{ id: 'u1', name: 'Salman' }, { id: 'u2', name: 'Ahmed' }]);
  const save = jest.spyOn(projectApi, 'setEngineer').mockResolvedValue({ ...base, engineer: { id: 'u2', name: 'Ahmed' } });
  const changed = jest.fn();
  await render(<SitePanel projectId="p1" manage closed={false} onChanged={changed} />);
  expect(await screen.findByTestId('site-engineer')).toHaveTextContent('Salman');
  expect(screen.getByTestId('site-history-0')).toHaveTextContent(/Salman, .* to now, chosen by Pooja/);
  expect(screen.queryByTestId('site-engineer-save')).toBeNull(); // nothing changed yet
  await fireEvent.press(screen.getByTestId('site-engineer-pick'));
  await fireEvent.press(screen.getByTestId('site-engineer-pick-u2'));
  await fireEvent.changeText(screen.getByTestId('site-engineer-note'), 'Salman moved to Pune');
  await fireEvent.press(screen.getByTestId('site-engineer-save'));
  await waitFor(() => expect(save).toHaveBeenCalledWith('p1', { userId: 'u2', note: 'Salman moved to Pune' }));
  expect(changed).toHaveBeenCalled();
});

test('an engineer sees the site engineer but cannot change it', async () => {
  jest.spyOn(projectApi, 'engineer').mockResolvedValue(base);
  const list = jest.spyOn(projectApi, 'siteEngineers');
  await render(<SitePanel projectId="p1" manage={false} closed={false} onChanged={jest.fn()} />);
  expect(await screen.findByTestId('site-engineer')).toHaveTextContent('Salman');
  expect(screen.queryByTestId('site-engineer-pick')).toBeNull();
  expect(list).not.toHaveBeenCalled();
});
