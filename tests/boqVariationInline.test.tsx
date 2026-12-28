// Variations are entered in the BOQ sheet itself: a quantity in Variation Qty for an existing line, and a new row for an
// item that is not in the tender. There is no separate form below the sheet.
import * as RN from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProjectBoqPanel } from '../src/modules/project/components/ProjectBoqPanel';
import { projectApi } from '../src/modules/project/api/projectApi';
import { projectFinanceApi } from '../src/modules/projectFinance/projectFinanceApi';
import { variationApi } from '../src/modules/variation/variationApi';
import { underVariation } from '../src/modules/project/components/boqVariationRows';
import type { BoqView, BoqViewLine, Project } from '../src/modules/project/types';

jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'md', role: 'owner', permissions: ['project.manage', 'boq.edit'] } }) }));
afterEach(() => jest.restoreAllMocks());

const base = { projectId: 'p', billedQty: 0, overBoq: false, overBoqQty: 0, executedQty: 0, approvedQty: 0, itemCode: '', remarks: '' };
const tender: BoqViewLine = { ...base, id: 'a', serialNo: '1', description: 'AC Unit 2 TR', unit: 'Nos', quantity: 10, rate: 50000, amount: 500000, variationQty: 0, variationAmount: 0, tendered: true, approvalStatus: 'approved' };
const extra: BoqViewLine = { ...base, id: 'x', serialNo: '2', description: 'Extra FCU', unit: 'Nos', quantity: 3, rate: 100, amount: 300, variationQty: 0, variationAmount: 0, tendered: false, approvalStatus: 'submitted' };
const zero = { qty: 0, amount: 0 };
const view = { projectId: 'p', code: 'P', boqFormat: 'sitc', boqLocked: true, boqStatus: 'approved', columns: [], lines: [tender, extra], summary: { tender: { qty: 10, amount: 500000 }, variation: zero, revised: zero, execution: zero, remaining: zero }, totals: {} } as unknown as BoqView;
const project = { id: 'p', code: 'P', name: 'Plant', boqLocked: true } as Project;
const key = { nativeEvent: { key: 'Enter' } };
const type = async (value: string) => {
  await fireEvent.changeText(screen.getByTestId('boqg-input'), value);
  await fireEvent(screen.getByTestId('boqg-input'), 'keyPress', key);
};
const at = () => screen.getByTestId('boqg-input').props.accessibilityLabel as string;

async function open() {
  const d = { width: 1366, height: 900, scale: 2, fontScale: 1 };
  RN.Dimensions.set({ window: d, screen: d });
  jest.spyOn(projectApi, 'boqView').mockResolvedValue(view);
  jest.spyOn(projectApi, 'boq').mockResolvedValue([tender, extra]);
  jest.spyOn(projectFinanceApi, 'revisions').mockResolvedValue([]);
  jest.spyOn(variationApi, 'list').mockResolvedValue([]);
  const spies = {
    create: jest.spyOn(variationApi, 'create').mockResolvedValue({} as never),
    addWork: jest.spyOn(projectFinanceApi, 'addWork').mockResolvedValue({}),
    revise: jest.spyOn(projectFinanceApi, 'revise').mockResolvedValue({} as never),
    addItem: jest.spyOn(projectApi, 'addItem'),
    updateItem: jest.spyOn(projectApi, 'updateItem'),
  };
  await render(<ProjectBoqPanel project={project} format="sitc" boqId="b" navigation={{ navigate: jest.fn() } as never} onChanged={jest.fn()} />);
  await waitFor(() => expect(screen.getByTestId('boqg-row-1')).toBeTruthy());
  return spies;
}

test('a variation item sits in the sheet with nothing under Tendering; there is no separate form', async () => {
  await open();
  expect(screen.getByTestId('boqg-cell-2-quantity')).toHaveTextContent('—');
  expect(screen.getByTestId('boqg-cell-2-amount')).toHaveTextContent('—');
  expect(screen.getByTestId('boqg-cell-2-variationQty')).toHaveTextContent('+3');
  expect(screen.getByTestId('boqg-cell-2-variationRemark')).toHaveTextContent(/pending approval/);
  expect(screen.queryByTestId('boq-additional')).toBeNull();
  expect(screen.queryByTestId('aw-form')).toBeNull();
  await fireEvent.press(screen.getByTestId('boqg-cell-2-variationQty'));
  expect(screen.queryByTestId('boqg-input')).toBeNull();
});

test('an approved variation item is totalled under Variation, not Tendering; the revised total is unchanged', () => {
  const approved: BoqViewLine = { ...extra, approvalStatus: 'approved' };
  const summary = { tender: { qty: 13, amount: 500300 }, variation: zero, revised: { qty: 13, amount: 500300 }, execution: zero, remaining: zero };
  expect(underVariation(summary, [tender, approved])).toEqual({ ...summary, tender: { qty: 10, amount: 500000 }, variation: { qty: 3, amount: 300 } });
});

test('new variation items are typed row after row with Enter, can be removed, and are saved with the variation quantities', async () => {
  const api = await open();
  // An existing line: the quantity goes into Variation Qty; the tender figures stay.
  await fireEvent.press(screen.getByTestId('boqg-cell-1-variationQty'));
  expect(screen.getByTestId('boqg-input').props.value).toBe('');
  await fireEvent.changeText(screen.getByTestId('boqg-input'), '-2');
  await fireEvent(screen.getByTestId('boqg-input'), 'blur');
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
  expect(screen.getByTestId('boqg-cell-3-variationQty')).toHaveTextContent('+4');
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
  expect(api.create).toHaveBeenCalledWith('p', { workOrderItemId: 'a', extraQty: -2, reason: 'Client asked on site' });
  expect(api.addWork).toHaveBeenCalledWith('p', { serialNo: '3', description: 'Cable tray', unit: 'Nos', quantity: 4, rate: 250, reason: 'Client asked on site' });
  expect(api.revise).not.toHaveBeenCalled();
  expect(api.addItem).not.toHaveBeenCalled();
  expect(api.updateItem).not.toHaveBeenCalled();
});
