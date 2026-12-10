import { useState } from 'react';
import { TextInput } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { DataTable, type Column } from '../src/shared/ui/DataTable';

type Row = { id: string; name: string; qty: number };
const rows: Row[] = [{ id: 'a', name: 'Copper pipe', qty: 30 }, { id: 'b', name: 'AHU', qty: 2 }, { id: 'c', name: 'Duct', qty: 10 }];
const cols: Column<Row>[] = [
  { key: 'name', label: 'Item', render: (r) => r.name, sort: (r) => r.name, search: (r) => r.name },
  { key: 'qty', label: 'Qty', align: 'right', render: (r) => String(r.qty), sort: (r) => r.qty, total: (rs) => String(rs.reduce((s, r) => s + r.qty, 0)) },
];
const texts = (re: RegExp) => screen.queryAllByTestId(re).map((n) => n.props.testID as string);

function Harness() {
  const [q, setQ] = useState('');
  return <DataTable columns={cols} rows={rows} keyOf={(r) => r.id} testID="t" serial search={q} toolbar={<TextInput testID="q" value={q} onChangeText={setQ} />} />;
}

test('P10 DataTable: S.No, header-tap sort, search and totals', async () => {
  await render(<Harness />);
  expect(screen.getByTestId('t-col-__sno')).toHaveTextContent('S.No');
  expect(texts(/^t-row-/)).toEqual(['t-row-a', 't-row-b', 't-row-c']);
  expect(screen.getByTestId('t-total-qty')).toHaveTextContent('42');
  await fireEvent.press(screen.getByTestId('t-col-qty'));
  expect(texts(/^t-row-/)).toEqual(['t-row-b', 't-row-c', 't-row-a']);
  await fireEvent.press(screen.getByTestId('t-col-qty'));
  expect(texts(/^t-row-/)).toEqual(['t-row-a', 't-row-c', 't-row-b']);
  await fireEvent.press(screen.getByTestId('t-col-name'));
  expect(texts(/^t-row-/)).toEqual(['t-row-b', 't-row-a', 't-row-c']);
  await fireEvent.changeText(screen.getByTestId('q'), 'du');
  expect(texts(/^t-row-/)).toEqual(['t-row-c']);
  expect(screen.getByTestId('t-total-qty')).toHaveTextContent('10');
});
