import { useState } from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import { MrSpreadsheet, newMrGridRow, type MrGridRow } from '../src/modules/requisition/components/MrSpreadsheet';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn(async () => ({ canceled: true })) }));

const items = [
  { workOrderItemId: 'a', boqId: 'boq-1', boqNumber: 'BOQ-001', serialNo: '1', description: '25 mm conduit', unit: 'Mtr', boqQty: 100, requested: 0, approved: 0, balance: 80 },
  { workOrderItemId: 'b', boqId: 'boq-2', boqNumber: 'BOQ-002', serialNo: '1', description: '25 mm flexible conduit', unit: 'Mtr', boqQty: 50, requested: 0, approved: 0, balance: 10 },
];

function Grid({ initial = [newMrGridRow()] }: { initial?: MrGridRow[] }) {
  const [rows, setRows] = useState(initial);
  return <MrSpreadsheet items={items} value={rows} onChange={setRows} />;
}

test('MR spreadsheet adds independent rows and shows only the selected BOQ materials', async () => {
  const view = await render(<Grid />);
  await fireEvent(view.getByTestId('mr-boq-1'), 'focus');
  await fireEvent.changeText(view.getByTestId('mr-boq-1'), 'BOQ-002');
  await fireEvent.press(view.getByText('BOQ-002'));
  await fireEvent(view.getByTestId('mr-material-1'), 'focus');
  expect(view.getByText('1 · 25 mm flexible conduit')).toBeTruthy();
  expect(view.queryByText('1 · 25 mm conduit')).toBeNull();
  await fireEvent(view.getByTestId('mr-material-1'), 'keyPress', { nativeEvent: { key: 'ArrowDown' } });
  await fireEvent(view.getByTestId('mr-material-1'), 'keyPress', { nativeEvent: { key: 'Enter' } });
  await fireEvent.press(view.getByTestId('mr-add-row'));
  expect(view.getByTestId('mr-grid-row-2')).toBeTruthy();
});

test('MR spreadsheet highlights excess quantity and closes a picker with Escape', async () => {
  const row = { ...newMrGridRow(), boqId: 'boq-2', workOrderItemId: 'b', qty: '12' };
  const view = await render(<Grid initial={[row]} />);
  expect(view.getByText('2 over')).toBeTruthy();
  expect(view.getByTestId('mr-image-1')).toBeTruthy();
  await fireEvent(view.getByTestId('mr-material-1'), 'focus');
  await fireEvent(view.getByTestId('mr-material-1'), 'keyPress', { nativeEvent: { key: 'Escape' } });
  expect(view.queryByText('1 · 25 mm flexible conduit')).toBeNull();
});

test('MR spreadsheet keeps an unsaved image on its row and can remove it', async () => {
  jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file://line.png', name: 'line.png', mimeType: 'image/png' }] } as never);
  const view = await render(<Grid />);
  await fireEvent.press(view.getByTestId('mr-image-1'));
  await waitFor(() => expect(view.getByText('line.png')).toBeTruthy());
  await fireEvent.press(view.getByText('×'));
  await waitFor(() => expect(view.queryByText('line.png')).toBeNull());
});
