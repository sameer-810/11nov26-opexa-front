import { render, screen, fireEvent } from '@testing-library/react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../src/navigation/types';
import type { User } from '../src/modules/auth/types';
import { SiteWorkflow } from '../src/modules/project/components/SiteWorkflow';
import type { SiteWorkflow as Workflow, WorkflowStep } from '../src/modules/project/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const person = (role: User['role'], permissions: string[]): User => ({ id: role, name: role, email: `${role}@x.in`, phone: null, role, organizationId: 'o', permissions, isActive: true, mustChangePassword: false } as User);
const step = (key: WorkflowStep['key'], status: WorkflowStep['status']): WorkflowStep => ({ key, label: key, owner: 'Someone', status, summary: `${key} summary` });
const flow = (current: WorkflowStep['key'], done: WorkflowStep['key'][], active: WorkflowStep['key'][] = []): Workflow => ({
  projectId: 'p1', siteId: 's1', projectStatus: 'active', current,
  steps: (['site', 'boq', 'boqApproval', 'engineer', 'request', 'approval', 'procure', 'receive', 'issue', 'execution', 'billing', 'closure'] as const)
    .map((k) => step(k, done.includes(k) ? 'done' : active.includes(k) ? 'active' : k === 'issue' ? 'none' : 'todo')),
});

test('site workflow: the next step carries its actions; finished steps stay compact', async () => {
  const onAssign = jest.fn();
  const nav = { navigate: jest.fn() } as unknown as Nav;
  const wf = flow('engineer', ['site', 'boq', 'boqApproval']);
  await render(<SiteWorkflow workflow={wf} navigation={nav} user={person('project_manager', ['project.manage', 'requisition.create'])} onAssignEngineer={onAssign} />);
  expect(screen.getByTestId('site-workflow-next')).toHaveTextContent(/Next: engineer/);
  expect(screen.getByTestId('wf-engineer-status')).toHaveTextContent('Not started');
  expect(screen.getByTestId('wf-issue-status')).toHaveTextContent('Not needed');
  await fireEvent.press(screen.getByTestId('wf-next-assign-engineer'));
  expect(onAssign).toHaveBeenCalled();
  expect(screen.queryByTestId('wf-site-edit-site')).toBeNull(); // done: no buttons
  expect(screen.queryByTestId('wf-request-new-material-request')).toBeNull(); // not reached yet
});

test('site workflow: only the actions this person may take', async () => {
  const navigate = jest.fn();
  const nav = { navigate } as unknown as Nav;
  const wf = flow('request', ['site', 'boq', 'boqApproval', 'engineer'], ['execution']);
  const { rerender } = await render(<SiteWorkflow workflow={wf} navigation={nav} user={person('engineer', ['requisition.create', 'receiving.record'])} onAssignEngineer={jest.fn()} />);
  await fireEvent.press(screen.getByTestId('wf-next-new-material-request'));
  expect(navigate).toHaveBeenCalledWith('NewRequisition', { projectId: 'p1', siteId: 's1' });
  expect(screen.getByTestId('wf-execution-record-installation')).toBeTruthy();

  // A supervisor (receiving only) cannot raise requests: the next step shows who it is waiting for instead.
  await rerender(<SiteWorkflow workflow={wf} navigation={nav} user={person('supervisor', ['receiving.record'])} onAssignEngineer={jest.fn()} />);
  expect(screen.queryByTestId('wf-next-new-material-request')).toBeNull();
  expect(screen.getByTestId('site-workflow-next')).toHaveTextContent(/Waiting for: Someone/);
  expect(screen.getByTestId('wf-execution-record-installation')).toBeTruthy();
});

test('site workflow: a closed project offers no new work', async () => {
  const nav = { navigate: jest.fn() } as unknown as Nav;
  await render(<SiteWorkflow workflow={{ ...flow('request', ['site'], ['execution']), projectStatus: 'closed' }} navigation={nav} user={person('owner', ['project.manage', 'requisition.create', 'receiving.record'])} onAssignEngineer={jest.fn()} />);
  expect(screen.queryByTestId('wf-next-new-material-request')).toBeNull();
  expect(screen.queryByTestId('wf-execution-record-installation')).toBeNull();
});
