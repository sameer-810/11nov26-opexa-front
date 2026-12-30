import { useState } from 'react';
import * as page from '../src/shared/ui/page';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { MrSpreadsheet } from '../src/modules/requisition/components/MrSpreadsheet';
import { newMrGridRow, requestLines, rowsFromLines, sameItemRow, type MrGridRow } from '../src/modules/requisition/components/mrLines';
import { inList, orderLines, type SimpleLine } from '../src/modules/requisition/simple/simpleLines';
import type { RequisitionLine } from '../src/modules/requisition/types';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn(async () => ({ canceled: true })) }));
jest.mock('../src/modules/inventory/api/inventoryApi', () => ({
  inventoryApi: {
    materials: jest.fn(async () => [
      { id: 'm1', code: 'MAT-1', name: 'Cassette AC 3 TR', unit: 'Nos', isActive: true },
      { id: 'm2', code: 'MAT-2', name: 'Copper pipe', unit: 'Rmt', isActive: true },
    ]),
    createMaterial: jest.fn(),
  },
}));
jest.mock('../src/shared/units', () => ({ useUnits: () => [] }));

const item = (workOrderItemId: string, serialNo: string, extra: object = {}) => ({ workOrderItemId, serialNo, boqId: 'q', boqNumber: 'BOQ-001', description: `Item ${serialNo}`, unit: 'Nos', boqQty: 10, requested: 0, balance: 10, ...extra });
const items = [item('a', '1', { materialId: 'm1' }), item('b', '2')];

let latest: MrGridRow[] = [];
function Grid({ initial }: { initial: MrGridRow[] }) {
  const [rows, setRows] = useState(initial);
  latest = rows;
  return <MrSpreadsheet items={items} value={rows} onChange={setRows} />;
}
const boq = (id: string): MrGridRow => ({ ...newMrGridRow(), boqId: 'q', workOrderItemId: id, qty: '1' });
const open = (testID: string) => fireEvent(screen.getByTestId(testID), 'focus');

test('a chosen material leaves the other rows, stays in its own, and comes back when changed or deleted', async () => {
  await render(<Grid initial={[boq('a'), newMrGridRow()]} />);
  await open('mr-material-2');
  expect(screen.queryByTestId('mr-material-2-opt-a')).toBeNull();
  expect(screen.getByTestId('mr-material-2-opt-b')).toBeTruthy();
  await open('mr-material-1');
  expect(screen.getByTestId('mr-material-1-opt-a')).toBeTruthy(); // its own row keeps it

  // The BOQ item stocked as material m1 also takes m1 away from the Non-BOQ rows.
  await fireEvent.press(screen.getByTestId('req-extra-add'));
  await open('mr-material-3');
  expect(await screen.findByTestId('mr-material-3-opt-m2')).toBeTruthy();
  expect(screen.queryByTestId('mr-material-3-opt-m1')).toBeNull();

  await fireEvent.press(screen.getByTestId('mr-delete-1'));
  await open('mr-material-2');
  expect(screen.getByTestId('mr-material-2-opt-m1')).toBeTruthy();
});

test('typing over a Non-BOQ choice releases it at once', async () => {
  await render(<Grid initial={[newMrGridRow('extra'), newMrGridRow('extra')]} />);
  await open('mr-material-1');
  await fireEvent.press(await screen.findByTestId('mr-material-1-opt-m2'));
  await open('mr-material-2');
  expect(screen.queryByTestId('mr-material-2-opt-m2')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('mr-material-1'), '');
  await open('mr-material-2');
  expect(screen.getByTestId('mr-material-2-opt-m2')).toBeTruthy();
});

