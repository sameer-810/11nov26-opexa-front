import { workAreasBody } from '../src/modules/project/screens/ProjectFormScreen';

test('work areas: trimmed, de-duplicated (any case), existing ones keep their id', () => {
  const current = [{ id: 'a1', name: 'Ground Floor', isActive: true }];
  expect(workAreasBody(' ground floor ,First  Floor\nfirst floor,, Basement ', current)).toEqual([
    { id: 'a1', name: 'ground floor' }, { name: 'First Floor' }, { name: 'Basement' },
  ]);
  expect(workAreasBody('', current)).toEqual([]);
});
