// Every BOQ is the same sheet, and variations are typed in it: the line's NEW TOTAL quantity in Variation Qty, and a new
// row for an item that is not in the BOQ. There is no separate form below the sheet.
import * as RN from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProjectBoqPanel } from '../src/modules/project/components/ProjectBoqPanel';
import { projectApi } from '../src/modules/project/api/projectApi';
import { projectFinanceApi } from '../src/modules/projectFinance/projectFinanceApi';
import { variationApi } from '../src/modules/variation/variationApi';
import { ApiError } from '../src/shared/api/apiClient';
import type { BoqView, BoqViewLine, Project } from '../src/modules/project/types';

const owner = { id: 'md', role: 'owner', permissions: ['project.manage', 'boq.edit'] };
let mockUser = owner;
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: mockUser }) }));
afterEach(() => jest.restoreAllMocks());

const base = { projectId: 'p', billedQty: 0, overBoq: false, overBoqQty: 0, executedQty: 0, approvedQty: 0, itemCode: '', remarks: '' };
const tender: BoqViewLine = { ...base, id: 'a', serialNo: '1', description: 'AC Unit 2 TR', unit: 'Nos', quantity: 10, rate: 50000, amount: 500000, variationQty: 0, variationAmount: 0, netVariationQty: 0, netVariationAmount: 0, pendingStatus: null, revisedQty: 10, revisedAmount: 500000, tendered: true, approvalStatus: 'approved' };
const extra: BoqViewLine = { ...base, id: 'x', serialNo: '2', description: 'Extra FCU', unit: 'Nos', quantity: 3, rate: 100, amount: 300, variationQty: 0, variationAmount: 0, netVariationQty: 0, netVariationAmount: 0, pendingStatus: 'pending_approval', pendingRevisedQty: 3, pendingRevisedAmount: 300, revisedQty: 0, revisedAmount: 0, tendered: false, approvalStatus: 'submitted' };
const zero = { qty: 0, amount: 0 };
const view = { projectId: 'p', code: 'P', boqFormat: 'sitc', boqLocked: true, boqStatus: 'approved', columns: [], lines: [tender, extra], summary: { tender: { qty: 10, amount: 500000 }, variation: zero, revised: zero, execution: zero, remaining: zero }, totals: {} } as unknown as BoqView;
const project = { id: 'p', code: 'P', name: 'Plant', boqLocked: true } as Project;
const key = { nativeEvent: { key: 'Enter' } };
const type = async (value: string) => {
  await fireEvent.changeText(screen.getByTestId('boqg-input'), value);
  await fireEvent(screen.getByTestId('boqg-input'), 'keyPress', key);
};
const at = () => screen.getByTestId('boqg-input').props.accessibilityLabel as string;

type Opts = { view?: BoqView; addendum?: boolean; format?: 'sitc' | 'supply_installation' };
async function open({ view: shown = view, addendum = false, format = 'sitc' }: Opts = {}) {
  const d = { width: 1366, height: 900, scale: 2, fontScale: 1 };
  RN.Dimensions.set({ window: d, screen: d });
  const boqView = jest.spyOn(projectApi, 'boqView').mockResolvedValue(shown);
  const boq = jest.spyOn(projectApi, 'boq').mockResolvedValue(shown.lines);
  jest.spyOn(projectFinanceApi, 'revisions').mockResolvedValue([]);
  jest.spyOn(projectFinanceApi, 'boq').mockResolvedValue({ status: 'approved', comments: [], items: [], discountPct: 0, taxPct: 18, subtotal: 100, tax: 18, finalValue: 118 } as never);
  jest.spyOn(variationApi, 'list').mockResolvedValue([]);
  const spies = {
    boqView, boq,
    create: jest.spyOn(variationApi, 'create').mockResolvedValue({ id: 'v1', status: 'draft' } as never),
    submit: jest.spyOn(variationApi, 'submit').mockResolvedValue({} as never),
    patch: jest.spyOn(variationApi, 'revise').mockResolvedValue({} as never),
    resubmit: jest.spyOn(projectApi, 'resubmitVariation').mockResolvedValue({}),
    addWork: jest.spyOn(projectFinanceApi, 'addWork').mockResolvedValue({}),
    revise: jest.spyOn(projectFinanceApi, 'revise').mockResolvedValue({} as never),
    reviseBoq: jest.spyOn(projectFinanceApi, 'reviseBoq').mockResolvedValue({} as never),
    addItem: jest.spyOn(projectApi, 'addItem'),
    updateItem: jest.spyOn(projectApi, 'updateItem'),
  };
  const navigate = jest.fn();
  await render(<ProjectBoqPanel project={project} format={format} boqId="b" addendum={addendum} navigation={{ navigate } as never} onChanged={jest.fn()} />);
  await waitFor(() => expect(screen.getByTestId(`boqg-row-${shown.lines[0].serialNo}`)).toBeTruthy());
  return { ...spies, navigate };
}
const typeTotal = async (serial: string, total: string) => {
  await fireEvent.press(screen.getByTestId(`boqg-cell-${serial}-variationQty`));
  await fireEvent.changeText(screen.getByTestId('boqg-input'), total);
  await fireEvent(screen.getByTestId('boqg-input'), 'blur');
};
const send = async () => {
  await fireEvent.changeText(screen.getByTestId('boq-revise-reason'), 'Client asked on site');
  await fireEvent.press(screen.getByTestId('boq-revise-submit'));
};

