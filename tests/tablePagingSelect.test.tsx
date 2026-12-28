import { fireEvent, render, screen } from '@testing-library/react-native';
import { DataTable, type Column } from '../src/shared/ui/DataTable';
import { SelectField } from '../src/shared/ui/SelectField';

type R = { n: number };
const cols: Column<R>[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => ({ key: k, label: k.toUpperCase(), render: (r: R) => `${k}${r.n}` }));
const rows = Array.from({ length: 120 }, (_, i) => ({ n: i + 1 }));

test('long tables page 50 rows at a time; columns can be hidden', async () => {
  await render(<DataTable columns={cols} rows={rows} keyOf={(r) => String(r.n)} serial testID="t" />);
  expect(screen.getByTestId('t-page')).toHaveTextContent('Page 1 of 3 · 120 rows');
  expect(screen.getByTestId('t-row-50')).toBeTruthy();
  expect(screen.queryByTestId('t-row-51')).toBeNull();
  await fireEvent.press(screen.getByTestId('t-next'));
  expect(screen.getByTestId('t-row-51')).toHaveTextContent(/^51a51/); // S.No continues across pages
  expect(screen.queryByTestId('t-row-1')).toBeNull();

  expect(screen.getByTestId('t-col-c')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('t-showcols'));
  await fireEvent.press(screen.getByTestId('t-colvis-c'));
  expect(screen.queryByTestId('t-col-c')).toBeNull();
  expect(screen.getByTestId('t-showcols')).toHaveTextContent('Show / hide columns (1 hidden)');
});

test('the searchable dropdown filters its options and picks one', async () => {
  const picked: string[] = [];
  await render(<SelectField label="Select Project" value="" onChange={(v) => picked.push(v)} options={[{ value: 'p1', label: 'P-001 · Worli', hint: 'Lodha' }, { value: 'p2', label: 'P-002 · Mall', hint: 'ABC' }]} testID="sp" />);
  expect(screen.queryByTestId('sp-p1')).toBeNull();
  await fireEvent.press(screen.getByTestId('sp'));
  await fireEvent.changeText(screen.getByTestId('sp-search'), 'abc');
  expect(screen.queryByTestId('sp-p1')).toBeNull();
  await fireEvent.press(screen.getByTestId('sp-p2'));
  expect(picked).toEqual(['p2']);
  expect(screen.queryByTestId('sp-p2')).toBeNull();
});
