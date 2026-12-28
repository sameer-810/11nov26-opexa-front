import { render, screen, fireEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import type { User } from '../src/modules/auth/types';
import type { ProjectWorkspace } from '../src/modules/project/types';
import { nextProject, projectIdOf, PROJECT_NAV, activeProjectItem } from '../src/navigation/projectNav';
import { canSeeCosting } from '../src/shared/permissions';

const workspace: ProjectWorkspace = {
  project: { id: 'p1', code: 'P-001', name: 'Worli Tower', status: 'active', address: 'Worli, Mumbai', location: null, geofenceRadiusM: null, workAreas: ['Ground Floor'], projectManager: { id: 'u1', name: 'Ahmed' }, engineer: null, openRequests: 1, lotsOnTheWay: 0, clientName: 'Lodha', startDate: null, completionDate: null },
  alerts: { pendingApprovals: 2, newRequests: 1, requestsToFulfil: 0, purchaseOrdersPending: 0, lotsOnTheWay: 0, lotsOverdue: 0, challansToConfirm: 0, returnsOpen: 0, itemsOverBoq: 0, measurementAwaitingClient: 0 },
  boq: { boqs: 1, lines: 4, variationsApproved: 0, variationsPending: 0, linesInstalled: 1, progressPct: 25 },
  requests: { count: 3, pendingApproval: 1, approved: 2, rejected: 0, sentBack: 0, partiallyApproved: 0, linesPendingFulfilment: 0 },
  purchase: { count: 2, pendingApproval: 0, issued: 2, closed: 0, cancelled: 0, orderedQty: 10, receivedQty: 4, inTransitQty: 0, pendingDeliveryQty: 6 },
  challans: { active: 0, toConfirm: 0, returnableIssues: 0, returnsOpen: 0 },
  store: { received: 4, localPurchased: 0, fromStore: 0, installed: 1, returned: 0, damaged: 0, atSite: 3 },
  products: { lines: 4, requested: 2, received: 1, installed: 1 },
  execution: { progressPct: 25, linesInstalled: 1, lines: 4, peopleOnSiteNow: 0, subcontractOrders: 0, measurementSheets: 0, measurementApproved: 0 },
  sees: { purchaseMoney: false, profit: false },
};
let mockCurrent: ProjectWorkspace = workspace;
let mockMe: Partial<User> = {};
jest.mock('../src/modules/project/api/projectApi', () => ({ projectApi: { workspace: jest.fn(async () => mockCurrent) } }));
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: mockMe }) }));

const user = (role: User['role'], permissions: string[]) => ({ id: 'u', name: 'X', role, permissions } as unknown as User);
const PM = user('project_manager', ['project.manage', 'attendance.self', 'approval.act']);
const OWNER = user('owner', ['project.manage', 'commercial.view', 'purchase.manage', 'invoice.create', 'invoice.edit', 'reports.view', 'project.view', 'approval.act', 'attendance.viewAll', 'receiving.record', 'store.manage']);
const BUYER = user('purchaser', ['purchase.manage', 'reports.view', 'attendance.self', 'warehouse.manage']);
const PROJECT_NAV_COUNT = 28; // the 23 pages before, plus BOQ Changes, Local Purchase, Tools, Site Check and Reminders
const keys = (u: User) => PROJECT_NAV.filter((i) => i.show(u)).map((i) => i.key);

describe('project workspace navigation', () => {
  test('the active project follows the route and survives detail pages', () => {
    expect(projectIdOf('ProjectWorkspace', { id: 'p1' })).toBe('p1');
    expect(projectIdOf('Requisitions', { projectId: 'p1' })).toBe('p1');
    expect(projectIdOf('RequisitionDetail', { id: 'r9' })).toBeNull(); // a request id is not a project id
    expect(projectIdOf('Vouchers', { scope: 'p1', tab: 'project' })).toBe('p1');
    expect(projectIdOf('Vouchers', { scope: 'office' })).toBeNull();

    let active = nextProject(null, 'ProjectWorkspace', { id: 'p1' });
    active = nextProject(active, 'Requisitions', { projectId: 'p1' });
    active = nextProject(active, 'RequisitionDetail', { id: 'r9' });
    expect(active).toBe('p1'); // opened from the project, still inside it
    expect(nextProject(active, 'ProjectWorkspace', { id: 'p2' })).toBe('p2'); // another project replaces it
    expect(nextProject(active, 'Projects', undefined)).toBeNull(); // back to the company
    expect(nextProject(active, 'Dashboard', undefined)).toBeNull();
    expect(nextProject(active, 'Requisitions', undefined)).toBeNull(); // the company-wide list
  });

  test('the menu has the 23 project modules and marks the open one', () => {
    expect(PROJECT_NAV).toHaveLength(PROJECT_NAV_COUNT);
    expect(new Set(PROJECT_NAV.map((i) => i.key)).size).toBe(PROJECT_NAV_COUNT);
    expect(keys(OWNER)).toHaveLength(PROJECT_NAV_COUNT);
    expect(activeProjectItem('ProjectWorkspace')).toBe('overview');
    expect(activeProjectItem('LotDetail')).toBe('receiving');
    // Every entry carries the project id into its screen.
    for (const i of PROJECT_NAV) expect(Object.values(i.params('p1'))).toContain('p1');
  });

  test('the project manager gets the operational modules but no costing or billing', () => {
    expect(canSeeCosting(PM)).toBe(false);
    expect(keys(PM)).toEqual(expect.arrayContaining(['overview', 'boq', 'requests', 'purchase-orders', 'receiving', 'challans', 'store', 'products', 'returns', 'subcontract', 'execution', 'measurement', 'documents', 'approvals', 'activity', 'reports']));
    expect(keys(PM)).not.toEqual(expect.arrayContaining(['costing']));
    expect(keys(PM)).not.toContain('billing');
    expect(keys(PM)).not.toContain('procurement');
    // The buyer buys, but does not see project costing either.
    expect(keys(BUYER)).toEqual(expect.arrayContaining(['procurement', 'purchase-orders']));
    expect(keys(BUYER)).not.toContain('costing');
    expect(canSeeCosting(OWNER)).toBe(true);
  });
});