test('a variation item sits in the sheet with nothing under Tendering; there is no separate form', async () => {
  const api = await open();
  expect(api.boqView).toHaveBeenCalledWith('p', 'b');
  expect(api.boq).toHaveBeenCalledWith('p', 'b');
  expect(screen.getByTestId('boqg-cell-2-quantity')).toHaveTextContent('—');
  expect(screen.getByTestId('boqg-cell-2-amount')).toHaveTextContent('—');
  expect(screen.getByTestId('boqg-cell-2-variationQty')).toHaveTextContent('3');
  expect(screen.getByTestId('boqg-cell-2-variationRemark')).toHaveTextContent(/pending approval/);
  expect(screen.getByTestId('boqg-cell-2-variationAmount')).toHaveTextContent(/\+₹300.*Pending/);
  expect(screen.queryByTestId('boq-additional')).toBeNull();
  expect(screen.queryByTestId('aw-form')).toBeNull();
  await fireEvent.press(screen.getByTestId('boqg-cell-2-variationQty'));
  expect(screen.queryByTestId('boqg-input')).toBeNull();
});

test('typing a new total shows the revised amount and the difference at once, then sends it for approval', async () => {
  const api = await open();
  await fireEvent.press(screen.getByTestId('boqg-cell-1-variationQty'));
  await fireEvent.changeText(screen.getByTestId('boqg-input'), '13');
  expect(screen.getByTestId('boqg-cell-1-variationAmount')).toHaveTextContent(/6,50,000\.00 \(\+₹\s?1,50,000\.00\) Pending/); // still typing
  await fireEvent(screen.getByTestId('boqg-input'), 'blur');
  expect(screen.getByTestId('boqg-cell-1-quantity')).toHaveTextContent('10');
  await send();
  await waitFor(() => expect(api.submit).toHaveBeenCalledWith('p', 'v1'));
  expect(api.create).toHaveBeenCalledWith('p', { workOrderItemId: 'a', revisedQty: 13, reason: 'Client asked on site' });
});

test('a total already waiting for approval, or sent back, is changed through its own endpoint', async () => {
  const waiting = (pendingStatus: 'pending_approval' | 'sent_back'): BoqView => ({ ...view, lines: [{ ...tender, pendingStatus, pendingRevisedQty: 12, pendingRevisedAmount: 600000 }] });
  for (const status of ['pending_approval', 'sent_back'] as const) {
    const api = await open({ view: waiting(status) });
    expect(screen.getByTestId('boqg-cell-1-variationQty')).toHaveTextContent('12');
    api.create.mockRejectedValue(new ApiError('open', 409, 'VARIATION_OPEN', [{ field: 'revisedQty', message: 'VAR-1', variationId: 'v9', status } as never]));
    await typeTotal('1', '14');
    await send();
    await waitFor(() => expect(status === 'sent_back' ? api.resubmit : api.patch).toHaveBeenCalledWith('p', 'v9', { revisedQty: 14, reason: 'Client asked on site' }));
    expect(api.submit).not.toHaveBeenCalled();
    await screen.unmount();
    jest.restoreAllMocks();
  }
});

