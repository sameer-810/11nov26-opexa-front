import { pageHelp } from '../src/shared/pageHelp';
import { PROTECTED_ROUTES } from '../src/navigation/types';

test('every page has one short line that says what it is for', () => {
  expect(PROTECTED_ROUTES.filter((r) => !pageHelp(r))).toEqual([]);
  for (const r of PROTECTED_ROUTES) expect((pageHelp(r) ?? '').length).toBeLessThan(125);
  expect(pageHelp('Requisitions', true)).toMatch(/this project/);
});
