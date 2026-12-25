import * as RN from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BoqGroupedTable } from '../src/modules/project/components/BoqGroupedTable';
import type { BoqSummary, BoqViewLine } from '../src/modules/project/types';
import { BoqItemForm } from '../src/modules/project/components/BoqItemForm';
import type { BoqLine } from '../src/modules/project/components/BoqTable';
import { convertsTo, type Unit } from '../src/shared/units';

const unit = (code: string, dimension: string, factorToBase: number | null = 1): Unit => ({ id: code, code, name: code, dimension, description: '', isSystem: true, isActive: true, factorToBase, conversionConfigured: factorToBase != null, baseUnit: code, conversionFactor: factorToBase });

test('units convert only inside one category and only when both are set up', () => {
  const units = [unit('Sqft', 'area', 0.092903), unit('Sqm', 'area'), unit('Nos', 'count'), unit('Coil', 'length', null), unit('m', 'length')];
  expect(convertsTo(units, 'sqft', 'Sqm')).toBe(true);
  expect(convertsTo(units, 'Sqft', 'Sqft')).toBe(false);
  expect(convertsTo(units, 'Sqft', 'Nos')).toBe(false);
  expect(convertsTo(units, 'Coil', 'm')).toBe(false);
  expect(convertsTo(units, 'Lot', 'Nos')).toBe(false);
});

test('BOQ line form: a unit of the same category asks the server to convert quantity and rate', async () => {
  const line = { id: 'i1', projectId: 'p1', serialNo: '1', itemCode: '', description: 'GI ducting', unit: 'Sqft', quantity: 100, rate: 100, amount: 10000, remarks: '' } as unknown as BoqLine;
  const onSave = jest.fn(async () => undefined);
  await render(<BoqItemForm initial={line} onSave={onSave} onCancel={() => undefined} />);
  expect(screen.queryByTestId('boq-item-converts')).toBeNull();

  await fireEvent.press(screen.getByTestId('bi-unit'));
  await fireEvent.press(await screen.findByTestId('bi-unit-Nos')); // another category: a plain relabel, as before
  expect(screen.queryByTestId('boq-item-converts')).toBeNull();
  await fireEvent.press(screen.getByTestId('bi-unit'));
  await fireEvent.press(await screen.findByTestId('bi-unit-Sqm'));
  expect(screen.getByTestId('boq-item-converts')).toHaveTextContent(/from Sqft to Sqm/);

  await fireEvent.press(screen.getByTestId('bi-save'));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ unit: 'Sqm', quantity: 100, rate: 100, convertUnit: true })));
});

// After a conversion the server keeps more decimals than the sheet shows: the amount on screen is the saved one,
// never the rounded quantity times the rounded rate (4,843.76 x 106.84 would read 5,17,507.32).
test('sheet: a converted line shows its saved amount; typing a quantity recalculates it', async () => {
  const d = { width: 1366, height: 900, scale: 2, fontScale: 1 };
  RN.Dimensions.set({ window: d, screen: d });
  const line = { projectId: 'p', billedQty: 0, overBoq: false, overBoqQty: 0, executedQty: 0, approvedQty: 0, id: 'a', serialNo: '1', itemCode: '', description: 'Epoxy flooring', unit: 'Sqft', quantity: 4843.76, rate: 106.84, amount: 517509, remarks: '' } as unknown as BoqViewLine;
  const summary: BoqSummary = { tender: { qty: 0, amount: 0 }, variation: { qty: 0, amount: 0 }, revised: { qty: 0, amount: 0 }, execution: { qty: 0, amount: 0 }, remaining: { qty: 0, amount: 0 } };
  const { unmount } = await render(<BoqGroupedTable lines={[line]} summary={summary} />);
  expect(screen.getByTestId('boqg-cell-1-amount')).toHaveTextContent(/5,17,509\.00/);
  await unmount();
  await render(<BoqGroupedTable lines={[line]} summary={summary} edit={{ canEdit: () => true, commit: jest.fn(), staged: { a: { quantity: '100' } } }} />);
  expect(screen.getByTestId('boqg-cell-1-amount')).toHaveTextContent(/10,684\.00/);
});