test('an addendum BOQ is the same sheet: split rates, its own revision, new items and totals', async () => {
  const line: BoqViewLine = { ...tender, serialNo: '002.1', supplyRate: 40000, installationRate: 10000 };
  const api = await open({ addendum: true, format: 'supply_installation', view: { ...view, boqNumber: 'BOQ-002', boqName: 'VRF', boqFormat: 'supply_installation', lines: [line] } });
  expect(screen.getByTestId('boqg-col-supplyRate')).toBeTruthy();
  expect(screen.queryByTestId('boqg-col-rate')).toBeNull();
  expect(await screen.findByTestId('boq-detail-totals')).toHaveTextContent(/118/);
  await fireEvent.press(screen.getByTestId('boqg-cell-002.1-supplyRate'));
  await type('41000');
  await fireEvent.press(screen.getByTestId('add-boq-revision-row'));
  expect(at()).toBe('Description, Sr. No. 002.2');
  await type('Duct');
  await type('Nos');
  await type('200');
  await type('50');
  await type('2');
  await send();
  await waitFor(() => expect(api.reviseBoq).toHaveBeenCalledWith('p', 'b', { reason: 'Client asked on site', changes: [{ action: 'update', workOrderItemId: 'a', supplyRate: 41000 }] }));
  expect(api.addWork).toHaveBeenCalledWith('p', { boqId: 'b', serialNo: '002.2', description: 'Duct', unit: 'Nos', quantity: 2, supplyRate: 200, installationRate: 50, reason: 'Client asked on site' });
  expect(api.revise).not.toHaveBeenCalled();
});

test('without price access there are no money columns, and the total can still be typed', async () => {
  const strip = ({ rate: _r, amount: _a, variationAmount: _v, netVariationAmount: _n, revisedAmount: _x, pendingRevisedAmount: _p, ...l }: BoqViewLine & { rate?: number; amount?: number }) => l as BoqViewLine;
  await open({ view: { ...view, lines: [strip(tender), strip(extra)], summary: undefined } });
  for (const k of ['rate', 'amount', 'variationAmount', 'executionAmount']) expect(screen.queryByTestId(`boqg-col-${k}`)).toBeNull();
  await typeTotal('1', '13');
  expect(screen.getByTestId('boqg-cell-1-variationQty')).toHaveTextContent('13');
  expect(screen.queryByText(/₹/)).toBeNull();
});

test('new variation items are typed row after row with Enter, can be removed, and are saved with the variation quantities', async () => {
  const api = await open();
  // An existing line: its new total goes into Variation Qty; the tender figures stay.
  await typeTotal('1', '8');
  expect(screen.getByTestId('boqg-cell-1-quantity')).toHaveTextContent('10');

  await fireEvent.press(screen.getByTestId('add-boq-revision-row'));
  expect(at()).toBe('Description, Sr. No. 3');
  await type('Cable tray');
  await type('Nos');
  expect(at()).toBe('Unit Price, Sr. No. 3'); // Tendering quantity takes no input
  await type('250');
  expect(at()).toBe('Variation Qty, Sr. No. 3');
  await type('4'); // Enter on the last cell starts the next row
  expect(at()).toMatch(/Sr\. No\. 4/);
  expect(screen.getByTestId('boqg-cell-3-quantity')).toHaveTextContent('—');
  expect(screen.getByTestId('boqg-cell-3-variationQty')).toHaveTextContent('4');
  expect(screen.getByTestId('boqg-cell-3-variationAmount')).toHaveTextContent(/1,000/);

  // A row started but not finished holds the save back; removing it releases it.
  await type('Half done'); // row 4 opened on its Description
  await fireEvent.changeText(screen.getByTestId('boq-revise-reason'), 'Client asked on site');
  expect(screen.getByTestId('boq-revise-submit').props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByTestId('boqg-cell-4-description'));
  await fireEvent.press(screen.getByTestId('boq-row-remove'));
  expect(screen.queryByTestId('boqg-row-4')).toBeNull();

  await fireEvent.press(screen.getByTestId('boq-revise-submit'));
  await waitFor(() => expect(api.addWork).toHaveBeenCalledTimes(1));
  expect(api.create).toHaveBeenCalledWith('p', { workOrderItemId: 'a', revisedQty: 8, reason: 'Client asked on site' });
  expect(api.addWork).toHaveBeenCalledWith('p', { boqId: 'b', serialNo: '3', description: 'Cable tray', unit: 'Nos', quantity: 4, rate: 250, reason: 'Client asked on site' });
  expect(api.revise).not.toHaveBeenCalled();
  expect(api.addItem).not.toHaveBeenCalled();
  expect(api.updateItem).not.toHaveBeenCalled();
});