test('Non-BOQ rows stay at the bottom with serials recounted; row data and keys survive', async () => {
  const extra = { ...newMrGridRow('extra'), materialId: 'm2', label: 'Copper pipe', unit: 'Rmt', qty: '7' };
  await render(<Grid initial={[extra, boq('a')]} />);
  expect(screen.getByTestId('mr-tag-2')).toHaveTextContent('Non-BOQ');
  await fireEvent.press(screen.getByTestId('mr-add-row'));
  expect(screen.getByTestId('mr-tag-3')).toBeTruthy();
  expect(latest.map((r) => r.kind)).toEqual(['boq', 'boq', 'extra']);
  expect(latest[2]).toEqual(extra);
  await fireEvent.press(screen.getByTestId('mr-delete-1'));
  expect(screen.getByTestId('mr-serial-2')).toHaveTextContent('2');
  expect(screen.getByTestId('mr-tag-2')).toBeTruthy();
});

test('each add button adds exactly one row; a Non-BOQ row has no BOQ, make or specification box', async () => {
  await render(<Grid initial={[newMrGridRow()]} />);
  await fireEvent.press(screen.getByTestId('req-extra-add'));
  expect(latest).toHaveLength(2);
  for (const id of ['mr-boq-2', 'mr-make-2', 'mr-spec-2', 'mr-image-2']) expect(screen.queryByTestId(id)).toBeNull();
});

test('same material: BOQ item, mapped material and unit / specification variants', () => {
  const rows = [boq('a'), { ...newMrGridRow('extra'), materialId: 'm1', unit: 'Nos' }, { ...newMrGridRow('extra'), materialId: 'm1', unit: 'Set' }];
  expect(rows.map((_, i) => sameItemRow(rows, i, items))).toEqual([2, 1, 0]);
  const spec = [item('a', '1', { materialId: 'm1', specification: '3 TR' }), item('b', '2', { materialId: 'm1', specification: '4 TR' })];
  expect(sameItemRow([boq('a'), boq('b')], 0, spec)).toBe(0);
});

test('BOQ, package and Non-BOQ lines of a saved request reopen in order and save as they were', () => {
  const line = (l: Partial<RequisitionLine>) => ({ serialNo: '1', description: 'x', unit: 'Nos', qtyRequested: 2, specification: '', ...l }) as RequisitionLine;
  const rows = rowsFromLines([
    line({ id: 'n', workOrderItemId: null, materialId: 'm2', billable: false, specification: 'SS', make: 'Acme' }),
    line({ id: 'b', workOrderItemId: 'a', billable: true }),
    line({ id: 'p', workOrderItemId: 'b', materialId: 'm3', billable: false, extraWorkItemId: 'w1' }),
  ]);
  expect(rows.map((r) => r.key)).toEqual(['b', 'p', 'n']);
  expect(requestLines([...rows, newMrGridRow(), newMrGridRow('extra')])).toEqual([
    { workOrderItemId: 'a', qty: 2 },
    { workOrderItemId: 'b', materialId: 'm3', billable: false, qty: 2, extraWorkItemId: 'w1' },
    { materialId: 'm2', qty: 2, specification: 'SS', make: 'Acme' },
  ]);
});

test('Simple Mode: one material once, Non-BOQ last', () => {
  const line = (kind: SimpleLine['kind'], id: string): SimpleLine => ({ key: `${kind}-${id}`, kind, name: id, unit: 'Nos', qty: '1', details: '', remark: '', ...(kind === 'boq' ? { workOrderItemId: id } : { materialId: id }) });
  const list = [line('boq', 'a')];
  expect(inList(line('catalog', 'm1'), list, items)).toBe(true);
  expect(inList(line('catalog', 'm2'), list, items)).toBe(false);
  expect(orderLines([line('catalog', 'm2'), line('boq', 'b')]).map((l) => l.kind)).toEqual(['boq', 'catalog']);
});

test('on a phone the same sheet is drawn, scrolling sideways, with the Non-BOQ label and the add button', async () => {
  const spy = jest.spyOn(page, 'useWide').mockReturnValue(false);
  await render(<Grid initial={[boq('a'), newMrGridRow('extra')]} />);
  expect(screen.getByTestId('mr-tag-2')).toHaveTextContent('Non-BOQ');
  expect(screen.getByTestId('req-extra-add')).toBeTruthy();
  expect(screen.getByText('Serial No')).toBeTruthy();
  spy.mockRestore();
});
