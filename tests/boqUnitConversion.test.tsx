import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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