test('a variation quantity is kept as it is typed, without Enter or leaving the cell; Escape takes it back', async () => {
  const api = await open();
  await fireEvent.press(screen.getByTestId('boqg-cell-1-variationQty'));
  await fireEvent.changeText(screen.getByTestId('boqg-input'), '13');
  expect(screen.getByTestId('boq-revise-bar')).toBeTruthy(); // collected while the cell is still open
  await fireEvent(screen.getByTestId('boqg-input'), 'keyPress', { nativeEvent: { key: 'Escape' } });
  expect(screen.queryByTestId('boq-revise-bar')).toBeNull();
  await fireEvent.press(screen.getByTestId('boqg-cell-1-variationQty'));
  await fireEvent.changeText(screen.getByTestId('boqg-input'), '14');
  await send();
  await waitFor(() => expect(api.create).toHaveBeenCalledWith('p', { workOrderItemId: 'a', revisedQty: 14, reason: 'Client asked on site' }));
});

test('a BOQ given to nobody is open to the project engineer for variation quantities', async () => {
  mockUser = { id: 'eng', role: 'engineer', permissions: ['requisition.create'] };
  await open();
  await typeTotal('1', '12');
  expect(screen.getByTestId('boq-revise-submit')).toBeTruthy();
  mockUser = owner;
});

test('a total equal to the tender quantity is kept and sent, and then stays on screen', async () => {
  const api = await open();
  await typeTotal('1', '10');
  expect(screen.getByTestId('boqg-cell-1-variationQty')).toHaveTextContent('10');
  await send();
  await waitFor(() => expect(api.create).toHaveBeenCalledWith('p', { workOrderItemId: 'a', revisedQty: 10, reason: 'Client asked on site' }));
  await screen.unmount();
  jest.restoreAllMocks();
  await open({ view: { ...view, lines: [{ ...tender, hasVariation: true }] } });
  expect(screen.getByTestId('boqg-cell-1-variationQty')).toHaveTextContent('10');
});

test('a variation remark is typed without Enter and sent as the reason, once per line', async () => {
  const api = await open({ view: { ...view, lines: [{ ...tender, pendingStatus: 'sent_back', pendingRevisedQty: 12, pendingRevisedAmount: 600000, pendingRemark: 'Old reason' }] } });
  expect(screen.getByTestId('boqg-cell-1-variationRemark')).toHaveTextContent('Pending: sent back; Old reason');
  await fireEvent.press(screen.getByTestId('boqg-cell-1-variationRemark'));
  expect(screen.getByTestId('boqg-input').props.value).toBe('Old reason');
  await fireEvent.changeText(screen.getByTestId('boqg-input'), 'abc');
  await fireEvent(screen.getByTestId('boqg-input'), 'blur');
  expect(screen.getByTestId('boqg-bar-text')).toHaveTextContent(/at least 5 characters/);
  expect(screen.queryByTestId('boq-revise-bar')).toBeNull();
  await fireEvent.press(screen.getByTestId('boqg-cell-1-variationRemark'));
  await fireEvent.changeText(screen.getByTestId('boqg-input'), 'Duct rerouted');
  await send();
  await waitFor(() => expect(api.create).toHaveBeenCalledWith('p', { workOrderItemId: 'a', revisedQty: 12, reason: 'Duct rerouted' }));
  expect(api.create).toHaveBeenCalledTimes(1);
});
