import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { inventoryApi } from '../src/modules/inventory/api/inventoryApi';
import { ProjectToolsScreen } from '../src/modules/inventory/screens/ProjectToolsScreen';
import type { ProjectTools, Tool } from '../src/modules/inventory/types';
import { PeopleTree } from '../src/modules/project/components/PeopleTree';
import { ResponsibleScreen } from '../src/modules/settings/screens/ResponsibleScreen';
import { settingsApi, type Responsible } from '../src/modules/settings/settingsApi';

jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'e1', permissions: [] } }) }));
afterEach(() => jest.restoreAllMocks());
const navigation = { navigate: jest.fn() } as never;
const tool = (code: string, name: string, returningAt: string | null = null): Tool => ({ id: code, code, name, serialNo: '', category: '', condition: 'good', status: 'issued', holder: { kind: 'employee', name: 'Sunil Patil', projectId: 'p1', issuedAt: '2026-12-01T00:00:00Z', expectedReturn: null, returningAt, overdue: false } });
const tools: ProjectTools = { tools: [tool('TL-1', 'Hilti Drill'), tool('TL-2', 'Vacuum Pump', '2026-12-20T00:00:00Z')], returned: [{ id: 'm1', code: 'TL-3', name: 'Ladder', person: 'Ravi', date: '2026-12-10T00:00:00Z', condition: 'good' }] };

test('tools in one project: counts, return tells the main store, ask needs a few words', async () => {
  jest.spyOn(inventoryApi, 'projectTools').mockResolvedValue(tools);
  const back = jest.spyOn(inventoryApi, 'sendToolBack').mockResolvedValue(tools.tools[1]);
  const ask = jest.spyOn(inventoryApi, 'askForTool').mockResolvedValue(null);
  await render(<NavigationContainer><ProjectToolsScreen navigation={navigation} route={{ key: 'k', name: 'ProjectTools', params: { projectId: 'p1' } }} /></NavigationContainer>);
  expect(await screen.findByTestId('tools-counts')).toHaveTextContent(/Already Returned1 Nos.*On The Way Back1 Nos.*Still At Site1 Nos/);
  expect(screen.queryByTestId('tool-back-TL-2')).toBeNull(); // already on its way
  await fireEvent.press(screen.getByTestId('tool-back-TL-1'));
  await waitFor(() => expect(back).toHaveBeenCalledWith('p1', 'TL-1'));
  expect(await screen.findByTestId('tools-done')).toHaveTextContent(/Hilti Drill is coming/);

  await fireEvent.press(screen.getByTestId('tools-ask'));
  await fireEvent.press(screen.getByTestId('tools-ask-send'));
  expect(screen.getByTestId('tools-ask-problem')).toBeTruthy();
  expect(ask).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('tools-ask-note'), 'Ladder, 8 ft');
  await fireEvent.press(screen.getByTestId('tools-ask-send'));
  await waitFor(() => expect(ask).toHaveBeenCalledWith('p1', 'Ladder, 8 ft'));
});

const people = Array.from({ length: 11 }, (_, i) => ({ id: `u${i}`, name: `Person ${i}`, role: 'engineer' }));
// A row opens the same screen with `open` set: stand in for the navigator.
function ResponsiblePage() {
  const [open, setOpen] = useState<string>();
  const nav = { navigate: jest.fn(), push: (_: string, p: { open: string }) => setOpen(p.open), goBack: () => setOpen(undefined), canGoBack: () => true } as never;
  return <ResponsibleScreen navigation={nav} route={{ key: 'k', name: 'Responsible', params: { open } }} />;
}
const list = (canEdit: boolean): Responsible => ({ canEdit, parts: [{ part: 'material_request', people: people.slice(0, 1) }, { part: 'expense', people: [] }], people: canEdit ? people : [] });

test('who is responsible: 1 to 10 people a part', async () => {
  jest.spyOn(settingsApi, 'responsible').mockResolvedValue(list(true));
  const save = jest.spyOn(settingsApi, 'setResponsible').mockResolvedValue(list(true));
  await render(<NavigationContainer><ResponsiblePage /></NavigationContainer>);
  await fireEvent.press(await screen.findByTestId('choose-material_request'));
  await fireEvent.press(screen.getByTestId('responsible-u0'));
  await fireEvent.press(screen.getByTestId('responsible-save'));
  expect(screen.getByTestId('responsible-problem')).toHaveTextContent('Mark at least one person.');
  for (const p of people) await fireEvent.press(screen.getByTestId(`responsible-${p.id}`));
  expect(screen.getByTestId('responsible-problem')).toHaveTextContent('You can mark up to 10 people.');
  expect(screen.getByTestId('responsible-count')).toHaveTextContent(/^10 of 10/);
  await fireEvent.press(screen.getByTestId('responsible-save'));
  await waitFor(() => expect(save).toHaveBeenCalledWith('material_request', people.slice(0, 10).map((p) => p.id)));
});

test('someone who may not change settings only reads the list', async () => {
  jest.spyOn(settingsApi, 'responsible').mockResolvedValue(list(false));
  await render(<NavigationContainer><ResponsibleScreen navigation={navigation} route={{ key: 'k', name: 'Responsible', params: undefined }} /></NavigationContainer>);
  expect(await screen.findByTestId('part-material_request')).toHaveTextContent(/Person 0/);
  expect(screen.queryByTestId('choose-material_request')).toBeNull();
});

test('the people tree puts each person on the level of their role', async () => {
  const open = jest.fn();
  await render(<PeopleTree onOpen={open} people={[['Dinesh', 'supervisor'], ['Asha', 'owner'], ['Vikram', 'project_manager'], ['Sunil', 'engineer']].map(([name, role]) => ({ id: name, name, role, email: `${name}@a.in` }))} />);
  expect(screen.getByTestId('people-tree')).toHaveTextContent(/Asha.*Vikram.*Sunil.*Dinesh/);
  await fireEvent.press(screen.getByTestId('tree-Sunil@a.in'));
  expect(open).toHaveBeenCalledWith('Sunil');
});