describe('project overview dashboard', () => {
  const { ProjectWorkspaceScreen } = require('../src/modules/project/screens/ProjectWorkspaceScreen');
  const open = async (u: User, w: ProjectWorkspace) => {
    mockMe = u; mockCurrent = w;
    const navigation = { navigate: jest.fn() };
    await render(<NavigationContainer><ProjectWorkspaceScreen navigation={navigation} route={{ key: 'k', name: 'ProjectWorkspace', params: { id: 'p1' } }} /></NavigationContainer>);
    return navigation;
  };

  test('shows the project figures and no money when the server sent none', async () => {
    const navigation = await open(PM, workspace);
    expect(await screen.findByTestId('ws-mr-total')).toHaveTextContent('3');
    expect(screen.getByTestId('ws-po-total')).toHaveTextContent('2');
    expect(screen.getByTestId('ws-progress')).toHaveTextContent('25%');
    expect(screen.getByTestId('ws-store-available')).toHaveTextContent('3');
    expect(screen.queryByTestId('ws-finance')).toBeNull();
    expect(screen.queryByTestId('ws-po-value')).toBeNull();
    // An alert opens the module where it is handled, for this project.
    await fireEvent.press(screen.getByTestId('ws-alert-approvals'));
    expect(navigation.navigate).toHaveBeenCalledWith('Approvals', { projectId: 'p1' });
    // The project's pages are on the page itself, under its sections.
    await fireEvent.press(screen.getByTestId('ws-tab-materials'));
    await fireEvent.press(screen.getByTestId('ws-menu-requests'));
    expect(navigation.navigate).toHaveBeenCalledWith('Requisitions', { projectId: 'p1' });
    await fireEvent.press(screen.getByTestId('ws-tab-procurement'));
    expect(screen.queryByTestId('ws-po-value')).toBeNull();
    await fireEvent.press(screen.getByTestId('ws-tab-finance'));
    expect(screen.queryByTestId('ws-finance')).toBeNull();
    expect(screen.queryByTestId('ws-menu-costing')).toBeNull();
  });

  test('shows purchase value and the financial summary to the owner', async () => {
    await open(OWNER, { ...workspace, sees: { purchaseMoney: true, profit: true }, purchase: { ...workspace.purchase, value: { purchaseOrders: 312000, localPurchases: 0, total: 312000 } }, finance: { tenderValue: 600000, approvedVariationValue: 0, revisedContractValue: 600000, billed: 100000, received: 40000, outstanding: 60000, estimatedCost: 400000, actualCost: 150000, committedCost: 312000, estimatedProfit: 200000, estimatedProfitPct: 33.3 } });
    await fireEvent.press(await screen.findByTestId('ws-tab-procurement'));
    expect(screen.getByTestId('ws-po-value')).toHaveTextContent(/3,12,000/);
    await fireEvent.press(screen.getByTestId('ws-tab-finance'));
    expect(screen.getByTestId('ws-contract')).toHaveTextContent(/6,00,000/);
    expect(screen.getByTestId('ws-menu-costing')).toBeTruthy();
  });

  test('every project page sits in exactly one section', () => {
    const { PROJECT_SECTIONS } = require('../src/navigation/projectNav');
    const placed = PROJECT_SECTIONS.flatMap((s: { items: string[] }) => s.items);
    expect([...placed].sort()).toEqual(PROJECT_NAV.map((i) => i.key).sort());
    expect(PROJECT_SECTIONS.map((s: { label: string }) => s.label)).toEqual(['Overview', 'BOQ & Variations', 'Materials', 'Procurement', 'Site Execution', 'Measurements', 'Billing & Finance', 'Documents', 'Team', 'Activity History']);
  });

  test('a failed load shows the reason and Try again, never an endless Loading', async () => {
    const { projectApi } = require('../src/modules/project/api/projectApi');
    const { ApiError } = require('../src/shared/api/apiClient');
    const slow = new ApiError('The server is taking too long to answer. Please try again.', 0, 'TIMEOUT');
    projectApi.workspace.mockRejectedValueOnce(slow).mockRejectedValueOnce(slow); // the saved copy and the server
    await open(PM, workspace);
    expect(await screen.findByTestId('ws-error')).toHaveTextContent(/taking too long/);
    expect(screen.queryByTestId('ws-loading')).toBeNull();
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByTestId('ws-mr-total')).toHaveTextContent('3');
    expect(screen.queryByTestId('ws-error')).toBeNull();
  });

  test('an answer without the project is reported, not rendered', async () => {
    await open(PM, { ...workspace, project: { clientName: 'Lodha', startDate: null, completionDate: null } as unknown as ProjectWorkspace['project'] });
    expect(await screen.findByTestId('ws-error')).toHaveTextContent(/could not be read/);
  });
});
